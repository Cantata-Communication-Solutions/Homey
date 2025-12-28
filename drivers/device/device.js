const { Device } = require('homey');

class HaptiqueDevice extends Device {

  async onInit() {
    this.log(`🚀 DYNAMIC DRIVER: ${this.getName()}`);

    const remoteId = this.getData().remoteId;
    const deviceName = this.getSettings().device_name;

    // Fetch commands from MQTT
    const commands = await this.fetchCommands(remoteId, deviceName);

    // Add capabilities for each command
    // Use command_picker to dynamically set values
    const pickerValues = commands.map(cmd => ({ id: cmd.id, title: cmd.name }));
    await this.setCapabilityOptions('command_picker', { values: pickerValues });

    // Set fetched commands in settings for user reference
    const commandsList = commands.map(cmd => cmd.id).join('\n');
    await this.setSettings({ fetched_commands: commandsList });

    this.registerCapabilityListener('command_picker', async (value) => {
      this.log(`🔘 Command selected: ${value}`);
      await this.triggerCommand(value);
    });

    // Register listeners for standard capabilities
    const commandMappings = {
      volume_up: "VOLUME_UP",
      volume_down: "VOLUME_DOWN",
      volume_mute: "MUTE_UNMUTE",
      input_button: "INPUT",
      menu_button: "MENU"
    };

    for (const [cap, cmd] of Object.entries(commandMappings)) {
      if (this.hasCapability(cap)) {
        this.registerCapabilityListener(cap, async (value) => {
          this.log(`🔘 ${cap} triggered`);
          await this.triggerCommand(cmd);
        });
      }
    }

    // Special listener for onoff (Power toggle)
    if (this.hasCapability('onoff')) {
      this.registerCapabilityListener('onoff', async (value) => {
        this.log(`🔘 Power toggled to ${value}`);
        await this.triggerCommand("POWER");
      });
    }
  }

  async fetchCommands(remoteId, deviceName) {
    return new Promise((resolve, reject) => {
      if (!this.homey.app.mqttClient || !this.homey.app.mqttClient.connected) {
        return reject(new Error('MQTT Client Not Connected'));
      }

      const requestTopic = `Haptique/${remoteId}/device/${deviceName}/detail`;
      const responseTopic = `Haptique/${remoteId}/device/${deviceName}/commands`;
      let resolved = false;

      this.log(`🔍 Fetching commands: publishing to ${requestTopic}, subscribing to ${responseTopic}`);

      const handler = (t, message) => {
        if (t === responseTopic && !resolved) {
          const msgStr = message.toString();
          this.log(`📨 Received on ${responseTopic}: '${msgStr.substring(0, 100)}...'`);
          if (msgStr.trim().length > 0) {
            try {
              const cmds = JSON.parse(msgStr);
              this.log(`✅ Parsed commands: ${cmds.length} items`);
              resolved = true;
              this.homey.app.unsubscribe(responseTopic, handler);
              resolve(cmds);
            } catch (e) {
              this.error(`❌ JSON parse error: ${e.message}`);
              // Don't resolve, wait for next message
            }
          } else {
            this.log('📭 Received empty message, waiting for response...');
          }
        }
      };

      this.homey.app.subscribe(responseTopic, handler);
      this.homey.app.mqttClient.publish(requestTopic, '', { qos: 1, retain: false });
      this.log(`📤 Published empty payload to ${requestTopic}`);

      // Timeout after 10 seconds
      setTimeout(() => {
        if (!resolved) {
          this.log(`⏰ Timeout: No valid response on ${responseTopic} after 10 seconds`);
          resolved = true;
          this.homey.app.unsubscribe(responseTopic, handler);
          reject(new Error('Timeout fetching commands'));
        }
      }, 10000);
    });
  }

  // --- 🔫 TRIGGER COMMAND ---
  async triggerCommand(cmdId) {
      const remoteId = this.getData().remoteId;
      const deviceName = this.getSettings().device_name;
      const topic = `Haptique/${remoteId}/device/${deviceName}/trigger`;
      
      this.log(`🚀 SENDING: [${cmdId}]`);

      if (!this.homey.app.mqttClient || !this.homey.app.mqttClient.connected) {
          return this.error('❌ MQTT Client Not Connected');
      }

      try {
          this.homey.app.mqttClient.publish(topic, cmdId, { qos: 0, retain: false }, (err) => {
              if (err) this.error('❌ Publish Error:', err);
              // else this.log('✅ Sent');
          });
      } catch (err) {
          this.error('❌ CRASH:', err);
      }
  }
}

module.exports = HaptiqueDevice;