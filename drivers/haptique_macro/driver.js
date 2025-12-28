const { Driver } = require('homey');

class HaptiqueMacroDriver extends Driver {

  async onInit() {
    this.log('🚀 Macro Discovery Driver Init');
  }

  async onPairListDevices() {
    const client = this.homey.app.mqttClient;
    if (!client || !client.connected) throw new Error('MQTT Not Connected');

    this.log('🔎 Listening for Macro lists...');
    const foundMacros = new Map();

    return new Promise((resolve) => {
        
        // 1. LISTEN for the LIST, not the device status
        const listHandler = (topic, message) => {
            // Topic: Haptique/{RemoteID}/macro/list
            const parts = topic.split('/');
            
            // Check strictly for "macro" and "list"
            if (parts[0] === 'Haptique' && parts[2] === 'macro' && parts[3] === 'list') {
                const remoteId = parts[1];
                
                try {
                    const macros = JSON.parse(message.toString());
                    
                    // Add every macro found in the JSON
                    if (Array.isArray(macros)) {
                        macros.forEach(macro => {
                            // Check for id/Id and name
                            const mId = macro.id || macro.Id;
                            
                            if (mId && macro.name) {
                                const uniqueId = `${remoteId}-${mId}`;
                                
                                if (!foundMacros.has(uniqueId)) {
                                    // NAME IT "Macro Name", not "Haptique Remote"
                                    foundMacros.set(uniqueId, {
                                        name: `${macro.name}`, 
                                        data: {
                                            id: uniqueId,
                                            remoteId: remoteId,
                                            macroName: macro.name
                                        }
                                    });
                                }
                            }
                        });
                    }
                } catch (err) {
                    this.error('JSON Error', err);
                }
            }
        };

        // 2. SUBSCRIBE only to macro lists
        client.subscribe('Haptique/+/macro/list');
        client.on('message', listHandler);

        // 3. WAIT 5 SECONDS
        setTimeout(() => {
            client.unsubscribe('Haptique/+/macro/list');
            client.removeListener('message', listHandler);
            
            const results = Array.from(foundMacros.values());
            this.log(`🏁 Found ${results.length} Macros.`);
            resolve(results);
        }, 5000);
    });
  }
}

module.exports = HaptiqueMacroDriver;