import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore, requireValue, AppError } from './store.mjs';
import { createReport } from './reports.mjs';
import { runTopic } from './topics.mjs';
import {generateTopics,listTopicRuns,reviewCandidate} from './topic-workflow.mjs';
import { isDirectLlmConfigured } from './report-workflow.mjs';
import { createLlmSettingsStore, testLlmConnection } from './settings.mjs';

export function apiServer(store,config={}) {
  const inFlight=new Map();
  const settings=createLlmSettingsStore(config,config.settingsPath??null);
  return createServer(async(req,res)=>{
    const requestId=randomUUID();
    res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
    const send=(status,data)=>{res.writeHead(status);res.end(JSON.stringify(data));};
    try {
      const allowed=config.origins??['http://127.0.0.1:5174','http://localhost:5174'];
      requireValue(!req.headers.origin||allowed.includes(req.headers.origin),'PERMISSION_DENIED','来源不允许',403);
      requireValue(['127.0.0.1','localhost'].some(host=>req.headers.host?.split(':')[0]===host),'PERMISSION_DENIED','仅允许本机访问',403);
      const url=new URL(req.url,'http://localhost');
      if(req.method==='GET'&&['/api/health','/api/ready'].includes(url.pathname)) {
        const eff=settings.getEffectiveConfig();
        return send(200,{status:'ok',storage:'sqlite',interface_version:'0.1-draft',report_configured:!!(config.token&&config.reportId),topic_configured:!!(config.token&&config.topicId),direct_topic_configured:isDirectLlmConfigured(eff),direct_report_configured:isDirectLlmConfigured(eff),direct_report_model:isDirectLlmConfigured(eff)?eff.llmModel.trim():null});
      }
      if(req.method==='GET'&&url.pathname==='/api/settings/llm') return send(200,settings.getPublicView());
      const space=url.searchParams.get('space')??'demo';
      if(req.method==='GET'&&url.pathname==='/api/topics/candidates')return send(200,listTopicRuns(store,space));
      if(req.method==='GET'&&url.pathname==='/api/data') return send(200,store.read(space));
      if(req.method==='GET'&&url.pathname==='/api/batches') return send(200,store.batches(space));
      if(req.method==='GET'&&url.pathname==='/api/notes') {store.read(space);return send(200,store.db.prepare('SELECT * FROM notes WHERE space=? ORDER BY created_at DESC').all(space));}
      if(req.method==='GET'&&url.pathname==='/api/reports') { store.read(space);return send(200,store.db.prepare('SELECT body FROM reports WHERE space=? ORDER BY rowid DESC').all(space).map(r=>JSON.parse(r.body))); }
      if(req.method==='POST') {
        requireValue(req.headers['content-type']?.startsWith('application/json'),'INVALID_INPUT','需要 JSON 请求');
        let raw='';for await(const chunk of req) {raw+=chunk;requireValue(Buffer.byteLength(raw)<3*1024*1024,'INVALID_INPUT','请求过大',413);}
        let body;try{body=JSON.parse(raw);}catch{throw new AppError('INVALID_INPUT','JSON 格式无效');}
        if(url.pathname==='/api/settings/llm') return send(200,settings.save(body));
        if(url.pathname==='/api/settings/llm/reset') return send(200,settings.reset());
        if(url.pathname==='/api/settings/llm/test') return send(200,await testLlmConnection(settings.getEffectiveConfig(),config.fetcher??fetch));
        if(url.pathname==='/api/import') return send(200,store.importCsv(body));
        if(url.pathname==='/api/topics/review')return send(200,reviewCandidate(store,body));
        if(url.pathname==='/api/topics/generate'){
          const key=`topic:${body.space}:${body.request_id}`,fingerprint=JSON.stringify(body),active=inFlight.get(key);
          requireValue(!active||active.fingerprint===fingerprint,'CONFLICT','正在执行的请求编号对应不同输入',409);
          if(active)return send(200,await active.promise);
          const promise=generateTopics(store,body,settings.getEffectiveConfig());inFlight.set(key,{fingerprint,promise});
          try{return send(200,await promise);}finally{inFlight.delete(key);}
        }
        if(url.pathname==='/api/notes') {
          const data=store.read(body.space);
          requireValue(data.posts.some(p=>p.post_id===body.post_id)&&typeof body.text==='string'&&body.text.trim().length>0&&body.text.length<=2000&&typeof body.source_ref==='string'&&body.source_ref.trim().length>0&&body.source_ref.length<=200,'INVALID_INPUT','请选择已保存作品，填写记录及脱敏来源编号');
          const note={id:randomUUID(),space:body.space,post_id:body.post_id,body:body.text.trim(),source_ref:body.source_ref.trim(),created_at:new Date().toISOString()};
          store.db.prepare('INSERT INTO notes VALUES(?,?,?,?,?,?)').run(...Object.values(note));return send(200,note);
        }
        if(url.pathname==='/api/reports') {
          const key=`${body.space}:${body.request_id}`,fingerprint=JSON.stringify(body);
          const active=inFlight.get(key);
          requireValue(!active||active.fingerprint===fingerprint,'CONFLICT','正在执行的请求编号对应不同输入',409);
          if(active)return send(200,await active.promise);
          const promise=createReport(store,body,settings.getEffectiveConfig());inFlight.set(key,{fingerprint,promise});
          try{return send(200,await promise);}finally{inFlight.delete(key);}
        }
        if(url.pathname==='/api/topics/run') {
          if(!body?.payload) throw new AppError('UPSTREAM_UNAVAILABLE','选题工作流调用包与正式协议待李彦颜交付；未调用模型，未生成候选',503,{retryable:false});
          return send(200,await runTopic(store,body,config));
        }
      }
      throw new AppError('NOT_FOUND','接口不存在',404);
    } catch(error) { const safe=error instanceof AppError;send(safe?error.status:500,{error:{code:safe?error.code:'INTERNAL_ERROR',message:safe?error.message:'服务处理失败，未完成操作',details:safe?error.details:null},request_id:requestId}); }
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.QIZHI_PORT??5180);
  requireValue(Number.isInteger(port)&&port>0&&port<65536,'INVALID_INPUT','端口无效');
  const store=openStore(process.env.QIZHI_DB||resolve(dirname(fileURLToPath(import.meta.url)),'../.local/qizhi.sqlite'));
  const llmTimeout=Number.parseInt(process.env.LLM_TIMEOUT_MS??'',10);
  const server=apiServer(store,{token:process.env.COZE_TOKEN,reportId:process.env.COZE_REPORT_WORKFLOW_ID,topicId:process.env.COZE_TOPIC_WORKFLOW_ID,llmBaseUrl:process.env.LLM_BASE_URL,llmApiKey:process.env.LLM_API_KEY,llmModel:process.env.LLM_MODEL,llmJsonMode:process.env.LLM_JSON_MODE!=='false',timeoutMs:Number.isInteger(llmTimeout)&&llmTimeout>0?llmTimeout:undefined,settingsPath:resolve(dirname(fileURLToPath(import.meta.url)),'../.local/llm-settings.json')});
  server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({event:'listening',port,host:'127.0.0.1'})));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{store.close();process.exit(0);}));
}
