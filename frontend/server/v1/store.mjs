import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';

const dir = process.env.QIZHI_DB_DIR || resolve(process.env.LOCALAPPDATA || homedir(), 'Qizhi_AI_Operations');
mkdirSync(dir, { recursive: true });
export const db = new DatabaseSync(resolve(dir, 'business-v1.sqlite'));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS migration(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS entity(kind TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(kind,id));
CREATE TABLE IF NOT EXISTS import_job(hash TEXT PRIMARY KEY, kind TEXT NOT NULL, filename TEXT NOT NULL, row_count INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS import_conflict(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, entity_id TEXT NOT NULL, incoming_hash TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_event(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, entity_id TEXT NOT NULL, changes TEXT NOT NULL, created_at TEXT NOT NULL);`);
db.exec('CREATE TABLE IF NOT EXISTS import_attempt(id INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
db.prepare('INSERT OR IGNORE INTO migration(version,applied_at) VALUES(3,?)').run(new Date().toISOString());
db.prepare('INSERT OR IGNORE INTO migration(version,applied_at) VALUES(2,?)').run(new Date().toISOString());
db.prepare('INSERT OR IGNORE INTO migration(version,applied_at) VALUES(1,?)').run(new Date().toISOString());

const root = resolve(import.meta.dirname, '../../src/mock/real');
for (const [kind, file, key] of [['channels','channels.json','channel_id'],['cases','cases.json','case_id'],['topics','topics.json','topic_id']]) {
  const rows = JSON.parse(readFileSync(resolve(root, file), 'utf8'));
  const insert = db.prepare('INSERT OR IGNORE INTO entity(kind,id,payload,updated_at) VALUES(?,?,?,?)');
  for (const row of rows) insert.run(kind, row[key], JSON.stringify({ ...row, source_type: 'public_snapshot', verification_status: 'unverified' }), new Date().toISOString());
}

export const idFields = { channels: 'channel_id', cases: 'case_id', topics: 'topic_id', posts: 'post_id', metrics: 'metric_id', plans: 'plan_id', donations: 'donation_id', reports: 'report_id', ai_runs: 'run_id' };
export function list(kind, includeDeleted=false) { return db.prepare('SELECT payload FROM entity WHERE kind=? ORDER BY id').all(kind).map(row => JSON.parse(row.payload)).filter(row=>includeDeleted||!row.deleted_at); }
export function get(kind, id) { const row = db.prepare('SELECT payload FROM entity WHERE kind=? AND id=?').get(kind, id); return row ? JSON.parse(row.payload) : null; }
export function put(kind, value) {
  const id = value[idFields[kind]];
  if (!id) throw new Error(`缺少 ${idFields[kind]}`);
  db.prepare('INSERT INTO entity(kind,id,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').run(kind, String(id), JSON.stringify(value), new Date().toISOString());
  return value;
}
export function hasImport(hash) { return Boolean(db.prepare('SELECT hash FROM import_job WHERE hash=?').get(hash)); }
export function addImport(hash, kind, filename, count) { db.prepare('INSERT INTO import_job(hash,kind,filename,row_count,created_at) VALUES(?,?,?,?,?)').run(hash,kind,filename,count,new Date().toISOString()); }
export function imports() { return db.prepare('SELECT * FROM import_job ORDER BY created_at DESC').all(); }
export function addConflict(kind,id,hash,reason) { db.prepare('INSERT INTO import_conflict(kind,entity_id,incoming_hash,reason,created_at) VALUES(?,?,?,?,?)').run(kind,id,hash,reason,new Date().toISOString()); }
export function audit(kind,id,changes) { db.prepare('INSERT INTO audit_event(kind,entity_id,changes,created_at) VALUES(?,?,?,?)').run(kind,id,JSON.stringify(changes),new Date().toISOString()); }
export function auditHistory(kind,id) { return db.prepare('SELECT * FROM audit_event WHERE kind=? AND entity_id=? ORDER BY id DESC').all(kind,id).map(row=>({...row,changes:JSON.parse(row.changes)})); }
export function logImport(value){db.prepare('INSERT INTO import_attempt(payload) VALUES(?)').run(JSON.stringify(value));}
export function importAttempts(){return db.prepare('SELECT id,payload FROM import_attempt ORDER BY id DESC').all().map(row=>({attempt_id:row.id,...JSON.parse(row.payload)}));}
