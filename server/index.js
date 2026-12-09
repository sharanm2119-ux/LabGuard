import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { db, all, get, run, createSchema } from './db.js';
import { seed } from './seed.js';
import {
  ISSUE_TYPES, SEVERITY_RANK, STATUSES, REPEAT_THRESHOLD, REPEAT_WINDOW_DAYS,
  SENSOR_CONSECUTIVE, SENSOR_OFFLINE_MS,
} from './rules.js';
import { lanAddresses, checkReachable } from './net.js';
import { createAgents } from './agents.js';

const PORT = Number(process.env.PORT || 3000);
const DEVICE_KEY = process.env.LABGUARD_DEVICE_KEY || 'labguard-demo-key';
const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, '..', 'dist');

createSchema();
if (!get('SELECT COUNT(*) AS n FROM labs').n) seed();

const app = express();
app.use(express.json({ limit: '32kb' }));
const http = createServer(app);
const io = new Server(http, { cors: { origin: true } });

const nowIso = () => new Date().toISOString();
let agents = null; // PC health agents, set up below

// ---------- shaping ----------
function repeatCounts() {
  const since = new Date(Date.now() - REPEAT_WINDOW_DAYS * 864e5).toISOString();
  const rows = all(`SELECT system_id, COUNT(*) AS n FROM incidents
    WHERE system_id IS NOT NULL AND type IN ('crash','hardware','network','offline') AND created_at >= ?
    GROUP BY system_id`, since);
  return new Map(rows.map(r => [r.system_id, r.n]));
}

function shapeIncident(row, repeats = repeatCounts()) {
  const rule = ISSUE_TYPES[row.type];
  const events = all(`SELECT e.status, e.note, e.at, u.name AS by_name, u.role AS by_role
    FROM incident_events e LEFT JOIN users u ON u.id = e.by_user WHERE incident_id = ? ORDER BY e.at, e.id`, row.id);
  const n = row.system_id ? repeats.get(row.system_id) || 0 : 0;
  return {
    id: row.id,
    type: row.type,
    typeLabel: rule.label,
    category: row.category,
    severity: row.severity,
    status: row.status,
    source: row.source,
    note: row.note,
    steps: rule.steps,
    instructorSteps: rule.instructorSteps,
    routedTo: rule.routedTo,
    lab: { id: row.lab_id, name: row.lab_name, block: row.block, floor: row.floor, room: row.room },
    system: row.system_id ? { id: row.system_id, label: row.system_label, ip: row.ip } : null,
    sensor: row.sensor_id ? { id: row.sensor_id, label: row.sensor_label } : null,
    raisedBy: row.raised_by_name || null,
    createdAt: row.created_at,
    ackedAt: row.acked_at,
    progressAt: row.progress_at,
    resolvedAt: row.resolved_at,
    responseSeconds: row.acked_at ? Math.round((Date.parse(row.acked_at) - Date.parse(row.created_at)) / 1000) : null,
    reachability: row.reachability,
    checkedAt: row.checked_at,
    repeatCount: n,
    repeatFlag: n >= REPEAT_THRESHOLD,
    auto: Boolean(rule.auto),
    agent: agents ? agents.forIncident(row) : null,
    events,
  };
}

const INCIDENT_SQL = `SELECT i.*, l.name AS lab_name, l.block, l.floor, l.room, s.label AS system_label, s.ip,
  se.label AS sensor_label, u.name AS raised_by_name
  FROM incidents i JOIN labs l ON l.id = i.lab_id LEFT JOIN systems s ON s.id = i.system_id
  LEFT JOIN sensors se ON se.id = i.sensor_id LEFT JOIN users u ON u.id = i.raised_by`;

function getIncident(id) {
  const row = get(`${INCIDENT_SQL} WHERE i.id = ?`, id);
  return row ? shapeIncident(row) : null;
}

function listIncidents({ open } = {}) {
  const repeats = repeatCounts();
  const rows = all(`${INCIDENT_SQL} ${open ? "WHERE i.status != 'resolved'" : ''} ORDER BY i.created_at DESC`);
  const list = rows.map(r => shapeIncident(r, repeats));
  if (open) list.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.createdAt.localeCompare(a.createdAt));
  return list;
}

function labsWithStatus() {
  const labs = all('SELECT * FROM labs ORDER BY block, floor, id');
  const systems = all('SELECT * FROM systems ORDER BY lab_id, id');
  const open = all("SELECT id, lab_id, system_id, severity, type FROM incidents WHERE status != 'resolved'");
  const repeats = repeatCounts();
  return labs.map(l => {
    const mine = open.filter(o => o.lab_id === l.id);
    const worst = mine.reduce((w, o) => (w == null || SEVERITY_RANK[o.severity] < SEVERITY_RANK[w] ? o.severity : w), null);
    return {
      ...l,
      status: worst ? (worst === 'critical' ? 'critical' : 'warning') : 'ok',
      openCount: mine.length,
      systems: systems.filter(s => s.lab_id === l.id).map(s => ({
        ...s,
        open: mine.some(o => o.system_id === s.id),
        repeatFlag: (repeats.get(s.id) || 0) >= REPEAT_THRESHOLD,
      })),
    };
  });
}

