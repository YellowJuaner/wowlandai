import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { ApiError, missing } from './errors.mjs';

const tables = { topic: 'topic_generations', report: 'report_generations' };
export function openDatabase(file = fileURLToPath(new URL('../data/qizhi.sqlite', import.meta.url))) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 3000');
  for (const table of Object.values(tables)) db.exec(`CREATE TABLE IF NOT EXISTS ${table}(
    id TEXT PRIMARY KEY, input_snapshot TEXT NOT NULL, output_json TEXT NOT NULL,
    prompt_version TEXT NOT NULL, model_name TEXT NOT NULL, status TEXT NOT NULL,
    created_at TEXT NOT NULL, reviewed_at TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS review_actions(
    id TEXT PRIMARY KEY, generation_type TEXT NOT NULL, generation_id TEXT NOT NULL,
    action TEXT NOT NULL, reviewer TEXT, comment TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS import_batches(
      id TEXT PRIMARY KEY, summary TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS institution_rows(
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL,
      batch_id TEXT NOT NULL REFERENCES import_batches(id), row_num INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS institution_kind ON institution_rows(kind)`);
  return db;
}
export function transaction(db, operation) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = operation(); db.exec('COMMIT'); return result; }
  catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
}
export function save(db, kind, input, output) {
  if (!tables[kind]) throw new Error(`Unsupported generation kind: ${kind}`);
  db.prepare(`INSERT INTO ${tables[kind]}(id,input_snapshot,output_json,prompt_version,model_name,status,created_at)
    VALUES(?,?,?,?,?,?,?)`).run(output[`${kind}_id`], JSON.stringify(input), JSON.stringify(output), output.prompt_version, output.model_name, 'pending', output.created_at);
  return output;
}
export function list(db, kind, { page = 1, page_size = 20, source } = {}) {
  const table = kind === 'imports' ? 'import_batches' : tables[kind];
  if (!table) throw new Error(`Unsupported list kind: ${kind}`);
  if (kind === 'imports') {
    const total = db.prepare('SELECT count(*) AS total FROM import_batches').get().total;
    const items = db.prepare('SELECT id,summary,created_at FROM import_batches ORDER BY created_at DESC,rowid DESC LIMIT ? OFFSET ?')
      .all(page_size, (page - 1) * page_size).map(r => ({ import_id: r.id, ...JSON.parse(r.summary), created_at: r.created_at }));
    return { items, page, page_size, total };
  }
  const where = source ? "WHERE coalesce(json_extract(input_snapshot, '$.source'),'demo')=?" : '';
  const params = source ? [source] : [];
  const total = db.prepare(`SELECT count(*) AS total FROM ${table} ${where}`).get(...params).total;
  const items = db.prepare(`SELECT output_json,input_snapshot FROM ${table} ${where} ORDER BY created_at DESC,rowid DESC LIMIT ? OFFSET ?`)
    .all(...params, page_size, (page - 1) * page_size).map(r => ({ ...JSON.parse(r.output_json), source: JSON.parse(r.input_snapshot).source || 'demo' }));
  return { items, page, page_size, total };
}
export function find(db, kind, id) {
  const row = db.prepare(`SELECT output_json,input_snapshot FROM ${tables[kind]} WHERE id=?`).get(id);
  if (!row) throw missing();
  return { ...JSON.parse(row.output_json), source: JSON.parse(row.input_snapshot).source || 'demo' };
}
export function review(db, kind, id, { action, reviewer, comment }, requestId) {
  return transaction(db, () => {
    const output = find(db, kind, id);
    const status = action === 'approve' ? 'approved' : 'rejected';
    const now = new Date().toISOString();
    const update = db.prepare(`UPDATE ${tables[kind]} SET output_json=?,status=?,reviewed_at=? WHERE id=? AND status='pending'`)
      .run(JSON.stringify({ ...output, review_status: status, reviewed_at: now, review_request_id: requestId }), status, now, id);
    if (!update.changes) throw new ApiError(409, 'REVIEW_STATE_ERROR', '记录已审核，请刷新后查看');
    db.prepare('INSERT INTO review_actions(id,generation_type,generation_id,action,reviewer,comment,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(randomUUID(), kind, id, action, reviewer || 'operator', comment || '', now);
    return { ...output, review_status: status, reviewed_at: now, review_request_id: requestId };
  });
}
export function saveImport(db, { type, rows, summary, batchId = `IMP-${randomUUID()}` }) {
  const createdAt = new Date().toISOString();
  return transaction(db, () => {
    db.prepare('INSERT INTO import_batches(id,summary,created_at) VALUES(?,?,?)').run(batchId, JSON.stringify({ type, ...summary, row_count: rows.length }), createdAt);
    const insert = db.prepare('INSERT INTO institution_rows(id,kind,payload,batch_id,row_num) VALUES(?,?,?,?,?)');
    rows.forEach((row, i) => insert.run(row[summary.id_field], type, JSON.stringify(row), batchId, i + 2));
    return { import_id: batchId, type, ...summary, row_count: rows.length, created_at: createdAt };
  });
}
export function findImport(db, id) {
  const batch = db.prepare('SELECT id,summary,created_at FROM import_batches WHERE id=?').get(id);
  if (!batch) throw missing();
  const rows = db.prepare('SELECT row_num,payload FROM institution_rows WHERE batch_id=? ORDER BY row_num').all(id)
    .map(r => ({ row: r.row_num, data: JSON.parse(r.payload) }));
  return { import_id: batch.id, ...JSON.parse(batch.summary), created_at: batch.created_at, rows };
}
