// PC health agents and the heartbeat watchdog.
//
// Each lab PC runs agent/labguard-agent.mjs, which sends a heartbeat every few seconds.
// The watchdog raises an alert only when:
//   1. HEARTBEAT_MISSES heartbeats in a row are missed,
//   2. no "shutting down" message came first (a normal shutdown never alerts),
//   3. it is lab hours (LABGUARD_LAB_HOURS, e.g. "08:00-18:00"; unset means always),
//   4. and, after waiting one more interval, the PC is still silent. The server then pings it
//      and records the result as evidence.
// If most of a lab goes silent together, it raises ONE alert for the lab instead of one per PC.
import { all, get, run } from './db.js';
import { checkReachable } from './net.js';
import { HEARTBEAT_MISSES, LAB_GROUP_MIN, LAB_GROUP_SHARE } from './rules.js';

const TZ = process.env.LABGUARD_TZ || 'Asia/Kolkata';
const LAB_HOURS = process.env.LABGUARD_LAB_HOURS || '';

export function inLabHours(date = new Date()) {
  const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(LAB_HOURS.trim());
  if (!m) return true;
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  const [h, mi] = hm.split(':').map(Number);
  const now = h * 60 + mi, from = +m[1] * 60 + +m[2], to = +m[3] * 60 + +m[4];
  return from <= to ? now >= from && now < to : now >= from || now < to;
}

