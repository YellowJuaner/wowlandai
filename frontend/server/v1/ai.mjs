import { randomUUID } from 'node:crypto';
import { list, put } from './store.mjs';

const types = new Set(['operations','case_research','donation_growth','weekly_report']);
const envNames = { operations:'QIZHI_COZE_WORKFLOW_OPERATIONS', case_research:'QIZHI_COZE_WORKFLOW_CASES', donation_growth:'QIZHI_COZE_WORKFLOW_DONATIONS', weekly_report:'QIZHI_COZE_WORKFLOW_REPORT' };
export function aiConfig() { return { provider:'coze', approved:process.env.QIZHI_COZE_APPROVED==='1', configured:Boolean(process.env.QIZHI_COZE_TOKEN), workflows:Object.fromEntries(Object.entries(envNames).map(([key,name])=>[key,Boolean(process.env[name])])) }; }
export function buildEvidence(type) {
  const channels=list('channels'),posts=list('posts'),metrics=list('metrics'),cases=list('cases'),donations=list('donations'),plans=list('plans');
  const metricFacts=metrics.sort((a,b)=>String(a.snapshot_at||'').localeCompare(String(b.snapshot_at||''))).slice(-60).map(x=>({id:x.metric_id,subject_type:x.subject_type,subject_id:x.subject_id,metric_key:x.metric_key,value:x.value,unit:x.unit,snapshot_at:x.snapshot_at,aggregation_type:x.aggregation_type,source_type:x.source_type,verification_status:x.verification_status}));
  const donationFacts=donations.sort((a,b)=>String(a.period_end||'').localeCompare(String(b.period_end||''))).slice(-60).map(x=>({id:x.donation_id,period_start:x.period_start,period_end:x.period_end,project:x.project||null,fundraising_platform:x.fundraising_platform||null,metric_key:x.metric_key,value:x.value,unit:x.unit,attribution_status:x.attribution_status||null,source_type:x.source_type,verification_status:x.verification_status}));
  const approvedCases=type==='case_research'?cases.filter(x=>x.review_status==='approved'&&x.verification_status==='verified').slice(0,30).map(x=>({id:x.case_id,organization:x.organization,platform:x.platform,topic:x.topic,review_status:x.review_status,verification_status:x.verification_status})):[];
  return { type, counts:{channels:channels.length,posts:posts.length,metrics:metrics.length,cases:cases.length,donations:donations.length,plans:plans.length}, metric_facts:metricFacts,donation_facts:donationFacts,case_facts:approvedCases,evidence_ids:[...metricFacts.map(x=>x.id),...donationFacts.map(x=>x.id),...approvedCases.map(x=>x.id)], limitations:['公开账号快照不是接口授权','无同口径历史不得计算趋势','无渠道归因证据不得推断月捐转化','未核验数据只能作待验证线索'] };
}
function localResult(input) { return { summary:`本地合同演示：${input.type}。账号 ${input.counts.channels}、作品 ${input.counts.posts}、指标 ${input.counts.metrics}、月捐汇总 ${input.counts.donations}。`,evidence_ids:input.evidence_ids,findings:[],limitations:input.limitations,recommendations:[],proposed_tasks:[],evaluation_metrics:[] }; }
function badResult(message){const error=new Error(message);error.status=502;throw error;}
function validateResult(result,input) {
  if(!result||typeof result!=='object'||typeof result.summary!=='string'||result.summary.length>4000||!Array.isArray(result.evidence_ids)||!Array.isArray(result.findings)||!Array.isArray(result.limitations)||!Array.isArray(result.recommendations)||!Array.isArray(result.proposed_tasks)||!Array.isArray(result.evaluation_metrics)) badResult('AI 返回内容不符合结构化结果契约');
  for(const key of ['evidence_ids','findings','limitations','recommendations','proposed_tasks','evaluation_metrics']) if(result[key].length>100) badResult('AI 返回数组超出长度限制');
  const allowed=new Set(input.evidence_ids);
  if(result.evidence_ids.some(id=>!allowed.has(id))) badResult('AI 引用了未提供的证据 ID');
  for(const key of ['findings','recommendations','proposed_tasks']) for(const item of result[key]) {
    if(!item||typeof item!=='object'||!Array.isArray(item.evidence_ids)||item.evidence_ids.some(id=>!allowed.has(id))) badResult(`AI ${key} 缺少有效证据引用`);
  }
  return result;
}
export async function runAi(body) {
  if(!types.has(body?.type)) { const error=new Error('不支持的 AI 任务类型');error.status=400;throw error; }
  if(body.mode!==undefined&&!['mock','live'].includes(body.mode)){const error=new Error('AI 运行模式无效');error.status=400;throw error;}
  const input=buildEvidence(body.type);let result,provider,workflow_id=null;
  if(body.mode==='mock') {provider='mock';result=localResult(input);}
  else {
    const config=aiConfig();workflow_id=process.env[envNames[body.type]];
    if(!config.approved||!config.configured||!workflow_id){const error=new Error('扣子工作流尚未获准或配置，未发送业务数据');error.status=503;error.code='AI_NOT_CONFIGURED';throw error;}
    let response;
    try { response=await fetch('https://api.coze.cn/v1/workflow/run',{method:'POST',signal:AbortSignal.timeout(20_000),headers:{authorization:`Bearer ${process.env.QIZHI_COZE_TOKEN}`,'content-type':'application/json'},body:JSON.stringify({workflow_id,parameters:{context_json:JSON.stringify(input)}})}); }
    catch {const error=new Error('扣子工作流连接失败或超时');error.status=502;throw error;}
    if(!response.ok) {const error=new Error(`扣子工作流返回 HTTP ${response.status}`);error.status=502;throw error;}
    const payload=await response.json();if(payload.code!==0){const error=new Error(`扣子工作流调用失败，代码 ${payload.code}`);error.status=502;throw error;}
    let parsed;try{parsed=typeof payload.data==='string'?JSON.parse(payload.data):payload.data;if(typeof parsed==='string')parsed=JSON.parse(parsed);if(parsed?.output)parsed=typeof parsed.output==='string'?JSON.parse(parsed.output):parsed.output;}catch{const error=new Error('扣子工作流返回非 JSON 数据');error.status=502;throw error;}
    result=validateResult(parsed,input);provider='coze';
  }
  const run={run_id:`AIRUN_${randomUUID()}`,type:body.type,provider,workflow_id,input_filter:null,evidence_ids:input.evidence_ids,status:'completed',result,review_status:'pending',created_at:new Date().toISOString(),source_type:provider==='mock'?'mock':'official_api'};
  return put('ai_runs',run);
}