function sensorState(id = 1) {
  const s = get('SELECT * FROM sensors WHERE id = ?', id);
  if (!s) return null;
  const lab = get('SELECT * FROM labs WHERE id = ?', s.lab_id);
  const online = s.last_seen ? Date.now() - Date.parse(s.last_seen) < SENSOR_OFFLINE_MS : false;
  return { ...s, lab, online, history: sensorHistory.get(s.id) || [] };
}

function stats() {
  const open = get("SELECT COUNT(*) AS n FROM incidents WHERE status != 'resolved'").n;
  const critical = get("SELECT COUNT(*) AS n FROM incidents WHERE status != 'resolved' AND severity = 'critical'").n;
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const resolvedToday = get("SELECT COUNT(*) AS n FROM incidents WHERE status = 'resolved' AND resolved_at >= ?", startOfDay.toISOString()).n;
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const r = get(`SELECT AVG((julianday(acked_at) - julianday(created_at)) * 86400) AS avgAck,
    COUNT(*) AS n FROM incidents WHERE acked_at IS NOT NULL AND created_at >= ?`, since);
  return { open, critical, resolvedToday, avgAckSeconds: r.avgAck ? Math.round(r.avgAck) : null, total30: r.n };
}

// ---------- broadcasting ----------
function broadcastLabs() { io.emit('labs:status', labsWithStatus()); io.emit('stats', stats()); }

function createIncident({ labId, systemId = null, sensorId = null, type, note = null, raisedBy = null, source = 'manual' }) {
  const rule = ISSUE_TYPES[type];
  const t = nowIso();
  const r = run(`INSERT INTO incidents (lab_id,system_id,sensor_id,type,category,severity,status,source,note,raised_by,created_at)
    VALUES (?,?,?,?,?,?,'raised',?,?,?,?)`, labId, systemId, sensorId, type, rule.category, rule.severity, source, note, raisedBy, t);
  const id = Number(r.lastInsertRowid);
  run('INSERT INTO incident_events (incident_id,status,by_user,note,at) VALUES (?,?,?,?,?)', id, 'raised', raisedBy,
    source === 'sensor' ? 'Raised automatically by the sensor' : source === 'agent' ? 'Detected automatically by the PC health agent' : null, t);
  const inc = getIncident(id);
  io.emit('incident:new', inc);
  broadcastLabs();
  return inc;
}

agents = createAgents({
  createIncident,
  getIncident,
  nowIso,
  emitIncident: inc => { if (inc) { io.emit('incident:updated', inc); broadcastLabs(); } },
  emitAgents: list => io.emit('agents', list),
});

// ---------- API ----------
const bad = (res, code, message) => res.status(code).json({ error: message });

function userFrom(req) {
  const id = Number(req.get('x-user-id'));
  return id ? get('SELECT id, name, role, lab_id FROM users WHERE id = ?', id) : null;
}

app.post('/api/login', (req, res) => {
  const pin = String(req.body?.pin || '').trim();
  const u = get('SELECT id, name, role, lab_id FROM users WHERE pin = ?', pin);
  if (!u) return bad(res, 401, 'That PIN does not match any user. Check the PIN and try again.');
  res.json({ user: u });
});

app.get('/api/bootstrap', (req, res) => {
  res.json({
    labs: labsWithStatus(),
    incidents: listIncidents({ open: true }),
    sensor: sensorState(1),
    stats: stats(),
    agents: agents.list(),
    fleet: agents.fleetState(),
    issueTypes: Object.fromEntries(Object.entries(ISSUE_TYPES).map(([k, v]) => [k, { label: v.label, category: v.category, severity: v.severity, needsSystem: v.needsSystem, auto: Boolean(v.auto), steps: v.steps, instructorSteps: v.instructorSteps }])),
  });
});

app.get('/api/labs', (req, res) => res.json(labsWithStatus()));
app.get('/api/incidents', (req, res) => res.json(listIncidents({ open: req.query.open === '1' })));
app.get('/api/stats', (req, res) => res.json(stats()));

