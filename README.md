<p align="center">
  <img src="assets/images/large.jpg" alt="Haptique" width="560">
</p>

<h1 align="center">Haptique for Homey</h1>

<p align="center">
  Bring your Haptique RS90 devices, macros and sequences into Homey over MQTT.
</p>

<p align="center">
  <a href="https://homey.app/a/com.haptique.rs90/test/"><strong>Install the Homey test app</strong></a> ·
  <a href="https://community.haptique.io/t/homey-app-for-haptique/640">Community discussion</a> ·
  <a href="https://github.com/Cantata-Communication-Solutions/Homey/issues">Report an issue</a>
</p>

> **Test release:** The Homey app is available through the test link above. Please share what works and any problems in the community discussion.

## How it works

```mermaid
flowchart LR
    H["Homey<br/>Haptique app"] <-->|MQTT| B["MQTT broker"]
    B <-->|MQTT| R["Haptique RS90"]
    R --> D["Devices, macros,<br/>sequences and apps"]
```

Homey and the RS90 connect to the same MQTT broker. The remote publishes its available devices, macros, sequences and other information; the Homey app uses that information to discover controls and send commands.

| Add to Homey | What you can do |
| --- | --- |
| **Haptique RS90** | See battery and online status, use remote key events in Flows, and access app and RGB information in device settings. |
| **Devices** | Control discovered devices, select available commands and send command IDs from a Flow. |
| **Macros & Sequences** | Add macros and sequences as switches. Their reported ON/OFF state is reflected in Homey. |

## What you need

- A compatible Homey Pro or Homey Self-Hosted Server.
- A Haptique RS90 running a version with standard MQTT support.
- An MQTT broker reachable by both Homey and the RS90, with its host, port, username and password available. The standard RS90 connection requires broker credentials.
- Devices, macros or sequences already configured on your RS90 if you want to add them to Homey.

## Get started

### 1. Install the test app

Open the **[Haptique Homey test app](https://homey.app/a/com.haptique.rs90/test/)** and follow Homey's installation steps for your Homey.

### 2. Connect MQTT

1. Configure standard MQTT on the RS90 to connect to your broker.
2. In Homey, open the **Haptique app settings** and enter the broker IP address or host, port and credentials. The default MQTT port is `1883`.
3. Save the settings. Use the same broker for Homey and the RS90.

### 3. Add your RS90 and controls

1. In Homey, go to **Devices → Add device** and find **Haptique**.
2. Add **Haptique RS90** to see its battery and status.
3. Add **Devices** for the equipment configured on the RS90, and **Macros & Sequences** for the activities you want to control.
4. Select the items shown during discovery. The RS90 publishes discovery information to the broker, so make sure it is connected to MQTT before pairing.

## Use it in Homey

### Run a device command

Open a paired Haptique device and use its controls or command picker. For a Flow, choose **Send Command**, select the device and enter a command ID from the device's **Available Commands** settings. The available commands depend on the device configuration.

### Run a macro or sequence

Add it under **Macros & Sequences**, then use its switch in Homey or a Flow. The RS90 publishes the completed ON/OFF state; an execution failure can leave the previous state in place.

### Create more Flows

| Card | Example use |
| --- | --- |
| **An RS90 key is pressed** | Start a Flow from a physical remote key. The card supplies the key ID as a token. |
| **Launch app on RS90** | Launch an installed Android app by package ID or a unique app name. The RS90 device settings list discovered apps. |
| **Refresh RS90 discovery** | Ask the remote to republish its MQTT discovery information. |
| **Turn on / turn off RS90 light** | Control the remote's light; the on action takes a duration in seconds. |
| **Set / stop RS90 RGB effect** | Send an effect JSON object or stop the current effect. The remote publishes effect examples under `Haptique/<remote ID>/RGB/effect`. |

## Troubleshooting

- **Nothing appears during pairing:** Confirm both devices can reach the same broker, check the broker credentials and make sure the RS90 is connected. Retry pairing after it has published discovery information.
- **A command is missing:** Check **Available Commands** in the Homey device settings and confirm the command exists in the RS90 configuration. Use the advertised command ID in Flows.
- **A macro or sequence doesn't run:** Check that it works on the RS90 and that the remote is online. The switch reflects the state reported by the remote after execution.
- **An app won't launch:** Use the package ID listed in the RS90 device settings; an app name must be unique on the remote.

A successful MQTT publish means the broker accepted the message; it does not by itself confirm that the remote completed the action or that physical equipment changed state. Executable requests are sent without MQTT retain.

## Development

The app declares Node.js 18 or later. To validate or run it with the current Homey CLI, follow the [Homey CLI setup requirements](https://apps.developer.homey.app/the-basics/getting-started) (including Node.js 24 or later).

```sh
npm ci
npm test
homey app validate
```

`README.txt` is the plain-text description used by the Homey App Store; this file is the GitHub project guide. Please keep both descriptions consistent when user-facing behavior changes.

## Feedback

Join the [Haptique community discussion](https://community.haptique.io/t/homey-app-for-haptique/640) or [open a GitHub issue](https://github.com/Cantata-Communication-Solutions/Homey/issues). When reporting a problem, include your Homey and RS90 versions, what you tried and any relevant errors. Please omit broker passwords and other credentials.
