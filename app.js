const { App } = require('homey');
const mqtt = require('mqtt');

class HaptiqueApp extends App {

  async onInit() {
    this.log('🚀 Haptique App Initialized');
    this.mqttClient = null;
    this.topicListeners = new Map();

    this.connectMqtt();

    // Register flow actions
    const triggerCommandAction = this.homey.flow.getActionCard('trigger_command');
    triggerCommandAction.registerRunListener(async (args) => {
      const { device, command_name } = args;
      this.log(`Flow: Sending command ${command_name} to device ${device.getName()}`);
      await device.triggerCommand(command_name);
      return true;
    });

    const launchApp = this.homey.flow.getActionCard('launch_app');
    launchApp.registerRunListener(async ({ device, app_id }) => {
      const remoteId = (device.getSettings().device_id || device.getData().id || '').trim();
      const target = app_id.trim();
      if (!remoteId || !target || target.includes('/')) throw new Error('Enter a valid app package or name');
      await this.ensureMqttConnected();
      await this.publish(`Haptique/${remoteId}/app/${target}/open`, 'open');
      return true;
    });

    const remoteAction = (cardId, build) => {
      this.homey.flow.getActionCard(cardId).registerRunListener(async args => {
        const remoteId = (args.device.getSettings().device_id || args.device.getData().id || '').trim();
        if (!remoteId || remoteId.includes('/')) throw new Error('Invalid RS90 remote ID');
        const [suffix, payload] = build(args);
        await this.ensureMqttConnected();
        await this.publish(`Haptique/${remoteId}/${suffix}`, payload);
        return true;
      });
    };
    remoteAction('refresh_discovery', () => ['discovery/refresh', '']);
    remoteAction('led_on', ({ seconds }) => {
      if (!Number.isInteger(seconds) || seconds < 0) throw new Error('Duration must be a non-negative whole number');
      return ['ledlight/on', String(seconds)];
    });
    remoteAction('led_off', () => ['ledlight/off', '']);
    remoteAction('rgb_set', ({ effect }) => {
      const parsed = JSON.parse(effect);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Effect must be a JSON object');
      return ['RGB/effect/set', effect];
    });
    remoteAction('rgb_stop', () => ['RGB/effect/stop', '']);

    this.homey.settings.on('set', (key) => {
        if (['mqtt_host', 'mqtt_port', 'mqtt_user', 'mqtt_pass'].includes(key)) {
            this.log('⚙️ MQTT Settings changed. Reconnecting...');
            this.connectMqtt();
        }
    });
  }

