import { DatabaseSync, backup } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { IMPORT_SPECS, validateImport } from '../frontend/src/services/importer.ts';

const here = dirname(fileURLToPath(import.meta.url));
const contracts = resolve(here, '../../../LYY/李彦颜_12.03交付/contracts/schemas');
const files = { channels:'channel', posts:'post', cases:'case', metrics:'metric', topics:'topic', plans:'plan', window_metrics:'post_window_metric', snapshots:'channel_snapshot', donations:'donation_source' };
const ajv = new Ajv({ allErrors:true, strict:false }); addFormats(ajv);
const validators = Object.fromEntries(Object.entries(files).map(([key,file]) => [key, ajv.compile(JSON.parse(readFileSync(resolve(contracts, `${file}.schema.json`),'utf8')))]));
export class AppError extends Error { constructor(code, message, status=400, details=null) { super(message); Object.assign(this,{code,status,details}); } }
export const requireValue = (ok, code, message, status=400, details=null) => { if (!ok) throw new AppError(code,message,status,details); };
export function validateBusinessRecord(kind,record){requireValue(validators[kind]?.(record),'INVALID_INPUT','正式业务对象校验失败',422,validators[kind]?.errors);}
export function openStore(filename=resolve(here,'../.local/qizhi.sqlite')) {
  if(filename !== ':memory:') mkdirSync(dirname(filename), {recursive:true});
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS records (space TEXT, kind TEXT, id TEXT, body TEXT NOT NULL, PRIMARY KEY(space,kind,id));
    CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, space TEXT, kind TEXT, hash TEXT, source TEXT, created_at TEXT, count INTEGER, UNIQUE(space,kind,hash));
    CREATE TABLE IF NOT EXISTS reports (space TEXT, id TEXT, body TEXT, PRIMARY KEY(space,id));
    CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, space TEXT, post_id TEXT, body TEXT, source_ref TEXT, created_at TEXT);
    PRAGMA user_version=1;`);
  function checkSpace(space) { requireValue(['demo','real'].includes(space),'INVALID_INPUT','无效数据分区'); }
  function read(space) {
    checkSpace(space);
    const result = Object.fromEntries(Object.keys(files).map(k=>[k,[]]));
    for(const row of db.prepare('SELECT kind,body FROM records WHERE space=? ORDER BY id').all(space)) result[row.kind].push(JSON.parse(row.body));
    return result;
  }
  // Existing reviewed snapshots seed once; later imports never overwrite them.
  for(const space of ['demo','real']) for(const key of ['channels','posts','cases','metrics','topics','plans']) {
    const data = JSON.parse(readFileSync(resolve(here,`../frontend/src/mock/${space==='real'?'real/':''}${key}.json`),'utf8'));
    const spec = IMPORT_SPECS.find(s=>s.key===key);
    for(const row of data) db.prepare('INSERT OR IGNORE INTO records VALUES(?,?,?,?)').run(space,key,row[spec.idField],JSON.stringify(row));
  }
  // Apply only exact known prior seeds; preserve local changes and audit the result.
  const updates=JSON.parse(readFileSync(resolve(here,'../frontend/src/mock/real/gy-w3-channel-updates.json'),'utf8'));
  db.exec('CREATE TABLE IF NOT EXISTS seed_updates (id TEXT PRIMARY KEY, before_body TEXT, after_body TEXT, status TEXT, updated_at TEXT)');
  db.exec('BEGIN IMMEDIATE');
  try {
    for(const {before,after} of updates) {
      const id=`gy-w3:${after.channel_id}`;
      if(db.prepare('SELECT id FROM seed_updates WHERE id=?').get(id))continue;
      const record=db.prepare("SELECT body FROM records WHERE space='real' AND kind='channels' AND id=?").get(after.channel_id);
      const next=JSON.stringify(after),status=record?.body===JSON.stringify(before)?'updated':record?.body===next?'current':'conflict_preserved';
      if(status==='updated')db.prepare("UPDATE records SET body=? WHERE space='real' AND kind='channels' AND id=?").run(next,after.channel_id);
      db.prepare('INSERT INTO seed_updates VALUES(?,?,?,?,?)').run(id,record?.body??null,next,status,new Date().toISOString());
    }db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  function importCsv({ space, kind, csv, source }) {
    checkSpace(space);
    const spec = IMPORT_SPECS.find(s=>s.key===kind);
    requireValue(spec && typeof csv==='string' && csv.length<=2*1024*1024 && typeof source==='string' && source.trim().length>0 && source.length<=200,'INVALID_INPUT','对象、CSV 或来源说明无效');
    const hash=createHash('sha256').update(csv).digest('hex');
    const existing=db.prepare('SELECT * FROM batches WHERE space=? AND kind=? AND hash=?').get(space,kind,hash);
    if(existing) return {...existing, duplicate:true};
    const current=read(space);
    const refs=Object.fromEntries(['posts','channels','topics'].map(k=>[k,new Set(current[k].map(r=>r[IMPORT_SPECS.find(s=>s.key===k).idField]))]));
    const result=validateImport(csv,spec,refs);
    requireValue(result.records.length && !result.issues.some(i=>i.level==='error'),'INVALID_INPUT','CSV 校验失败',422,result.issues);
    const ids=new Set();
    const windows=new Set(current.window_metrics.map(r=>`${r.post_id}:${r.window}`));
    for(const record of result.records) {
      requireValue(validators[kind](record),'INVALID_INPUT','正式 Schema 校验失败',422,validators[kind].errors);
      requireValue(spec.intFields.every(k=>record[k]==null||Number.isSafeInteger(record[k]))&&spec.decimalFields.every(k=>record[k]==null||Number.isFinite(record[k])),'INVALID_INPUT','数值超出安全范围',422);
      requireValue(space==='demo'?record.data_status==='demo':['public','authorized'].includes(record.data_status),'DATA_ISOLATION','DEMO 与真实数据不能混入同一分区');
      const id=record[spec.idField]; requireValue(!ids.has(id),'DUPLICATE_ID','文件内编号重复',409); ids.add(id);
      const old=current[kind].find(r=>r[spec.idField]===id);
      requireValue(!old,'CONFLICT','编号已存在，未定义覆盖语义，拒绝更新',409);
      if(kind==='window_metrics') {
        const pair=`${record.post_id}:${record.window}`;
        requireValue(!windows.has(pair),'CONFLICT','同一作品和窗口已存在记录，拒绝重复计数',409);windows.add(pair);
        const post=current.posts.find(p=>p.post_id===record.post_id);
        const hours=(Date.parse(record.collected_at)-Date.parse(post?.publish_time))/3600000;
        requireValue(Number.isFinite(hours)&&Math.abs(hours-(record.window==='24h'?24:168))<=1,'INVALID_INPUT','观察时间不符合实际发布时间后的窗口（±1h）',422);
      }
      if(kind==='topics') requireValue(record.review_status==='pending' && (!record.validation_result || record.validation_result==='untested'),'REVIEW_REQUIRED','导入不能批准选题或宣称效果已验证');
      if(kind==='topics') requireValue(record.evidence_case_ids.every(id=>current.cases.some(c=>c.case_id===id)),'INVALID_INPUT','选题引用了不存在的案例',422);
      if(kind==='plans') requireValue(!['approved','published'].includes(record.status),'REVIEW_REQUIRED','导入不能替代人工审核与实际发布确认');
    }
    const batch={id:randomUUID(),space,kind,hash,source:source.trim(),created_at:new Date().toISOString(),count:result.records.length};
    db.exec('BEGIN IMMEDIATE');
    try {
      for(const row of result.records) db.prepare('INSERT INTO records VALUES(?,?,?,?)').run(space,kind,row[spec.idField],JSON.stringify(row));
      db.prepare('INSERT INTO batches VALUES(?,?,?,?,?,?,?)').run(...Object.values(batch)); db.exec('COMMIT');
    } catch(error) { db.exec('ROLLBACK'); throw error; }
    return batch;
  }
  return { read, importCsv, db, close:()=>db.close(), batches:space=>{checkSpace(space);return db.prepare('SELECT * FROM batches WHERE space=? ORDER BY created_at DESC').all(space);}, backup: path=>backup(db,path) };
}