export function createAgents({ createIncident, getIncident, emitIncident, emitAgents, nowIso }) {
  // systemId -> agent. States: online | off (shut down normally) | missing (missed beats)
  // | checking (being pinged) | down (alert raised) | grouped (part of a lab alert) | quiet (after hours)
  const agents = new Map();
  let fleet = null; // simulated Lab 4 PCs for the stage demo

  const summary = a => ({
    systemId: a.systemId, labId: a.labId, label: a.label, hostname: a.hostname, state: a.state,
    lastSeen: a.lastSeen, intervalMs: a.intervalMs, virtual: a.virtual, incidentId: a.incidentId || null,
    stats: a.stats || null,
  });
  const list = () => [...agents.values()].map(summary).sort((x, y) => x.labId - y.labId || x.label.localeCompare(y.label));
  const silent = a => ['missing', 'checking', 'down', 'grouped', 'quiet'].includes(a.state);

  // Live heartbeat state for an alert card.
  function forIncident(row) {
    if (row.system_id) {
      const a = agents.get(row.system_id);
      return a ? { state: a.state, lastSeen: a.lastSeen, hostname: a.hostname } : null;
    }
    if (row.type === 'lab_down') {
      const mine = [...agents.values()].filter(a => a.labId === row.lab_id && a.state !== 'off');
      return { online: mine.filter(a => a.state === 'online').length, total: mine.length };
    }
    return null;
  }

  const clock = () => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());

  function closeIncident(id, note) {
    const t = nowIso();
    // No one responded, so no response time is recorded: the admin's average stays honest.
    run("UPDATE incidents SET status = 'resolved', resolved_at = ? WHERE id = ? AND status != 'resolved'", t, id);
    run('INSERT INTO incident_events (incident_id,status,by_user,note,at) VALUES (?,?,?,?,?)', id, 'resolved', null, note, t);
    emitIncident(getIncident(id));
  }

  function relatedIncidents(a) {
    const ids = new Set();
    if (a.incidentId) ids.add(a.incidentId);
    for (const r of all("SELECT id FROM incidents WHERE status != 'resolved' AND source = 'agent' AND (system_id = ? OR (type = 'lab_down' AND lab_id = ?))", a.systemId, a.labId)) ids.add(r.id);
    return [...ids];
  }

  function heartbeat({ labId, label, systemId, hostname, ip, intervalMs, event, stats, sentAt, virtual = false }) {
    const sys = systemId
      ? get('SELECT s.id, s.lab_id, s.label, s.ip FROM systems s WHERE s.id = ?', Number(systemId))
      : get('SELECT s.id, s.lab_id, s.label, s.ip FROM systems s WHERE s.lab_id = ? AND upper(s.label) = upper(?)', Number(labId), String(label || ''));
    if (!sys) return null;
    const prev = agents.get(sys.id);
    // A slow heartbeat that was sent before the goodbye must not bring the PC back online.
    const at = Number(sentAt) || 0;
    if (prev && event !== 'shutdown' && prev.state === 'off' && at && prev.offAt && at < prev.offAt)
      return { system: sys.label, labId: sys.lab_id, state: prev.state, intervalMs: prev.intervalMs, missesBeforeAlert: HEARTBEAT_MISSES };
    const prevState = prev ? prev.state : null;
    const wasSilent = prev && silent(prev);
    const a = prev || { systemId: sys.id, labId: sys.lab_id, label: sys.label, firstSeen: nowIso() };
    Object.assign(a, {
      hostname: String(hostname || a.hostname || sys.label).slice(0, 60),
      ip: ip ? String(ip).slice(0, 45) : a.ip || sys.ip,
      registryIp: sys.ip,
      intervalMs: Math.min(300000, Math.max(1000, Number(intervalMs) || 30000)),
      lastSeen: nowIso(),
      lastSeenMs: Date.now(),
      virtual: Boolean(virtual),
      stats: stats && typeof stats === 'object' ? {
        cpu: Number.isFinite(+stats.cpu) ? Math.round(+stats.cpu) : null,
        mem: Number.isFinite(+stats.mem) ? Math.round(+stats.mem) : null,
        uptimeMin: Number.isFinite(+stats.uptimeMin) ? Math.round(+stats.uptimeMin) : null,
      } : a.stats,
    });
    a.state = event === 'shutdown' ? 'off' : 'online';
    if (event === 'shutdown') a.offAt = at || Date.now();
    if (event !== 'shutdown') { a.missingSince = null; }
    agents.set(sys.id, a);
    if (wasSilent && a.state === 'online') {
      // Back after an alert: the PC is working again, so its alert closes by itself.
      const back = `${a.label} came back online at ${clock()}: closed automatically`;
      for (const r of all("SELECT id FROM incidents WHERE status != 'resolved' AND source = 'agent' AND type = 'offline' AND system_id = ?", a.systemId)) closeIncident(r.id, back);
      // A lab-wide alert closes once no PC in that lab is still silent.
      const labSilent = [...agents.values()].some(x => x.labId === a.labId && silent(x));
      if (!labSilent) for (const r of all("SELECT id FROM incidents WHERE status != 'resolved' AND source = 'agent' AND type = 'lab_down' AND lab_id = ?", a.labId)) closeIncident(r.id, 'All PCs in the lab are back online: closed automatically');
      for (const id of relatedIncidents(a)) emitIncident(getIncident(id));
    } else if (event === 'shutdown') for (const id of relatedIncidents(a)) emitIncident(getIncident(id));
    if (a.state === 'online') a.incidentId = null;
    if (prevState !== a.state) emitAgents(list());
    return { system: sys.label, labId: sys.lab_id, state: a.state, intervalMs: a.intervalMs, missesBeforeAlert: HEARTBEAT_MISSES };
  }

  async function confirmAndRaise(a) {
    a.state = 'checking';
    emitAgents(list());
    // Ping the address the agent reported (the PC's own LAN address), else the registry IP.
    const up = a.virtual ? false : await checkReachable(a.ip || a.registryIp).catch(() => false);
    if (a.state !== 'checking') return; // it came back while we were pinging
    const open = get("SELECT id FROM incidents WHERE system_id = ? AND type = 'offline' AND status != 'resolved'", a.systemId);
    const secs = Math.round((Date.now() - a.lastSeenMs) / 1000);
    const note = up
      ? `No heartbeat for ${secs} s, but the PC still answers ping. It may be frozen, or the LabGuard agent was closed.`
      : `No heartbeat for ${secs} s (${HEARTBEAT_MISSES} missed) and no reply to ping. No shutdown signal was sent.`;
    let inc;
    if (open) inc = getIncident(open.id);
    else {
      inc = createIncident({ labId: a.labId, systemId: a.systemId, type: 'offline', note, source: 'agent' });
      run('UPDATE incidents SET reachability = ?, checked_at = ? WHERE id = ?', up ? 'reachable' : 'unreachable', nowIso(), inc.id);
      inc = getIncident(inc.id);
      emitIncident(inc);
    }
    a.state = 'down';
    a.incidentId = inc.id;
    emitAgents(list());
  }

  function tick() {
    const now = Date.now();
    let changed = false;
    for (const a of agents.values()) {
      if (a.state === 'online' && now - a.lastSeenMs >= a.intervalMs * HEARTBEAT_MISSES + 500) {
        a.state = inLabHours() ? 'missing' : 'quiet';
        a.missingSince = now;
        changed = true;
      }
    }
    // Group by lab first: many PCs dropping together is one fault, not many.
    const labs = new Map();
    for (const a of agents.values()) if (a.state !== 'off') labs.set(a.labId, [...(labs.get(a.labId) || []), a]);
    for (const [labId, fleetInLab] of labs) {
      const down = fleetInLab.filter(silent);
      const fresh = down.filter(a => a.state === 'missing');
      if (!fresh.length) continue;
      if (down.length >= LAB_GROUP_MIN && down.length / fleetInLab.length >= LAB_GROUP_SHARE) {
        let group = get("SELECT id FROM incidents WHERE lab_id = ? AND type = 'lab_down' AND status != 'resolved'", labId);
        if (!group) {
          const names = down.map(a => a.label).sort().join(', ');
          const inc = createIncident({
            labId, type: 'lab_down', source: 'agent',
            note: `${down.length} of ${fleetInLab.length} PCs stopped sending heartbeats at the same time (${names}). Likely the lab's switch or power, not ${down.length} separate faults.`,
          });
          group = { id: inc.id };
          // Fold any single-PC alerts from this lab into the lab alert.
          for (const a of down) {
            if (a.incidentId && a.incidentId !== inc.id) closeIncident(a.incidentId, 'Merged into the lab-wide alert');
          }
        }
        for (const a of down) { a.state = 'grouped'; a.incidentId = group.id; }
        changed = true;
      } else {
        // Wait one more interval so PCs on the same switch can drop together, then confirm.
        for (const a of fresh) if (now - a.missingSince >= Math.max(a.intervalMs, 2000)) confirmAndRaise(a);
      }
    }
    if (changed) emitAgents(list());
  }

  // ---- stage demo: 12 simulated PCs in Lab 4 ----
  function fleetBeat() {
    if (!fleet || fleet.cut) return;
    for (const s of fleet.systems) heartbeat({ systemId: s.id, hostname: `LAB4-${s.label}`, intervalMs: 2000, virtual: true });
  }
  function demoFleet(action) {
    if (action === 'start' || action === 'restore') {
      if (!fleet) fleet = { systems: all('SELECT id, label FROM systems WHERE lab_id = 4 ORDER BY id'), timer: setInterval(fleetBeat, 2000) };
      fleet.cut = false;
      fleetBeat();
    } else if (action === 'cut') {
      if (fleet) fleet.cut = true;
    } else if (action === 'stop') {
      if (fleet) { clearInterval(fleet.timer); for (const s of fleet.systems) agents.delete(s.id); fleet = null; }
    }
    emitAgents(list());
    return { running: Boolean(fleet), cut: Boolean(fleet?.cut) };
  }
  const fleetState = () => ({ running: Boolean(fleet), cut: Boolean(fleet?.cut) });

  // After "Reset demo data" the incidents are gone: forget links, simulated PCs and any PC
  // that is not reporting right now. Running agents reappear with their next heartbeat.
  function reset() {
    demoFleet('stop');
    for (const [id, a] of agents) {
      const live = a.state !== 'off' && Date.now() - a.lastSeenMs < a.intervalMs * HEARTBEAT_MISSES;
      if (live) { a.state = 'online'; a.incidentId = null; } else agents.delete(id);
    }
    emitAgents(list());
  }

  setInterval(tick, 1000).unref();
  return { heartbeat, list, forIncident, demoFleet, fleetState, reset };
}
