// Seeds the demo database: labs, systems with IPs, users, the smoke sensor and a month of
// resolved incidents. Replace the sample labs with your college's real labs before the pitch.
import { db, createSchema, dropAll, run } from './db.js';
import { ISSUE_TYPES } from './rules.js';
import { pathToFileURL } from 'node:url';

export const LABS = [
  { id: 1, name: 'Lab 1', block: 'A', floor: 1, room: 'A-104' },
  { id: 2, name: 'Lab 2', block: 'A', floor: 2, room: 'A-206' },
  { id: 3, name: 'Lab 3', block: 'B', floor: 1, room: 'B-108' },
  { id: 4, name: 'Lab 4', block: 'B', floor: 1, room: 'B-112' },
  { id: 5, name: 'Lab 5', block: 'B', floor: 2, room: 'B-204' },
  { id: 6, name: 'Lab 6', block: 'C', floor: 1, room: 'C-101' },
];

export const USERS = [
  { name: 'Lab 3 instructor', role: 'instructor', pin: '1111', lab_id: 3 },
  { name: 'Lab 1 instructor', role: 'instructor', pin: '1112', lab_id: 1 },
  { name: 'Lab 5 instructor', role: 'instructor', pin: '1115', lab_id: 5 },
  { name: 'Network admin', role: 'admin', pin: '2222', lab_id: null },
  { name: 'Safety officer', role: 'safety', pin: '3333', lab_id: null },
];

const BENCHES = 3, SEATS = 4; // 12 systems per lab

export function seed({ now = new Date() } = {}) {
  dropAll();
  createSchema();
  db.exec('BEGIN');
  try {
    for (const l of LABS) run('INSERT INTO labs (id,name,block,floor,room) VALUES (?,?,?,?,?)', l.id, l.name, l.block, l.floor, l.room);
    for (const l of LABS) {
      let n = 1;
      for (let b = 1; b <= BENCHES; b++) for (let s = 1; s <= SEATS; s++, n++) {
        run('INSERT INTO systems (lab_id,label,ip,bench,seat) VALUES (?,?,?,?,?)', l.id, `PC-${String(n).padStart(2, '0')}`, `10.0.${l.id}.${n}`, b, s);
      }
    }
    for (const u of USERS) run('INSERT INTO users (name,role,pin,lab_id) VALUES (?,?,?,?)', u.name, u.role, u.pin, u.lab_id);
    run('INSERT INTO sensors (id,lab_id,type,label,threshold) VALUES (1,5,?,?,40)', 'smoke', 'ESP32-05 smoke sensor');

    // Past month of resolved incidents. PC-07 in Lab 1 crashes three times, so it is flagged.
    const sys = (lab, label) => db.prepare('SELECT id FROM systems WHERE lab_id=? AND label=?').get(lab, label).id;
    const history = [
      { daysAgo: 21, lab: 1, pc: 'PC-07', type: 'crash', ack: 6, fix: 40 },
      { daysAgo: 15, lab: 3, pc: 'PC-04', type: 'hardware', ack: 11, fix: 95 },
      { daysAgo: 12, lab: 1, pc: 'PC-07', type: 'crash', ack: 4, fix: 35 },
      { daysAgo: 9, lab: 2, pc: 'PC-10', type: 'network', ack: 3, fix: 22 },
      { daysAgo: 6, lab: 4, pc: 'PC-02', type: 'hardware', ack: 8, fix: 60 },
      { daysAgo: 4, lab: 1, pc: 'PC-07', type: 'crash', ack: 2, fix: 30 },
      { daysAgo: 2, lab: 6, pc: 'PC-11', type: 'network', ack: 5, fix: 18 },
    ];
    const admin = 3;
    for (const h of history) {
      const rule = ISSUE_TYPES[h.type];
      const t0 = new Date(now.getTime() - h.daysAgo * 864e5 - 3 * 36e5);
      const at = m => new Date(t0.getTime() + m * 6e4).toISOString();
      const raisedBy = h.lab === 1 ? 2 : 1;
      const r = run(`INSERT INTO incidents (lab_id,system_id,type,category,severity,status,source,raised_by,created_at,acked_at,progress_at,resolved_at)
        VALUES (?,?,?,?,?,'resolved','manual',?,?,?,?,?)`,
        h.lab, sys(h.lab, h.pc), h.type, rule.category, rule.severity, raisedBy, at(0), at(h.ack), at(h.ack + 2), at(h.fix));
      const id = Number(r.lastInsertRowid);
      run('INSERT INTO incident_events (incident_id,status,by_user,at) VALUES (?,?,?,?)', id, 'raised', raisedBy, at(0));
      run('INSERT INTO incident_events (incident_id,status,by_user,at) VALUES (?,?,?,?)', id, 'acknowledged', admin, at(h.ack));
      run('INSERT INTO incident_events (incident_id,status,by_user,at) VALUES (?,?,?,?)', id, 'in_progress', admin, at(h.ack + 2));
      run('INSERT INTO incident_events (incident_id,status,by_user,at) VALUES (?,?,?,?)', id, 'resolved', admin, at(h.fix));
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed();
  console.log('Demo data loaded: 6 labs, 72 systems, 4 users, 1 sensor, 7 past incidents.');
}
