const { Device } = require('homey');

class MacroDevice extends Device {

  async onInit() {
    this.log('🚀 Device Init');
    
    this.currentSubscription = null;
    this.onMessageReceived = null;
    this.pollingInterval = null;
    this.statusInterval = null;
    this.lastSeenAt = null;
    this.OFFLINE_THRESHOLD_MS = 20 * 60 * 1000; // 20 minutes without contact -> offline
    this.lastOnlineState = null;

    // Keep capabilities aligned with the new sensor-only behavior
    if (this.hasCapability('onoff')) {
        await this.removeCapability('onoff').catch(err => this.error('Failed to remove on/off capability', err));
    }
    if (!this.hasCapability('alarm_generic')) {
        await this.addCapability('alarm_generic').catch(err => this.error('Failed to add offline status capability', err));
    }
    
    // 1. LISTEN TO EVERYTHING (Wildcard)
    try {
      await this.updateWildcardSubscription();
    } catch (err) {
      this.error('Failed to start subscription on init', err);
    }

    // 2. POLL (Keep poking the device to talk)
    this.startBatteryPolling();

    // 3. STATUS WATCHDOG (Online/offline)
    this.startStatusMonitoring();
  }

  // --- REQUEST & POLLING ---
  async requestBatteryUpdate() {
      const settings = this.getSettings();
      const deviceId = (settings.device_id || '').trim();
      if (!deviceId) return;

      const requestTopic = `Haptique/${deviceId}/battery/status`;
      const payload = '';

      try {
          await this.homey.app.publish(requestTopic, payload);
          this.log(`Requested battery update on ${requestTopic}`);
      } catch (err) {
          this.error('Failed to request battery update:', err);
      }
  }

  startBatteryPolling() {
      if (this.pollingInterval) clearInterval(this.pollingInterval);
      
      this.requestBatteryUpdate(); 

      this.pollingInterval = setInterval(() => {
          this.requestBatteryUpdate();
      }, 15 * 60 * 1000); 
  }

  // --- WILDCARD LISTENER ---
  async updateWildcardSubscription() {
      const settings = this.getSettings();
      const deviceId = (settings.device_id || '').trim();

      if (this.currentSubscription && this.onMessageReceived) {
          try {
              await this.homey.app.unsubscribe(this.currentSubscription, this.onMessageReceived);
          } catch (err) {
              this.error('Failed to unsubscribe from previous topic', err);
          }
          this.currentSubscription = null;
      }

      if (!deviceId) return;

      // ✅ SUBSCRIBE TO EVERYTHING (#)
      const wildcardTopic = `Haptique/${deviceId}/#`; 
      this.currentSubscription = wildcardTopic;

      this.log(`👂 Listening to EVERYTHING on: ${wildcardTopic}`);

      // ✅ HANDLER: Now receives (message, topic)
      // Note: App router invokes callbacks as (topic, msgString)
      this.onMessageReceived = (topic, msgString) => {
          this.log(`Received on ${topic}: "${msgString}"`);
          this.lastSeenAt = Date.now();

          // Explicit status topic: Haptique/<id>/status with "online"/"offline"
          if (topic.endsWith('/status')) {
              const normalized = msgString.trim().replace(/^['"]+|['"]+$/g, '').toLowerCase();

              if (normalized === 'online') {
                  this.updateOnlineState(true);
              } else if (normalized === 'offline') {
                  this.updateOnlineState(false);
              }
              return;
          }

          // Any traffic counts as seen; keeps watchdog happy
          this.updateOnlineState(true);

          // 1. IGNORE NOISE: We only care if topic has "battery"
          if (!topic.includes('battery')) return;

          const val = this.extractBatteryLevel(msgString);
          if (val !== null && val >= 0 && val <= 100) {
              this.log(`✅ Battery Found on [${topic}]: ${val}%`);
              this.setCapabilityValue('measure_battery', val).catch(this.error);
              this.setSettings({ battery_level: `${val}%` }).catch(this.error);
          }
      };

      try {
          await this.homey.app.subscribe(wildcardTopic, this.onMessageReceived);
      } catch (err) {
          this.error('Failed to subscribe to wildcard topic', err);
      }
  }

  async onSettings({ oldSettings, newSettings, changedKeys }) {
      if (changedKeys.includes('device_id')) {
          this.log('⚙️ Device ID changed...');
          await this.updateWildcardSubscription();
          this.startBatteryPolling();
          this.lastSeenAt = null;
          this.updateOnlineState(false);
      }
  }

  async onDeleted() {
      if (this.pollingInterval) clearInterval(this.pollingInterval);
      if (this.statusInterval) clearInterval(this.statusInterval);
      if (this.currentSubscription && this.onMessageReceived) {
          await this.homey.app.unsubscribe(this.currentSubscription, this.onMessageReceived);
      }
  }

  startStatusMonitoring() {
      if (this.statusInterval) clearInterval(this.statusInterval);

      // Default to offline until we hear from the device
      this.updateOnlineState(false);

      this.statusInterval = setInterval(() => {
          if (!this.lastSeenAt) {
              this.updateOnlineState(false);
              return;
          }

          const isOnline = Date.now() - this.lastSeenAt < this.OFFLINE_THRESHOLD_MS;
          this.updateOnlineState(isOnline);
      }, 60 * 1000); // check once a minute
  }

  updateOnlineState(isOnline) {
      // Represent offline status using a generic alarm capability
      if (!this.hasCapability('alarm_generic')) return;
      if (this.lastOnlineState === isOnline) return;
      this.lastOnlineState = isOnline;

      // Flip the offline alarm capability
      this.setCapabilityValue('alarm_generic', !isOnline).catch(this.error);

      // Reflect availability in Homey UI (green dot when online)
      if (isOnline) {
          this.setAvailable().catch(this.error);
      } else {
          this.setUnavailable(this.homey.__('Device offline')).catch(this.error);
      }
  }

  extractBatteryLevel(msgString) {
      // Try JSON first
      try {
          const parsed = JSON.parse(msgString);
          const candidate = parsed.battery_level ?? parsed.batteryLevel ?? parsed.level;
          if (typeof candidate === 'number') return candidate;
          if (typeof candidate === 'string') {
              const num = parseFloat(candidate);
              if (!isNaN(num)) return num;
          }
      } catch (err) {
          // Not JSON, fall through
      }

      // Try explicit "battery level" patterns
      const labeledMatch = msgString.match(/battery[_ ]?level["': ]+(\d+(\.\d+)?)/i);
      if (labeledMatch) return parseFloat(labeledMatch[1]);

      // If the whole payload is numeric (raw)
      const trimmed = msgString.trim();
      const direct = parseFloat(trimmed);
      if (!isNaN(direct) && trimmed === `${direct}`) return direct;

      // Fallback: last number in the string
      const matches = msgString.match(/(\d+(\.\d+)?)/g);
      if (matches && matches.length) return parseFloat(matches[matches.length - 1]);

      return null;
  }
}

module.exports = MacroDevice;
