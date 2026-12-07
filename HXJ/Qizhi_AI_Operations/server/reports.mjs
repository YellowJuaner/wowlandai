import { randomUUID } from 'node:crypto';
import { requireValue, AppError } from './store.mjs';
import { reportRequest, unwrapReport } from './workflow-protocol.mjs';

export function statistics(data, {start,end,channel_ids=[]}) {
  requireValue(typeof start==='string' && typeof end==='string' && /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start<=end && Number.isFinite(Date.parse(end)), 'INVALID_INPUT','请选择有效起止日期');
  requireValue([start,end].every(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v),'INVALID_INPUT','日期不存在');
  requireValue(Array.isArray(channel_ids) && channel_ids.every(id=>data.channels.some(c=>c.channel_id===id)), 'INVALID_INPUT','账号编号无效');
  const inPeriod=v=>typeof v==='string' && v.slice(0,10)>=start && v.slice(0,10)<=end;
  const channels=data.channels.filter(c=>!channel_ids.length||channel_ids.includes(c.channel_id));
  const facts=[];
  const add=(channel_id,metric_key,window,value,unit,rows)=>facts.push({fact_id:`F${facts.length+1}`,channel_id,metric_key,window,value,unit,sample_count:rows.length,source_refs:rows});
  for(const c of channels) {
    const posts=data.posts.filter(p=>p.channel_id===c.channel_id&&inPeriod(p.publish_time));
    add(c.channel_id,'post_count','period',posts.length,'posts',posts.map(p=>`posts:${p.post_id}`));
    for(const window of ['24h','7d']) for(const key of ['views','likes','comments','shares','saves']) {
      const observations=data.window_metrics.filter(m=>posts.some(p=>p.post_id===m.post_id)&&m.window===window&&typeof m[key]==='number');
      add(c.channel_id,key,window,observations.length?observations.reduce((s,m)=>s+m[key],0):null,'count',observations.map(m=>`window_metrics:${m.window_metric_id}`));
    }
  }
  return {period_start:start,period_end:end,channel_ids:channels.map(c=>c.channel_id),facts,data_quality:['作品按发布时间筛选；窗口指标分别统计，未知保持 null。','无可靠月捐归因，不计算转化率；不使用累计指标替代窗口值。','零条已导入作品不代表账号实际没有发布。']};
}
export function validateReport(output,input) {
  requireValue(output && typeof output.summary==='string' && output.summary.length<=5000 && Array.isArray(output.findings) && Array.isArray(output.actions) && Array.isArray(output.limitations), 'INVALID_OUTPUT','报告结构无效',422);
  const ids=new Set(input.facts.map(f=>f.fact_id));
  requireValue(typeof output.report_id==='string'&&output.report_id.length>0,'INVALID_OUTPUT','H01 report_id 缺失',422);
  const itemIds=new Set();
  for(const [items,key] of [[output.findings,'finding_id'],[output.actions,'action_id']]) for(const item of items) {
    requireValue(item&&typeof item[key]==='string'&&item[key].trim().length>0&&!itemIds.has(item[key]),'INVALID_OUTPUT','H01 发现或行动编号缺失/重复',422);itemIds.add(item[key]);
  }
  requireValue(Object.keys(output).every(k=>['summary','findings','actions','limitations','report_id'].includes(k))&&output.findings.length<=200&&output.actions.length<=30,'INVALID_OUTPUT','报告包含越界字段或条目过多',422);
  // Numeric values are rendered by the UI from facts; model prose must contain no digits.
  const numericText=/\d|[零〇一二三四五六七八九十百千万亿两]/;
  for(const item of [...output.findings,...output.actions]) requireValue(item && typeof item.statement==='string' && !numericText.test(item.statement) && Array.isArray(item.fact_ids) && item.fact_ids.length && item.fact_ids.every(id=>ids.has(id)), 'INVALID_OUTPUT','报告存在无效证据或未经核对的文字数字',422);
  requireValue(!numericText.test(output.summary) && output.limitations.every(x=>typeof x==='string'&&!numericText.test(x)),'INVALID_OUTPUT','模型摘要不得生成数字',422);
  requireValue(!/导致|证明了|显著提升|月捐增长|转化率提升/.test(JSON.stringify(output)),'INVALID_OUTPUT','报告包含未经验证的因果或增长断言',422);
  return output;
}
export async function coze(kind,payload,config,fetcher=fetch) {
  const workflow=kind==='REPORT'?config.reportId:config.topicId;
  requireValue(config.token&&workflow,'UPSTREAM_UNAVAILABLE','扣子工作流或权限尚未配置',503);
  let response;
  try { response=await fetcher('https://api.coze.cn/v1/workflow/run',{method:'POST',headers:{Authorization:`Bearer ${config.token}`,'Content-Type':'application/json'},body:JSON.stringify({workflow_id:workflow,parameters:{request_json:JSON.stringify(payload)}}),signal:AbortSignal.timeout(30000)}); }
  catch(error) { const timeout=['TimeoutError','AbortError'].includes(error?.name);throw new AppError(timeout?'UPSTREAM_TIMEOUT':'UPSTREAM_UNAVAILABLE',timeout?'工作流超时，未保存结果':'工作流请求失败，未保存结果',503,{retryable:timeout}); }
  requireValue(response.ok,'UPSTREAM_UNAVAILABLE','工作流服务返回失败',503);
  const body=await response.json(); requireValue(body.code===0,'UPSTREAM_UNAVAILABLE','工作流执行失败',503);
  try { const parsed=JSON.parse(body.data); return typeof parsed.output==='string'?JSON.parse(parsed.output):parsed.output??parsed; }
  catch { throw new AppError('INVALID_OUTPUT','工作流未返回合法 JSON',422); }
}
export async function createReport(store,request,config={}) {
  const {space,mode='offline',request_id}=request;
  requireValue(['offline','coze'].includes(mode)&&typeof request_id==='string'&&request_id.length>0&&request_id.length<150,'INVALID_INPUT','模式或请求编号无效');
  const fingerprint=JSON.stringify({...request,request_id:undefined});
  const previous=store.db.prepare('SELECT body FROM reports WHERE space=? AND id=?').get(space,request_id);
  if(previous) { const old=JSON.parse(previous.body);requireValue(old.fingerprint===fingerprint,'CONFLICT','同一请求编号不能用于不同输入',409);return old; }
  const data=store.read(space);
  const input=statistics(data,request);
  const used=input.facts.flatMap(f=>f.source_refs).map(ref=>{const [kind,key]=ref.split(':');return data[kind]?.find(r=>r.post_id===key||r.window_metric_id===key);}).filter(Boolean);
  const states=new Set((used.length?used:data.channels.filter(c=>input.channel_ids.includes(c.channel_id))).map(r=>r.data_status));
  requireValue(states.size<=1,'DATA_ISOLATION','报告来源含不同数据状态，请按单一状态整理后生成');
  const dataStatus=states.values().next().value??(space==='demo'?'demo':'public');
  const id=randomUUID();
  const envelope=reportRequest({...input,period_start:`${request.start}T00:00:00+08:00`,period_end:`${request.end}T23:59:59+08:00`},request_id,dataStatus,id);
  requireValue(mode!=='coze'||space==='demo','PERMISSION_DENIED','真实数据模型传输许可尚未接入，当前仅允许 DEMO 在线调用',403);
  const output=mode==='offline'?{report_id:id,summary:'离线模板摘要，未调用大模型。',findings:input.facts.filter(f=>f.value!==null).map((f,i)=>({finding_id:`OBS${i+1}`,statement:'已导入记录可用于描述当前覆盖情况。',fact_ids:[f.fact_id]})),actions:input.facts.length?[{action_id:'ACTION1',statement:'补齐同口径观察数据后再评估传播表现。',fact_ids:input.facts.slice(0,1).map(f=>f.fact_id),kind:'hypothesis',validation_metric_refs:[]}]:[],limitations:['离线模板不代表模型调用或运营成效。','没有可靠月捐归因数据。']}:unwrapReport(await coze('REPORT',envelope,config,config.fetcher??fetch),envelope);
  validateReport(output,input);
  const report={id,request_id,fingerprint,space,mode,created_at:new Date().toISOString(),input,output,human_confirmed:false,workflow_request:envelope,workflow_response:{interface_version:envelope.interface_version,contract_version:envelope.contract_version,request_id,workflow_kind:'REPORT',data_status:envelope.data_status,status:'ok',error:null,payload:output}};
  store.db.prepare('INSERT INTO reports VALUES(?,?,?)').run(space,request_id,JSON.stringify(report)); return report;
}
