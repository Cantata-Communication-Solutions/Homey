# Haptique RS90 Integration

Connect your Haptique RS90 Universal Remote to Homey via MQTT. 

This app allows you to create virtual switches in Homey that trigger specific Macros on your RS90 remote.

## Features
- **Macro Switches**: Create individual toggle switches for your favorite RS90 Macros (e.g., "Netflix", "Music", "System Off").
- **MQTT Integration**: Direct local control via your MQTT Broker.
- **Real-time Sync**: Switches update status based on RS90 feedback.

## Setup Instructions
1. **Add Device**: Go to Devices > + > Haptique > Haptique Macro.
2. **Select**: Choose "New Haptique Macro".
3. **Configure**: 
   - Long-press the new tile and go to **Settings**.
   - Enter your **MQTT Broker IP** and **RS90 Device ID**.
   - Enter the exact **Macro Name** (case sensitive) you want this switch to control.
4. **Save**: The switch is now active!

## Requirements
- Haptique RS90 Remote
- MQTT Broker (e.g., Mosquitto)
- Homey Pro (2023) 
