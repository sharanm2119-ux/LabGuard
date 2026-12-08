import { execFile } from 'node:child_process';
import { networkInterfaces, platform } from 'node:os';
import { Socket } from 'node:net';

// LAN addresses phones and the ESP32 can reach this laptop on (hotspot first when present).
export function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push({ name, address: a.address });
  }
  // Windows hotspot is usually 192.168.137.1; put it first.
  return out.sort((x, y) => (y.address.startsWith('192.168.137.') ? 1 : 0) - (x.address.startsWith('192.168.137.') ? 1 : 0));
}

function icmpPing(ip, timeoutMs) {
  const win = platform() === 'win32';
  const args = win ? ['-n', '1', '-w', String(timeoutMs), ip] : ['-c', '1', '-W', String(Math.ceil(timeoutMs / 1000)), ip];
  return new Promise((resolve, reject) => {
    execFile('ping', args, { timeout: timeoutMs + 1500, windowsHide: true }, (err, stdout) => {
      if (err && err.code === 'ENOENT') return reject(err);
      // Windows prints "Destination host unreachable" with exit code 0, so check the text too.
      const ok = !err && /ttl=/i.test(stdout || '');
      resolve(ok);
    });
  });
}

function tcpProbe(ip, timeoutMs) {
  // Fallback where ping is not installed: a refused connection still proves the host is up.
  const ports = [445, 3389, 22, 80];
  return Promise.all(ports.map(port => new Promise(resolve => {
    const s = new Socket();
    const done = up => { s.destroy(); resolve(up); };
    s.setTimeout(timeoutMs);
    s.once('connect', () => done(true));
    s.once('error', e => done(e.code === 'ECONNREFUSED'));
    s.once('timeout', () => done(false));
    s.connect(port, ip);
  }))).then(r => r.some(Boolean));
}

export async function checkReachable(ip, timeoutMs = 1200) {
  try {
    return await icmpPing(ip, timeoutMs);
  } catch {
    return tcpProbe(ip, timeoutMs);
  }
}
