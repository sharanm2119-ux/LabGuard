// Pretends to be the ESP32 so the dashboard can be tested without hardware.
// Usage: npm run simulate-sensor -- [server-url]   (Ctrl+C to stop)
// Type "s" + Enter to blow "smoke" at it, "c" + Enter to clear.
const base = process.argv[2] || 'http://localhost:3000';
const key = process.env.LABGUARD_DEVICE_KEY || 'labguard-demo-key';
let target = 12, value = 12;
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { if (d.trim() === 's') target = 80; if (d.trim() === 'c') target = 12; });
setInterval(async () => {
  value += (target - value) * 0.35 + (Math.random() - 0.5) * 2;
  try {
    const r = await fetch(`${base}/api/sensors/1/reading`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-device-key': key }, body: JSON.stringify({ value: Math.round(value) }) });
    const j = await r.json();
    console.log(`smoke ${String(Math.round(value)).padStart(3)}%  ${j.alert ? 'ALERT' : 'ok'}`);
  } catch (e) { console.log('server not reachable:', e.message); }
}, 2000);
console.log(`Fake sensor posting to ${base} every 2 s. Type s + Enter for smoke, c + Enter to clear.`);
