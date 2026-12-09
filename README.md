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
| `agent/` | PC health agent: runs on each lab PC and sends heartbeats |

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

## PC health agents (automatic fault detection)

Each lab PC runs a small agent that sends a heartbeat to LabGuard. It needs Node 18 or newer and nothing else:

```
node agent/labguard-agent.mjs --server https://labguard-7jmu.onrender.com --lab 3 --pc PC-12
```

Add `--demo` on stage for a 2-second heartbeat (normally every 30 seconds). `--lab` and `--pc` must match a
system in the lab registry. While it runs, **Q** or **Ctrl+C** shuts it down normally (no alert) and **X**
simulates a crash (heartbeats stop with no goodbye).

How the server decides to alert:

1. **3 missed heartbeats in a row.** One late heartbeat proves nothing.
2. **No "shutting down" message first.** A normal shutdown never alerts.
3. **Lab hours only**, if `LABGUARD_LAB_HOURS` is set (for example `08:00-18:00`, time zone `LABGUARD_TZ`,
   default Asia/Kolkata). Unset means always.
4. **A ping check.** The server pings the PC and records the result: no reply means power or network; a reply
   means the PC is up but frozen, or the agent was closed.
5. **One alert per lab.** If at least 3 PCs and half the lab go silent together, LabGuard raises one
   "Many PCs down at once" alert (likely the switch or power) instead of one per PC.

The instructor's phone gets the alert with their steps and a **Not a problem** button, which closes a false
alarm and logs who closed it. When a PC's heartbeat comes back, its alert **closes by itself** (logged as
"closed automatically", with no response time counted), and a lab-wide alert closes once every PC in the lab
is back. The agent sends only health data (PC name, CPU, memory, uptime), never screens,
keys or browsing.

On the hosted Render server the ping step cannot reach PCs inside a college network, so it always reports
no reply there; on a campus the server runs on the college network and the ping works.

## Demo controls

- **S** on the dashboard, or *Simulate smoke* in the rail: ramps the Lab 5 sensor past the alert level.
- **L** on the dashboard, or the *Lab 4 PCs* button: starts 12 simulated Lab 4 PCs, then cuts and restores
  their switch, to show the one-alert-per-lab rule. The panel labels them as simulated.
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
