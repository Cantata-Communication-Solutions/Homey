const { Driver } = require('homey');

class HaptiqueMacroDriver extends Driver {
  async onPairListDevices() {
    const app = this.homey.app;
    await app.ensureMqttConnected();
    const inventories = new Map();
    const handler = (topic, message) => {
      const parts = topic.split('/');
      if (parts.length !== 4 || parts[0] !== 'Haptique' || parts[3] !== 'list') return;
      const [, remoteId, kind] = parts;
      if (kind !== 'macro' && kind !== 'sequence') return;
      try {
        const items = JSON.parse(message);
        if (!Array.isArray(items)) return;
        inventories.set(`${remoteId}/${kind}`, items.filter(item => item && (item.id || item.Id) && item.name).map(item => {
          const targetId = String(item.id || item.Id);
          return {
            name: kind === 'sequence' ? `${item.name} (Sequence)` : item.name,
            data: {
              id: kind === 'macro' ? `${remoteId}-${targetId}` : `${remoteId}-sequence-${targetId}`,
              remoteId, macroName: item.name, macroId: targetId, kind,
            },
          };
        }));
      } catch (err) { this.error('Invalid MQTT inventory', err); }
    };
    const topics = ['Haptique/+/macro/list', 'Haptique/+/sequence/list'];
    try {
      for (const topic of topics) await app.subscribe(topic, handler);
      await new Promise(resolve => setTimeout(resolve, 5000));
      return Array.from(inventories.values()).flat();
    } finally {
      for (const topic of topics) await app.unsubscribe(topic, handler);
    }
  }
}
module.exports = HaptiqueMacroDriver;
