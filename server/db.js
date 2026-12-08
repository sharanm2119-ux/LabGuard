import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DB_PATH = process.env.LABGUARD_DB || join(here, '..', 'data', 'labguard.db');
mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

export function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('instructor','admin','safety')),
      pin TEXT NOT NULL UNIQUE, phone TEXT, lab_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS labs (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, block TEXT NOT NULL, floor INTEGER NOT NULL, room TEXT
    );
    CREATE TABLE IF NOT EXISTS systems (
      id INTEGER PRIMARY KEY, lab_id INTEGER NOT NULL REFERENCES labs(id), label TEXT NOT NULL, ip TEXT NOT NULL,
      bench INTEGER NOT NULL DEFAULT 1, seat INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS sensors (
      id INTEGER PRIMARY KEY, lab_id INTEGER NOT NULL REFERENCES labs(id), type TEXT NOT NULL,
      label TEXT NOT NULL, threshold REAL NOT NULL, last_value REAL, last_seen TEXT
    );
    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY, lab_id INTEGER NOT NULL REFERENCES labs(id), system_id INTEGER REFERENCES systems(id),
      sensor_id INTEGER REFERENCES sensors(id), type TEXT NOT NULL, category TEXT NOT NULL, severity TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'raised', source TEXT NOT NULL DEFAULT 'manual', note TEXT,
      raised_by INTEGER REFERENCES users(id), created_at TEXT NOT NULL, acked_at TEXT, progress_at TEXT,
      resolved_at TEXT, reachability TEXT, checked_at TEXT
    );
    CREATE TABLE IF NOT EXISTS incident_events (
      id INTEGER PRIMARY KEY, incident_id INTEGER NOT NULL REFERENCES incidents(id), status TEXT NOT NULL,
      by_user INTEGER REFERENCES users(id), note TEXT, at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
    CREATE INDEX IF NOT EXISTS idx_incidents_system ON incidents(system_id, created_at);
  `);
}

export function dropAll() {
  db.exec(`
    DROP TABLE IF EXISTS incident_events; DROP TABLE IF EXISTS incidents; DROP TABLE IF EXISTS sensors;
    DROP TABLE IF EXISTS systems; DROP TABLE IF EXISTS users; DROP TABLE IF EXISTS labs;
  `);
}

export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);
