This app connects Homey to Haptique RS90 through a standard MQTT broker.

Test the app: https://homey.app/a/com.haptique.rs90/test/
Community discussion: https://community.haptique.io/t/homey-app-for-haptique/640

Setup
1. Configure the RS90 and Homey app to use the same MQTT broker.
2. In Homey, open Haptique app settings and enter the broker host, port and credentials.
3. Add an RS90, a Haptique device, or a macro/sequence from Devices > Add > Haptique. Discovery uses the retained MQTT lists published by the RS90.

Features
- Control device commands and use the Send Command flow action. Device settings list available command IDs.
- Add macros and sequences as switches. Their ON/OFF state follows RS90 status messages; failed executions can be inspected in app logs. Existing macro switches remain supported.
- The RS90 device shows battery and online status. Its settings show installed app package IDs, the last launched app, and current RGB effect JSON when published by the remote.
- Flow actions launch an installed app by package ID or unique name, refresh discovery, control the RS90 light, and set or stop RGB effects. RGB effects use the JSON format published by the remote at Haptique/<remote ID>/RGB/effect.
- The RS90 key trigger supplies the key ID as a flow token.

Commands are sent without MQTT retain. A successful MQTT publish confirms broker acceptance, not that the remote completed an action or that physical equipment changed state. Macro and sequence state is updated when the remote reports completion.

Requirements: Haptique RS90 with standard MQTT support, an MQTT broker, and a compatible Homey Pro or Homey Self-Hosted Server.
