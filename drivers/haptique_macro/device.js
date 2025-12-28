const { Device } = require('homey');

class HaptiqueMacroDevice extends Device {

  async onInit() {
    this.log(`🚀 Macro Device Init: ${this.getName()}`);

    this.registerCapabilityListener('onoff', async (value) => {
        // Get the data we saved during discovery
        const { remoteId, macroName } = this.getData();
        
        // Topic: Haptique/{ID}/macro/{NAME}/trigger
        const topic = `Haptique/${remoteId}/macro/${macroName}/trigger`;
        const payload = value ? "on" : "off";

        try {
            this.log(`👉 Triggering: ${macroName}`);
            await this.homey.app.publish(topic, payload);
            
            // UX Feature: Auto-reset button to "off" (Momentary Switch)
            if (value) {
                setTimeout(() => {
                    this.setCapabilityValue('onoff', false).catch(this.error);
                }, 500);
            }
            
            return value;
        } catch (err) {
            this.error(err);
            throw new Error('MQTT Error');
        }
    });
  }
}

module.exports = HaptiqueMacroDevice;