#!/usr/bin/env node
// LabGuard PC health agent. Runs on a lab PC and sends a heartbeat to the LabGuard server.
// If the heartbeats stop without a "shutting down" message, the server raises an alert.
// It sends only health data: PC name, CPU and memory use, uptime. Never screens, keys or browsing.
//
// Usage (needs Node 18 or newer, nothing to install):
//   node labguard-agent.mjs --server https://labguard-7jmu.onrender.com --lab 3 --pc PC-12
//   add --demo for a 2-second heartbeat on stage (normal: every 30 seconds)
//
// While it runs:  Q or Ctrl+C = shut down normally (no alert)
//                 X           = simulate a crash: stop without saying goodbye (alert follows)
import os from 'node:os';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const flag = name => process.argv.includes(`--${name}`);

const SERVER = String(arg('server', 'http://localhost:3000')).replace(/\/$/, '');
const LAB = Number(arg('lab', 3));
const PC = String(arg('pc', 'PC-12'));
const KEY = arg('key', process.env.LABGUARD_DEVICE_KEY || 'labguard-demo-key');
const DEMO = flag('demo');
const INTERVAL = Number(arg('interval', DEMO ? 2 : 30)) * 1000;

function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return null;
}

// CPU use since the last heartbeat (os.loadavg is always 0 on Windows).
let lastCpu = os.cpus();
function cpuPercent() {
  const now = os.cpus();
  let idle = 0, total = 0;
  now.forEach((c, i) => {
    const p = lastCpu[i]?.times || c.times;
    const d = k => c.times[k] - p[k];
    idle += d('idle');
    total += d('user') + d('nice') + d('sys') + d('idle') + d('irq');
  });
  lastCpu = now;
  return total > 0 ? Math.round((1 - idle / total) * 100) : 0;
}

const stats = () => ({
  cpu: cpuPercent(),
  mem: Math.round((1 - os.freemem() / os.totalmem()) * 100),
  uptimeMin: Math.round(os.uptime() / 60),
});

const time = () => new Date().toLocaleTimeString();
let sent = 0, failing = false;

async function beat(event) {
  const body = { lab: LAB, pc: PC, hostname: os.hostname(), ip: lanIp(), intervalMs: INTERVAL, stats: stats(), sentAt: Date.now() };
  if (event) body.event = event;
  const r = await fetch(`${SERVER}/api/agents/heartbeat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-device-key': KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

async function loop() {
  try {
    await beat();
    sent++;
    if (failing || sent === 1) console.log(`${time()}  heartbeat ok  (Lab ${LAB}, ${PC})${failing ? '  connection back' : ''}`);
    else if (sent % (DEMO ? 15 : 10) === 0) console.log(`${time()}  ${sent} heartbeats sent`);
    failing = false;
  } catch (e) {
    if (!failing) console.log(`${time()}  cannot reach the server: ${e.message}. Still trying...`);
    failing = true;
  }
}

let timer = null, stopping = false;
async function stop(clean) {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  if (clean) {
    try { await beat('shutdown'); console.log(`\n${time()}  told the server this PC is shutting down normally. No alert will be raised.`); }
    catch { console.log(`\n${time()}  could not reach the server to say goodbye.`); }
  } else {
    console.log(`\n${time()}  simulated crash: heartbeats stopped with no goodbye. The server will raise an alert after ${3 * INTERVAL / 1000} s.`);
  }
  process.exit(0);
}

console.log(`LabGuard PC agent\n  Server:    ${SERVER}\n  This PC:   Lab ${LAB}, ${PC} (${os.hostname()}, ${lanIp() || 'no LAN address'})\n  Heartbeat: every ${INTERVAL / 1000} s${DEMO ? ' (demo mode)' : ''}\n  Keys:      Q or Ctrl+C = normal shutdown, X = simulate a crash\n`);
// Listen for Ctrl+C, Q and X before the first heartbeat, so a goodbye is never lost.
process.on('SIGINT', () => stop(true));
process.on('SIGTERM', () => stop(true));
process.on('SIGHUP', () => stop(true)); // console window closed on Windows
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', k => {
    if (k === 'q' || k === 'Q' || k === '\u0003') stop(true);
    if (k === 'x' || k === 'X') stop(false);
  });
}

await loop();
if (!stopping) timer = setInterval(loop, INTERVAL);
