const { Driver } = require('homey');

class HaptiqueDriver extends Driver {
  async onPair(session) {
    session.setHandler('list_devices', async () => {
      // Call discovery in app.js
      const devices = await this.homey.app.discoverDevices();
      if (devices.length === 0) {
        throw new Error('No devices found. Ensure your Remote is on and connected to MQTT.');
      }
      return devices;
    });
  }
}

module.exports = HaptiqueDriver;