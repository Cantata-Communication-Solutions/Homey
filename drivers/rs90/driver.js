const { Driver } = require('homey');

class RS90Driver extends Driver {

  async onInit() {
    this.log('🚀 RS90 Hardware Driver Init');
  }

  async onPairListDevices() {
    const client = this.homey.app.mqttClient;
    if (!client || !client.connected) {
        throw new Error('MQTT Not Connected');
    }

    this.log('🔎 Scanning for Haptique Hardware...');
    const foundDevices = new Map();

    return new Promise((resolve) => {
        
        // 1. LISTEN for ANY activity from a remote
        const scanHandler = (topic, message) => {
            // Topic format: Haptique/{ID}/...
            const parts = topic.split('/');
            
            // Just verify it's a Haptique topic
            if (parts[0] === 'Haptique' && parts.length >= 2) {
                
                const deviceId = parts[1]; // Extract ID
                
                // IGNORE "global" or test topics, only want real IDs
                if (deviceId === 'global') return;

                if (!foundDevices.has(deviceId)) {
                    this.log(`🎉 Found Remote Hardware: ${deviceId}`);
                    
                    foundDevices.set(deviceId, {
                        name: `Haptique RS90 (${deviceId.slice(-4)})`,
                        data: { 
                            id: deviceId // Saves 'a05f...'
                        },
                        settings: {
                            device_id: deviceId
                        }
                    });
                }
            }
        };

        // 2. SUBSCRIBE to everything to catch the remote waking up
        client.subscribe('Haptique/#');
        client.on('message', scanHandler);

        // 3. FINISH after 3 seconds
        setTimeout(() => {
            client.unsubscribe('Haptique/#');
            client.removeListener('message', scanHandler);
            
            const devices = Array.from(foundDevices.values());
            this.log(`✅ Scan finished. Found: ${devices.length} remotes.`);
            resolve(devices);
        }, 3000);
    });
  }
}

module.exports = RS90Driver;