  async ensureMqttConnected(timeoutMs = 5000) {
    const host = this.homey.settings.get('mqtt_host');
    if (!host) {
      throw new Error('MQTT host is not configured in settings');
    }

    if (this.mqttClient && this.mqttClient.connected) return;

    // Kick off (re)connect
    if (!this.mqttClient) this.connectMqtt();

    const client = this.mqttClient;
    if (!client) throw new Error('MQTT Client not initialized');

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('MQTT Client not connected'));
      }, timeoutMs);

      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = (err) => {
        cleanup();
        reject(err);
      };

      const cleanup = () => {
        clearTimeout(timer);
        client.off('connect', onConnect);
        client.off('error', onError);
      };

      client.on('connect', onConnect);
      client.on('error', onError);
    });
  }

  // --- DISCOVERY: Find Devices (TV, AC) using Firmware List ---
  // Listens to: Haptique/+/device/list
  async discoverDevices() {
      if (!this.mqttClient) return [];

      this.log('🔎 Scanning for Devices on all Remotes...');
      const foundDevices = [];
      const uniqueIds = new Set();

      // 1. Define the handler for the list
      const messageHandler = (topic, message) => {
          // Topic format: Haptique/{RemoteID}/device/list
          const parts = topic.split('/');
          const remoteId = parts[1]; // Extract "a05f..."
          
          // Verify topic structure
          if (parts[2] === 'device' && parts[3] === 'list') {
              try {
                  // Payload: [{ "Id": "1", "name": "TV" }, ...]
                  const jsonList = JSON.parse(message.toString());
                  
                  if (Array.isArray(jsonList)) {
                      this.log(`🎉 Remote ${remoteId} reports ${jsonList.length} devices.`);

                      jsonList.forEach(item => {
                          const deviceId = item.id || item.Id;
                          if (!deviceId || !item.name) return;
                          const uniqueKey = `${remoteId}_${deviceId}`;

                          if (!uniqueIds.has(uniqueKey)) {
                              uniqueIds.add(uniqueKey);
                              
                              foundDevices.push({
                                  // Name shown in Homey
                                  name: `${item.name} (${remoteId.substr(0,4)}...)`,
                                  
                                  // Internal Data needed for the device to work
                                  data: { 
                                      id: uniqueKey,
                                      deviceId: deviceId,
                                      remoteId: remoteId,   // The Haptique Remote ID
                                      deviceName: item.name // The actual name "TV"
                                  },
                                  
                                  // Settings pre-filled for the user
                                  settings: { 
                                      device_id: remoteId,
                                      device_name: item.name
                                  }
                              });
                          }
                      });
                  }
              } catch (err) {
                  this.error(`JSON Parse Error on ${topic}:`, err);
              }
          }
      };

      // 2. Subscribe to the LIST topic on ALL remotes using wildcard +
      const listTopic = 'Haptique/+/device/list';
      await this.subscribe(listTopic, messageHandler);

      // 3. Wait 3 seconds for remotes to report
      await new Promise(resolve => setTimeout(resolve, 3000));

      // 4. Cleanup
      await this.unsubscribe(listTopic, messageHandler);
      
      this.log(`✅ Discovery finished. Found: ${foundDevices.length} items.`);
      return foundDevices;
  }

  // --- SUBSCRIBE HELPER ---
  async subscribe(topic, callback) {
      if (!this.topicListeners.has(topic)) this.topicListeners.set(topic, []);
      const listeners = this.topicListeners.get(topic);
      const first = listeners.length === 0;
      listeners.push(callback);
      if (first && this.mqttClient && this.mqttClient.connected) {
          try {
              await new Promise((resolve, reject) => this.mqttClient.subscribe(topic, err => err ? reject(err) : resolve()));
          } catch (err) {
              await this.unsubscribe(topic, callback);
              throw err;
          }
      }
  }

  // --- UNSUBSCRIBE HELPER ---
  async unsubscribe(topic, callbackToRemove) {
      if (!this.topicListeners.has(topic)) return;

      const listeners = this.topicListeners.get(topic);

      // Remove specific callback
      if (callbackToRemove) {
          const idx = listeners.indexOf(callbackToRemove);
          if (idx > -1) {
              listeners.splice(idx, 1);
          }
      } else {
          listeners.length = 0;
      }

      // If empty, unsubscribe from broker
      if (listeners.length === 0) {
          this.topicListeners.delete(topic);
          if (this.mqttClient && this.mqttClient.connected) {
              this.mqttClient.unsubscribe(topic);
          }
      }
  }

  // --- PUBLISH HELPER ---
  publish(topic, message) {
      if (!this.mqttClient || !this.mqttClient.connected) {
          return Promise.reject(new Error('MQTT Client not connected'));
      }
      return new Promise((resolve, reject) => {
          this.mqttClient.publish(topic, message, { qos: 1 }, (err) => {
              if (err) reject(err);
              else resolve();
          });
      });
  }

  connectMqtt() {
    if (this.mqttClient) this.mqttClient.end();

    const host = this.homey.settings.get('mqtt_host');
    const port = this.homey.settings.get('mqtt_port') || 1883;
    const user = this.homey.settings.get('mqtt_user');
    const pass = this.homey.settings.get('mqtt_pass');

    if (!host) return;

    const brokerUrl = `mqtt://${host}:${port}`;
    this.log(`🔌 Connecting to ${brokerUrl}`);

    this.mqttClient = mqtt.connect(brokerUrl, { 
        username: user, 
        password: pass, 
        keepalive: 60,
        reconnectPeriod: 5000 
    });

    this.mqttClient.on('connect', () => {
        this.log('✅ MQTT Connected');
        // Resubscribe active listeners
        for (const [topic] of this.topicListeners) {
            this.mqttClient.subscribe(topic);
        }
    });

    // --- UPDATED MESSAGE ROUTER (SUPPORTS WILDCARDS) ---
    this.mqttClient.on('message', (topic, message) => {
        const msgString = message.toString();
        
        // Iterate over all subscriptions to check for matches
        for (const [subTopic, callbacks] of this.topicListeners) {
            
            // 1. Exact Match
            if (subTopic === topic) {
                callbacks.forEach(cb => cb(topic, msgString));
                continue;
            }

            // 2. Wildcard Match (+ or #)
            // Convert MQTT pattern to Regex:
            // '+' becomes '[^/]+' (one segment)
            // '#' becomes '.*' (rest of string)
            if (subTopic.includes('+') || subTopic.includes('#')) {
                const pattern = '^' + subTopic
                    .replace(/\+/g, '[^/]+')
                    .replace(/#/g, '.*') + '$';
                
                const regex = new RegExp(pattern);
                
                if (regex.test(topic)) {
                    callbacks.forEach(cb => cb(topic, msgString));
                }
            }
        }
    });

    this.mqttClient.on('error', (err) => this.error(err.message));
  }
}

module.exports = HaptiqueApp;
