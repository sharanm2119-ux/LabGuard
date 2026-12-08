# LabGuard

One-tap lab incident alerts. A lab instructor reports a problem from a phone, or a smoke sensor
raises one on its own, and the network admin and safety officer see which lab, which system,
its IP and what to do, live. Built by Team Eclipse for THINK MIT Pitchfest (Care and Safety).

Everything runs on one laptop and its own Wi-Fi hotspot, so the demo needs no internet.

## What is in here

| Folder | What it is |
| --- | --- |
| `server/` | Node.js server: Express API, Socket.io live updates, SQLite database, alert rules |
| `web/` | The four screens (React): sign-in, instructor, admin dashboard + incident log, safety officer |
| `firmware/esp32_smoke/` | Arduino sketch for the ESP32 + MQ-2 smoke sensor |

Alert rules (severity, who is alerted, first steps) live in `server/rules.js`.
Sample labs, PCs, IPs and users live in `server/seed.js`: replace them with your real labs.

## Run it on the presentation laptop (Windows)

1. Install **Node.js 22 LTS** (22.13 or newer) from nodejs.org.
2. Open this folder in a terminal and run once:
   ```
   npm install
   npm run build
   ```
3. Start it: double-click `start-labguard.bat`, or run `npm start`.
   The terminal prints the addresses phones should open.
4. Open `http://localhost:3000` on the laptop and sign in as **Network admin (PIN 2222)**.
   Click **Turn on alert sound** in the left rail once.

Demo PINs: instructor **1111** (Lab 3), instructor **1112** (Lab 1), instructor **1115** (Lab 5, the smoke sensor lab), admin **2222**, safety officer **3333**.

## Phones and the hotspot

1. On the laptop: Settings > Network > Mobile hotspot. Set the name to `LabGuard`, the password to
   `labguard123`, and turn it on. The laptop's address on its hotspot is usually `192.168.137.1`.
2. Join that hotspot on both phones and the ESP32.
3. On a phone, scan the QR code in the dashboard's left rail, or open `http://192.168.137.1:3000`.
4. If Windows asks whether Node.js may use the network, allow **private networks**.

## The smoke sensor

Wiring for the ESP32 DevKit V1:

| Part | Connect to |
| --- | --- |
| MQ-2 VCC / GND | VIN (5V) / GND |
| MQ-2 AO | 10k resistor to GPIO34, plus 20k from GPIO34 to GND (keeps the pin under 3.3V) |
| Buzzer + | GPIO25 |
| Red LED / green LED (each with 220 Ω) | GPIO26 / GPIO27 |
| Push button (backup trigger) | GPIO14 to GND |

1. In Arduino IDE install the ESP32 boards package and pick **ESP32 Dev Module**.
2. Open `firmware/esp32_smoke/esp32_smoke.ino`, check `WIFI_NAME`, `WIFI_PASSWORD` and
   `SERVER_URL` (the laptop's hotspot address), and upload.
3. Power the sensor at least 2 minutes before the demo. Open the Serial Monitor (115200) in clean air
   and set `CLEAN_AIR_RAW` to the raw number it prints, then upload again.

No sensor yet? Run `npm run simulate-sensor` in a second terminal to fake one (type `s` + Enter for
smoke), or press **S** on the admin dashboard.

## Demo controls

- **S** on the dashboard, or *Simulate smoke* in the rail: ramps the Lab 5 sensor past the alert level.
- *Reset demo data* (click twice): clears demo alerts and reloads the sample data.
- *Check if PC-12 responds*: the server pings the system's IP from the registry. Sample IPs like
  `10.0.3.12` do not exist on the hotspot, so they show "not responding", which is the point of the demo.
  To show a reachable system, put a real device's IP for one PC in `server/seed.js`.

## Host it online (Render)

The repository includes `render.yaml`, so Render can host it for free with no settings to type.

1. Sign in at render.com with GitHub, then choose **New > Blueprint** and pick this repository.
2. Click **Apply**. The first build takes a few minutes; the app is then at `https://labguard-xxxx.onrender.com`.
3. The QR code in the dashboard points phones at that address on its own.

On the free plan the app sleeps after 15 minutes without visitors and takes about a minute to wake,
so open it before you present. Its data resets on every restart, which suits a demo.
Anyone with the link can use the demo PINs, so share it only with the judges.
The ESP32 still posts to the laptop over the hotspot; for the hosted copy use *Simulate smoke*.

## Develop

`npm run dev` runs the server with auto-restart and the web app with hot reload on port 5173.

Sign-in uses a PIN and is meant for the demo only: there are no passwords or sessions.
