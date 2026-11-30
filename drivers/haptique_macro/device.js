const { Device } = require('homey');

class HaptiqueMacroDevice extends Device {
  async onInit() {
    const { remoteId, macroName, macroId, kind = 'macro' } = this.getData();
    const target = macroId || macroName; // Existing paired devices only stored a name.
    const base = `Haptique/${remoteId}/${kind}/${target}`;
    this.statusTopic = `${base}/status`;
    this.resultTopic = `${base}/result`;
    this.statusHandler = (topic, message) => {
      if (topic === this.statusTopic) {
        const status = message.trim().toUpperCase();
        if (status === 'ON' || status === 'OFF') {
          this.setCapabilityValue('onoff', status === 'ON').catch(err => this.error(err));
        }
      } else if (topic === this.resultTopic) {
        try {
          const result = JSON.parse(message);
          if (result.status === 'failed' || result.status === 'rejected') {
            this.error('Execution failed:', result.error || result.status);
            this.homey.app.publish(`${base}/currentstatus`, '').catch(err => this.error(err));
          }
        } catch (err) { this.error('Invalid execution result', err); }
      }
    };
    this.registerCapabilityListener('onoff', async value => {
      await this.homey.app.ensureMqttConnected();
      await this.homey.app.publish(`${base}/trigger`, value ? 'on' : 'off');
    });
    await this.homey.app.subscribe(this.statusTopic, this.statusHandler);
    await this.homey.app.subscribe(this.resultTopic, this.statusHandler);
    if (this.homey.app.mqttClient && this.homey.app.mqttClient.connected) {
      await this.homey.app.publish(`${base}/currentstatus`, '').catch(err => this.error(err));
    }
  }

  async onDeleted() {
    await this.homey.app.unsubscribe(this.statusTopic, this.statusHandler);
    await this.homey.app.unsubscribe(this.resultTopic, this.statusHandler);
  }
}
module.exports = HaptiqueMacroDevice;
