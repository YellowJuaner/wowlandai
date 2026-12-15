import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { ApiError, badRequest, normalize } from './errors.mjs';
import { configured, MockProvider, OpenAICompatibleProvider } from './modelProvider.mjs';
import { promptFile } from './context.mjs';
import { parseJson } from './structuredOutputParser.mjs';
import { PROMPT_VERSION } from './promptBuilder.mjs';
import { transaction } from './generationRecordService.mjs';

const revision = z.number().int().nonnegative();
const modelInput = z.strictObject({ revision, provider:z.enum(['mock','openai-compatible']),
  base:z.string().trim().max(512).default(''), model:z.string().trim().max(150).default(''),
  key:z.string().trim().max(4096).default(''), clear:z.boolean().default(false) });
const text = z.string().trim().min(1).max(8000);
const promptInput = z.strictObject({ revision, kind:z.enum(['topic','report']), system:text, user:text });
const platformInput = z.strictObject({ revision, endpoints:z.strictObject({douyin:z.string(), wechat:z.string(), bilibili:z.string()}) });
const conflict = () => { throw new ApiError(409,'SETTINGS_CHANGED','设置已更新，请刷新页面后再试'); };
const keyFile = join(homedir(), '.qizhi', 'workbench.key');
function masterKey(file, create) {
  if (create) {
    mkdirSync(dirname(file), { recursive:true, mode:0o700 });
    try { writeFileSync(file, randomBytes(32), {flag:'wx',mode:0o600}); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  return readFileSync(file);
}
function seal(data, file) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', masterKey(file,true), iv);
  const bytes = Buffer.concat([cipher.update(JSON.stringify(data),'utf8'), cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64');
}
function unseal(data, file) {
  const bytes = Buffer.from(data,'base64');
  const cipher = createDecipheriv('aes-256-gcm', masterKey(file,false), bytes.subarray(0,12));
  cipher.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
}
function validBase(raw) {
  return raw && raw.length <= 512 && !/[\s?#\\]/.test(raw) && configured({provider:'openai-compatible',base:raw,key:'test',model:'test'});
}
function localOnly(req,res,next) {
  const host = req.headers.host;
  const trusted = ['127.0.0.1','localhost'].some(name => host === `${name}:${req.socket.localPort}`);
  const remote = req.socket.remoteAddress;
  const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (!trusted || !loopback || Object.keys(req.headers).some(k=>k==='forwarded'||k.startsWith('x-forwarded-')) ||
      req.get('X-Qizhi-Settings') !== '1' || (req.headers.origin && req.headers.origin !== `http://${host}`) ||
      (req.method !== 'GET' && (!req.is('application/json') || req.headers.origin !== `http://${host}`))) {
    throw new ApiError(403,'LOCAL_ONLY','请在本机工作台中打开系统配置');
  }
  next();
}
export function localSettings({app,db,defaults,success,secretFile=keyFile}) {
  db.exec(`CREATE TABLE IF NOT EXISTS local_settings (name TEXT PRIMARY KEY, revision INTEGER, payload TEXT);
    CREATE TABLE IF NOT EXISTS prompt_versions (kind TEXT, revision INTEGER, system TEXT, user TEXT, created_at TEXT, PRIMARY KEY(kind,revision));
    CREATE TABLE IF NOT EXISTS model_events (id INTEGER PRIMARY KEY, created_at TEXT, kind TEXT, model TEXT, outcome TEXT, error_code TEXT, elapsed_ms INTEGER, request_id TEXT)`);
  function get(name, fallback) {
    const row=db.prepare('SELECT * FROM local_settings WHERE name=?').get(name);
    return row ? {...JSON.parse(row.payload),revision:row.revision} : {...fallback,revision:0};
  }
  function put(name, rev, value) {
    if (get(name).revision !== rev) conflict();
    db.prepare('INSERT OR REPLACE INTO local_settings VALUES (?,?,?)').run(name,rev+1,JSON.stringify(value));
  }
  const modelRow = () => get('model',{provider:defaults.provider});
  const endpoints = () => get('platforms',{endpoints:{douyin:'',wechat:'',bilibili:''}});
  function remote(row) {
    if (row.encrypted) {
      try { return unseal(row.encrypted,secretFile); } catch { return {locked:true}; }
    }
    if (row.cleared) return {};
    return {base:validBase(defaults.base)?defaults.base:'',key:defaults.key,model:defaults.provider==='mock'?'':defaults.model};
  }
  function active() {
    const row=modelRow();
    if (!row.revision) return defaults;
    if (row.provider==='mock') return {...defaults,provider:'mock',model:'mock-model',key:'',base:''};
    const r=remote(row);
    return {...defaults,provider:row.provider,model:r.model||'',key:r.key,base:r.base,
      allowInstitution: Boolean(defaults.allowInstitution && defaults.base===r.base && defaults.model===r.model && defaults.key===r.key)};
  }
  function candidate(input) {
    const row=modelRow();
    if (row.revision!==input.revision) conflict();
    if (input.clear) return {provider:'mock',model:'mock-model'};
    if (input.provider==='mock') return {provider:'mock',model:'mock-model'};
    const base=input.base.replace(/\/+$/,'');
    if (!validBase(base) || /\/chat\/completions$/i.test(base)) throw badRequest('请填写 HTTPS 基础地址，本机允许 HTTP。请去掉 /chat/completions、凭据及查询参数。');
    if (!input.model) throw badRequest('请填写模型名称');
    const prev=remote(row);
    const key=input.key || (base===prev.base ? prev.key : '');
    if (!key || !/^[!-~]+$/.test(key)) throw badRequest('请输入有效的 API Key。更改基础地址后必须重新输入。');
    return {...defaults,provider:input.provider,model:input.model,base,key};
  }
  function prompt(kind, limit=1) {
    const rows=db.prepare('SELECT * FROM prompt_versions WHERE kind=? ORDER BY revision DESC LIMIT ?').all(kind,limit);
    const initial={revision:0,system:promptFile(`${kind}.system.md`).trim(),user:promptFile(`${kind}.user.md`).trim(),created_at:null};
    return [...rows,initial].map(p=>({...p,version:p.revision ? `${PROMPT_VERSION}-${kind}.${p.revision}` : PROMPT_VERSION}));
  }
  function view() {
    const row=modelRow(), r=remote(row), cfg=active();
    return {model:{revision:row.revision,provider:row.provider,model:r.model||'',base:r.base||'',hasKey:Boolean(r.key),locked:!!r.locked},
      runtime:{model:cfg.model,configured:configured(cfg),allowInstitution:!!cfg.allowInstitution,uptime:Math.floor(process.uptime()),
        database:db.prepare('SELECT 1 AS ok').get().ok===1},
      platforms:endpoints(), prompts:{topic:prompt('topic',20), report:prompt('report',20)},
      events:db.prepare('SELECT * FROM model_events ORDER BY id DESC LIMIT 30').all()};
  }
  function track(e) {
    if (!['generation','model_test'].includes(e.action)) return;
    try {
      db.prepare('INSERT INTO model_events VALUES(NULL,?,?,?,?,?,?,?)').run(new Date().toISOString(),e.kind || 'model_test',e.model || '',e.validation_outcome || e.outcome || 'unknown',e.error_code||null,e.latency_ms??e.elapsed_ms ?? null,e.request_id || null);
      db.exec('DELETE FROM model_events WHERE id <= (SELECT MAX(id)-300 FROM model_events)');
    } catch { /* A monitoring failure must never retry a completed generation. */ }
  }
  const path='/api/v1/system/settings';
  app.use(path,localOnly);
  app.get(path,(req,res)=>success(res,req,view()));
  app.post(`${path}/model`,(req,res)=>{
    const input=modelInput.parse(req.body);
    transaction(db,()=>{
      const cfg=candidate(input);
      const old=modelRow();
      const value=cfg.provider==='mock' ? {provider:'mock',encrypted:old.encrypted,cleared:old.cleared} :
        {provider:cfg.provider,encrypted:seal({base:cfg.base,key:cfg.key,model:cfg.model},secretFile)};
      put('model',input.revision,input.clear ? {provider:'mock',cleared:true} : value);
    });
    success(res,req,view());
  });
  app.post(`${path}/test`,async(req,res)=>{
    const input = modelInput.parse(req.body);
    const cfg=candidate(input);
    const mock=cfg.provider==='mock';
    const provider=mock ? new MockProvider({}, {cases:[],metrics:[]}) : new OpenAICompatibleProvider(cfg);
    const started=performance.now();
    try {
      const result=await provider.generateStructured({schemaName:'topic',systemPrompt:'Return only a JSON object.',userPrompt:'Return {"ok":true}',requestId:req.requestId});
      let parsed;
      try { parsed=parseJson(result.rawText); } catch { throw badRequest('模型已响应，但返回的 JSON 无效'); }
      if (mock ? !parsed.topic_id : parsed.ok!==true) throw badRequest('模型响应与测试请求不匹配');
      track({action:'model_test',kind:'model_test',model:result.model,validation_outcome:'passed',latency_ms:result.latencyMs,request_id:req.requestId});
      success(res,req,{mock,model:result.model,latency:result.latencyMs});
    } catch (error) {
      const normalized = normalize(error);
      track({action:'model_test',kind:'model_test',model:cfg.model || 'unknown',validation_outcome:'failed',error_code:normalized.code,elapsed_ms:Math.round(performance.now()-started),request_id:req.requestId});
      throw error;
    }
  });
  app.post(`${path}/prompt`,(req,res)=>{
    const p=promptInput.parse(req.body);
    transaction(db,()=>{
      if (p.revision!==prompt(p.kind)[0].revision) conflict();
      db.prepare('INSERT INTO prompt_versions VALUES(?,?,?,?,?)').run(p.kind,p.revision+1,p.system,p.user,new Date().toISOString());
    });
    success(res,req,view());
  });
  app.post(`${path}/platforms`,(req,res)=>{
    const p=platformInput.parse(req.body);
    for (const url of Object.values(p.endpoints)) if (url && (!validBase(url)||!url.startsWith('https://'))) throw badRequest('平台地址仅支持不含凭据和参数的 HTTPS 地址');
    transaction(db,()=>put('platforms',p.revision,{endpoints:p.endpoints}));
    success(res,req,view());
  });
  return {active,track,prompt:kind=>prompt(kind)[0]};
}