app.post('/api/incidents', (req, res) => {
  const u = userFrom(req);
  const { labId, systemId, type, note } = req.body || {};
  const rule = ISSUE_TYPES[type];
  if (!rule || rule.auto) return bad(res, 400, 'Pick what is wrong before sending.');
  const lab = get('SELECT id FROM labs WHERE id = ?', Number(labId));
  if (!lab) return bad(res, 400, 'Pick a lab before sending.');
  let sys = null;
  if (systemId) {
    sys = get('SELECT id FROM systems WHERE id = ? AND lab_id = ?', Number(systemId), lab.id);
    if (!sys) return bad(res, 400, 'That system is not in this lab.');
  } else if (rule.needsSystem) return bad(res, 400, 'Pick the system that has the problem.');
  const dupe = sys && get("SELECT id FROM incidents WHERE system_id = ? AND type = ? AND status != 'resolved'", sys.id, type);
  if (dupe) return res.status(200).json({ incident: getIncident(dupe.id), duplicate: true });
  const inc = createIncident({ labId: lab.id, systemId: sys?.id ?? null, type, note: note ? String(note).slice(0, 280) : null, raisedBy: u?.id ?? null });
  res.status(201).json({ incident: inc });
});

const STATUS_COL = { acknowledged: 'acked_at', in_progress: 'progress_at', resolved: 'resolved_at' };
app.patch('/api/incidents/:id', (req, res) => {
  const u = userFrom(req);
  const id = Number(req.params.id);
  const { status, note } = req.body || {};
  if (!STATUSES.includes(status) || status === 'raised') return bad(res, 400, 'Unknown status.');
  const cur = get('SELECT * FROM incidents WHERE id = ?', id);
  if (!cur) return bad(res, 404, 'This alert no longer exists. Refresh the page.');
  if (STATUSES.indexOf(status) <= STATUSES.indexOf(cur.status) && !(status === 'acknowledged' && note))
    return res.json({ incident: getIncident(id) });
  const t = nowIso();
  // Fill in any skipped steps so response times stay meaningful.
  for (const s of STATUSES.slice(1, STATUSES.indexOf(status) + 1)) {
    const col = STATUS_COL[s];
    if (!cur[col]) run(`UPDATE incidents SET ${col} = ? WHERE id = ?`, t, id);
  }
  run('UPDATE incidents SET status = ? WHERE id = ?', STATUSES.indexOf(status) > STATUSES.indexOf(cur.status) ? status : cur.status, id);
  run('INSERT INTO incident_events (incident_id,status,by_user,note,at) VALUES (?,?,?,?,?)', id, status, u?.id ?? null, note ? String(note).slice(0, 120) : null, t);
  const inc = getIncident(id);
  io.emit('incident:updated', inc);
  broadcastLabs();
  res.json({ incident: inc });
});

app.post('/api/incidents/:id/ping', async (req, res) => {
  const id = Number(req.params.id);
  const row = get('SELECT i.id, s.ip FROM incidents i LEFT JOIN systems s ON s.id = i.system_id WHERE i.id = ?', id);
  if (!row) return bad(res, 404, 'This alert no longer exists.');
  if (!row.ip) return bad(res, 400, 'This alert has no system IP to check.');
  const up = await checkReachable(row.ip);
  run('UPDATE incidents SET reachability = ?, checked_at = ? WHERE id = ?', up ? 'reachable' : 'unreachable', nowIso(), id);
  const inc = getIncident(id);
  io.emit('incident:updated', inc);
  res.json({ incident: inc });
});

// ---------- sensor ----------
const sensorHistory = new Map(); // id -> last 60 readings
const overCount = new Map();

function handleReading(sensorId, value) {
  const s = get('SELECT * FROM sensors WHERE id = ?', sensorId);
  if (!s) return null;
  const v = Math.max(0, Math.min(100, Number(value)));
  const t = nowIso();
  run('UPDATE sensors SET last_value = ?, last_seen = ? WHERE id = ?', v, t, s.id);
  const h = sensorHistory.get(s.id) || [];
  h.push({ v, at: t });
  while (h.length > 60) h.shift();
  sensorHistory.set(s.id, h);
  const n = v >= s.threshold ? (overCount.get(s.id) || 0) + 1 : 0;
  overCount.set(s.id, n);
  let raised = null;
  if (n >= SENSOR_CONSECUTIVE) {
    const openOne = get("SELECT id FROM incidents WHERE sensor_id = ? AND status != 'resolved'", s.id);
    if (!openOne) raised = createIncident({ labId: s.lab_id, sensorId: s.id, type: 'fire', source: 'sensor' });
  }
  io.emit('sensor:reading', sensorState(s.id));
  return { value: v, threshold: s.threshold, alert: Boolean(raised || n >= SENSOR_CONSECUTIVE) };
}

