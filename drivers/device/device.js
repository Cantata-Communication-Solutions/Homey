const { Device } = require('homey');

class HaptiqueDevice extends Device {

  async onInit() {
    this.log(`🚀 DYNAMIC DRIVER: ${this.getName()}`);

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
    this.refreshCommands();
  }

  async refreshCommands() {
    if (this.refreshingCommands) return;
    this.refreshingCommands = true;
    try {
      await this.homey.app.ensureMqttConnected();
      const commands = await this.fetchCommands(this.getData().remoteId, this.getSettings().device_name);
      if (!Array.isArray(commands)) throw new Error('Invalid command list');
      await this.setCapabilityOptions('command_picker', { values: commands.map(cmd => ({ id: cmd.id, title: cmd.name })) });
      await this.setSettings({ fetched_commands: commands.map(cmd => cmd.id).join('\n') });
      await this.setAvailable();
      if (this.refreshTimer) clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    } catch (err) {
      this.error('Could not refresh commands:', err.message);
      if (!this.refreshTimer) this.refreshTimer = setInterval(() => this.refreshCommands(), 60000);
      await this.setUnavailable('Waiting for MQTT device commands');
    } finally {
      this.refreshingCommands = false;
    }
  }

  async onDeleted() {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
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

      this.homey.app.subscribe(responseTopic, handler)
        .then(() => this.homey.app.publish(requestTopic, ''))
        .catch(err => {
          if (!resolved) {
            resolved = true;
            this.homey.app.unsubscribe(responseTopic, handler);
            reject(err);
          }
        });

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
      const deviceId = this.getData().deviceId;
      const topic = `Haptique/${remoteId}/device/${deviceId || deviceName}/trigger`;
      
      this.log(`🚀 SENDING: [${cmdId}]`);

      await this.homey.app.ensureMqttConnected();
      await this.homey.app.publish(topic, String(cmdId));
  }
}

module.exports = HaptiqueDevice;
