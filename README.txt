Haptique RS90 integration connects your universal remote to Homey via MQTT.

The app creates virtual switches in Homey that trigger specific macros on your RS90 remote and keeps them in sync with feedback from the device.

Features include macro switches for favorites such as Netflix, Music, or System Off, direct local control through your MQTT broker, and real-time status synchronization.

Setup instructions:
Add a device by going to Devices > + > Haptique > Haptique Macro.
Select New Haptique Macro.
Open the tile settings, enter your MQTT Broker IP, RS90 Device ID, and the exact macro name (case sensitive).
Save to activate the switch.

Requirements:
Haptique RS90 Remote.
MQTT Broker such as Mosquitto.
Homey Pro (2023/2026)
Homey SHS