app.post('/api/sensors/:id/reading', (req, res) => {
  if (req.get('x-device-key') !== DEVICE_KEY) return bad(res, 401, 'Wrong device key.');
  const out = handleReading(Number(req.params.id), req.body?.value);
  if (!out) return bad(res, 404, 'Unknown sensor.');
  res.json(out);
});

// Mark the sensor offline on screens when readings stop.
setInterval(() => {
  const s = sensorState(1);
  if (s && s.last_seen) io.emit('sensor:reading', s);
}, 4000);

// ---------- PC health agents ----------
app.post('/api/agents/heartbeat', (req, res) => {
  if (req.get('x-device-key') !== DEVICE_KEY) return bad(res, 401, 'Wrong device key.');
  const b = req.body || {};
  const out = agents.heartbeat({
    labId: b.lab, label: b.pc, hostname: b.hostname, ip: b.ip, intervalMs: b.intervalMs,
    event: b.event === 'shutdown' ? 'shutdown' : null, stats: b.stats, sentAt: b.sentAt,
  });
  if (!out) return bad(res, 404, `No system "${b.pc}" in lab ${b.lab}. Check --lab and --pc.`);
  res.json(out);
});
app.get('/api/agents', (req, res) => res.json(agents.list()));

// ---------- demo controls (presenter only) ----------
app.post('/api/demo/fleet', (req, res) => {
  const action = String(req.body?.action || '');
  if (!['start', 'cut', 'restore', 'stop'].includes(action)) return bad(res, 400, 'Unknown action.');
  const state = agents.demoFleet(action);
  io.emit('fleet', state);
  res.json(state);
});

let simTimer = null;
app.post('/api/demo/simulate-sensor', (req, res) => {
  // Backup for the stage: ramps the Lab 5 smoke reading past the threshold over about 4 seconds.
  clearInterval(simTimer);
  let v = sensorState(1)?.last_value ?? 12;
  if (!Number.isFinite(v) || v > 30) v = 12;
  simTimer = setInterval(() => {
    v = Math.min(82, v + 9 + Math.random() * 4);
    handleReading(1, v);
    if (v >= 82) {
      clearInterval(simTimer);
      // Settle back down slowly afterwards, as real smoke would clear.
      let d = v;
      simTimer = setInterval(() => { d = Math.max(10, d - 6); handleReading(1, d); if (d <= 10) clearInterval(simTimer); }, 1500);
    }
  }, 500);
  res.json({ ok: true });
});

app.post('/api/demo/reset', (req, res) => {
  clearInterval(simTimer);
  sensorHistory.clear();
  overCount.clear();
  seed();
  agents.reset();
  io.emit('fleet', agents.fleetState());
  io.emit('demo:reset');
  broadcastLabs();
  io.emit('sensor:reading', sensorState(1));
  res.json({ ok: true });
});

app.get('/api/join', async (req, res) => {
  const addrs = lanAddresses();
  // On a hosting service (Render sets RENDER_EXTERNAL_URL) phones join through the public address.
  const publicUrl = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL;
  const host = req.query.host || addrs[0]?.address || 'localhost';
  const url = publicUrl ? publicUrl.replace(/\/?$/, '/') : `http://${host}:${PORT}/`;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 0, color: { dark: '#22313F', light: '#00000000' } });
  res.json({ url, svg, addresses: addrs.map(a => a.address) });
});

// ---------- web app ----------
if (existsSync(DIST)) {
  // Built files have a hash in their name, so they can be cached for good; index.html must
  // always be fetched fresh, or a browser keeps showing an old version after an update.
  app.use('/assets', express.static(join(DIST, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(DIST, { setHeaders: res => res.setHeader('Cache-Control', 'no-cache') }));
  app.get(/^(?!\/api|\/socket\.io).*/, (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(join(DIST, 'index.html')); });
} else {
  app.get('/', (req, res) => res.type('text').send('LabGuard server is running. Build the web app with "npm run build", or use "npm run dev".'));
}

io.on('connection', socket => {
  socket.emit('sensor:reading', sensorState(1));
});

http.listen(PORT, '0.0.0.0', () => {
  const addrs = lanAddresses();
  console.log('\n  LabGuard is running\n');
  console.log(`  This laptop:   http://localhost:${PORT}/`);
  for (const a of addrs) console.log(`  Phones (${a.name}):  http://${a.address}:${PORT}/`);
  console.log(`\n  ESP32 posts to: http://${addrs[0]?.address || '<laptop-ip>'}:${PORT}/api/sensors/1/reading`);
  console.log(`  PC agent:       node agent/labguard-agent.mjs --server http://${addrs[0]?.address || '<laptop-ip>'}:${PORT} --lab 3 --pc PC-12 --demo`);
  console.log('  Demo PINs: instructor 1111, admin 2222, safety officer 3333\n');
});

process.on('SIGINT', () => { db.close(); process.exit(0); });
