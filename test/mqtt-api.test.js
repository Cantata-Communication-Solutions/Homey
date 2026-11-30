const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const load = Module._load;
Module._load = function (name, ...args) {
  if (name === 'homey') return { App: class {}, Device: class {}, Driver: class {} };
  return load.call(this, name, ...args);
};
const MacroDriver = require('../drivers/haptique_macro/driver');
const MacroDevice = require('../drivers/haptique_macro/device');
const Remote = require('../drivers/rs90/device');

test('discovers separate macro and sequence IDs and cleans up subscriptions', async () => {
  const driver = new MacroDriver(); driver.error = () => {};
  const removed = [];
  driver.homey = { app: {
    ensureMqttConnected: async () => {},
    subscribe: async (topic, handler) => {
      const kind = topic.split('/')[2];
      handler(`Haptique/remote/${kind}/list`, JSON.stringify([{ id: 'same', name: 'Movie' }]));
    },
    unsubscribe: async topic => removed.push(topic),
  } };
  const original = global.setTimeout;
  global.setTimeout = callback => original(callback, 0);
  try {
    const devices = await driver.onPairListDevices();
    assert.deepEqual(devices.map(d => [d.data.id, d.data.kind]), [
      ['remote-same', 'macro'], ['remote-sequence-same', 'sequence'],
    ]);
    assert.equal(removed.length, 2);
  } finally { global.setTimeout = original; }
});

test('sequence switch follows status, uses ID and refreshes after failure', async () => {
  const device = new MacroDevice(); const handlers = {}; const published = []; let listener; const values = [];
  device.getData = () => ({ remoteId: 'r', macroName: 'Movie', macroId: 's1', kind: 'sequence' });
  device.registerCapabilityListener = (_name, cb) => { listener = cb; };
  device.setCapabilityValue = async (...args) => { values.push(args); };
  device.error = () => {};
  device.homey = { app: { mqttClient: { connected: true }, ensureMqttConnected: async () => {},
    subscribe: async (topic, cb) => { handlers[topic] = cb; }, unsubscribe: async () => {},
    publish: async (...args) => { published.push(args); } } };
  await device.onInit();
  await listener(true);
  handlers['Haptique/r/sequence/s1/status']('Haptique/r/sequence/s1/status', 'ON');
  handlers['Haptique/r/sequence/s1/status']('Haptique/r/sequence/s1/status', 'UNKNOWN');
  handlers['Haptique/r/sequence/s1/result']('Haptique/r/sequence/s1/result', '{"status":"rejected","error":"execution_busy"}');
  assert.deepEqual(values, [['onoff', true]]);
  assert.deepEqual(published, [['Haptique/r/sequence/s1/currentstatus', ''], ['Haptique/r/sequence/s1/trigger', 'on'], ['Haptique/r/sequence/s1/currentstatus', '']]);
});

test('remote processes only root status and ignores empty key events', async () => {
  const device = new Remote(); let handler; const states = []; const events = []; const settings = [];
  device.getSettings = () => ({ device_id: 'r' });
  device.hasCapability = name => name === 'alarm_generic'; device.log = () => {}; device.error = () => {};
  device.setCapabilityValue = async (...args) => states.push(args);
  device.setAvailable = async () => {}; device.setUnavailable = async () => {};
  device.setSettings = async value => settings.push(value);
  device.homey = { __: s => s, app: { subscribe: async (_topic, cb) => { handler = cb; }, publish: async () => {} },
    flow: { getDeviceTriggerCard: () => ({ trigger: async (_device, tokens) => events.push(tokens) }) } };
  await device.onInit();
  handler('Haptique/r/status', 'online');
  handler('Haptique/r/macro/x/status', 'OFF');
  handler('Haptique/r/keys', '');
  handler('Haptique/r/keys', 'button:12');
  handler('Haptique/r/app/list', '[{"id":"pkg","name":"App"}]');
  assert.deepEqual(states, [['alarm_generic', true], ['alarm_generic', false]]);
  assert.deepEqual(events, [{ key: '12' }]);
  assert.deepEqual(settings, [{ installed_apps: 'App — pkg' }]);
  clearInterval(device.pollingInterval);
});

test('device registers controls while offline and retries command discovery', async () => {
  const HaptiqueDevice = require('../drivers/device/device');
  const device = new HaptiqueDevice(); const listeners = {}; let retry; let connected = false;
  device.getName = () => 'TV'; device.getData = () => ({ remoteId: 'r' });
  device.getSettings = () => ({ device_name: 'TV' }); device.log = () => {}; device.error = () => {};
  device.hasCapability = () => true;
  device.registerCapabilityListener = (name, cb) => { listeners[name] = cb; };
  device.setUnavailable = async () => {}; device.setAvailable = async () => {};
  device.setCapabilityOptions = async () => {}; device.setSettings = async () => {};
  device.fetchCommands = async () => [{ id: 'POWER', name: 'Power' }];
  device.homey = { app: { ensureMqttConnected: async () => { if (!connected) throw new Error('offline'); } } };
  const originalSet = global.setInterval; const originalClear = global.clearInterval;
  global.setInterval = cb => { retry = cb; return 1; }; global.clearInterval = () => {};
  try {
    await device.onInit();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(typeof listeners.onoff, 'function');
    assert.equal(typeof retry, 'function');
    connected = true;
    retry();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(device.refreshTimer, null);
  } finally { global.setInterval = originalSet; global.clearInterval = originalClear; }
});
