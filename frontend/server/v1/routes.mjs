import { randomUUID, createHash } from 'node:crypto';
import { parse as parseCsv } from 'csv-parse/sync';
import readXlsxFile from 'read-excel-file/node';
import { db, idFields, list, get, put, hasImport, addImport, addConflict, imports, audit, auditHistory, logImport, importAttempts } from './store.mjs';
import { aiConfig, runAi } from './ai.mjs';

const kinds = new Set(Object.keys(idFields));
const importKinds = new Set(['channels','posts','metrics','donations','cases','plans']);
const idPrefix = { channels:'GY_CHANNEL', posts:'POST', metrics:'METRIC', donations:'DONATION', cases:'CASE', plans:'PLAN', reports:'REPORT', ai_runs:'AIRUN' };
const required = { channels:['channel_id','platform','account_name'], posts:['post_id','channel_id','title'], metrics:['subject_type','subject_id','metric_key','value','unit','snapshot_at','aggregation_type','source_ref'], donations:['period_start','period_end','metric_key','value','unit','source_ref'], cases:['case_id','title'], plans:['plan_id','title'] };
const donationFields=new Set(['donation_id','period_start','period_end','project','fundraising_platform','metric_key','value','unit','definition','source_ref','attribution_status']);
const piiField=/(?:name|phone|mobile|id_card|姓名|手机号|电话|身份证|支付明细|订单号|银行卡|openid)/i;
const safeString = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
function businessId(kind,row) {
  const fields=kind==='metrics'?['subject_type','subject_id','metric_key','unit','period_start','period_end','snapshot_at','aggregation_type','definition']:['project','fundraising_platform','metric_key','unit','period_start','period_end','definition'];
  return `${kind==='metrics'?'METRIC':'DONATION'}_${createHash('sha256').update(JSON.stringify(fields.map(key=>row[key]??null))).digest('hex').slice(0,24)}`;
}
function fail(message, code=400, details) { const error = new Error(message); error.status=code; error.details=details; throw error; }
function cleanRow(row) { return Object.fromEntries(Object.entries(row).map(([k,v]) => [k, v === '' || v === undefined ? null : v])); }
function validate(kind, row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) fail('记录格式无效');
  for (const field of required[kind] || []) if (row[field] == null || row[field] === '') fail(`缺少 ${field}`);
  for (const value of Object.values(row)) if (typeof value === 'string' && /^[=+@]/.test(value)) fail('文本字段不能以表格公式符号开头');
  for (const field of ['source_url','content_url','profile_url']) if(row[field]) {
    let url;try{url=new URL(String(row[field]));}catch{fail(`${field} 不是有效链接`);}
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||String(row[field]).length>2048) fail(`${field} 仅接受不含凭证的 http/https 链接`);
  }
  for (const field of ['period_start','period_end','published_at','due_at','snapshot_at']) {
    if(row[field] != null && (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(String(row[field])) || Number.isNaN(Date.parse(String(row[field]))))) fail(`${field} 不是有效 ISO 日期`);
  }
  if(row.period_start&&row.period_end&&String(row.period_start)>String(row.period_end)) fail('统计期开始晚于结束');
  if (kind === 'metrics' || kind === 'donations') {
    const n = Number(row.value);
    if (!Number.isFinite(n) || n < 0) fail('指标数值必须是非负有限数');
    row.value = n;
    if (!['count','CNY','CNY_cent','views','reads','impressions','likes','comments','shares','favorites','coins','danmaku','people'].includes(String(row.unit))) fail('指标单位未列明或不支持');
  }
  if (kind === 'metrics' && !['post','channel'].includes(row.subject_type)) fail('subject_type 只能是 post/channel');
  if (kind === 'metrics' && !['cumulative','period','snapshot'].includes(row.aggregation_type)) fail('aggregation_type 须为 cumulative/period/snapshot');
  if (kind === 'donations' && /donors$/.test(row.metric_key) && row.unit !== 'people') fail('捐赠人数必须用 people 单位');
  if (kind === 'donations' && row.metric_key==='active_monthly_donors' && row.project==='全机构' && row.fundraising_platform==='全渠道' && !String(row.definition||'').includes('去重')) fail('机构总月捐人数必须注明跨渠道去重口径');
  if (kind === 'posts' && !get('channels',row.channel_id)) fail('作品引用的账号不存在');
  if (kind === 'metrics' && !get(row.subject_type === 'post' ? 'posts':'channels',row.subject_id)) fail('指标引用的对象不存在');
  if (kind === 'plans' && row.channel_id && !get('channels',row.channel_id)) fail('计划引用的账号不存在');
  if (kind === 'plans' && row.linked_ai_run_id) {
    const run=get('ai_runs',row.linked_ai_run_id);
    if(!run||run.provider==='mock'||run.review_status!=='approved') fail('仅可引用已审核通过的真实 AI 运行');
  }
  if (kind === 'donations' && Object.keys(row).some(key=>piiField.test(key)||!donationFields.has(key))) fail('月捐汇总只接受模板字段，不接收个人信息');
  if (kind === 'channels' && !safeString(row.account_name)) fail('账号名称无效');
  if (kind === 'channels' && row.auth_status && !['pending','not_authorized','operator_confirmed'].includes(row.auth_status)) fail('平台授权只能通过官方回调或核验流程确认；此处只记录人工待核状态');
  return row;
}
async function decodeImport(input) {
  if (!importKinds.has(input.kind)) fail('不支持的数据类型');
  if (!safeString(input.filename) || !/\.(csv|xlsx)$/i.test(input.filename)) fail('仅支持 CSV/XLSX 文件');
  if (typeof input.content_base64 !== 'string' || !input.content_base64 || input.content_base64.length > 7_000_000) fail('文件过大，限制 5 MB');
  const bytes = Buffer.from(input.content_base64, 'base64');
  if (bytes.length > 5_000_000) fail('文件过大，限制 5 MB');
  let rows;
  if (/\.csv$/i.test(input.filename)) rows = parseCsv(bytes.toString('utf8').replace(/^\uFEFF/,''), { columns:true, skip_empty_lines:true, bom:true, relax_quotes:false });
  else {
    const workbook = await readXlsxFile(bytes);
    const sheet = Array.isArray(workbook[0]?.data) ? workbook[0].data : workbook;
    if (sheet.length < 2) fail('XLSX 不含数据行');
    const headers = sheet[0].map(String);
    rows = sheet.slice(1).map(line=>Object.fromEntries(headers.map((h,i)=>[h,line[i] == null ? '' : String(line[i]).trim()])));
  }
  if (!rows.length || rows.length > 5000) fail('文件须包含 1–5000 条数据');
  const headers=Object.keys(rows[0]||{});
  if(input.kind==='donations'&&headers.some(header=>piiField.test(header))) fail('文件包含个人信息列，不能导入月捐汇总');
  if(input.mapping && (typeof input.mapping!=='object'||Array.isArray(input.mapping))) fail('字段映射格式无效');
  if(input.mapping) for(const [target,source] of Object.entries(input.mapping)) {
    if(!/^[a-z][a-z0-9_]*$/.test(target)||(source!==''&&!headers.includes(source))) fail(`字段映射无效：${target}`);
  }
  const effectiveMapping=Object.fromEntries(Object.entries(input.mapping||{}).filter(([,source])=>source));
  const errors = []; const valid=[];const seen=new Map();
  rows.forEach((original, index) => {
    const mapped={...original};for(const [target,source] of Object.entries(effectiveMapping)) mapped[target]=original[source];
    const row=cleanRow(input.kind==='donations'?Object.fromEntries(Object.entries(mapped).filter(([key])=>donationFields.has(key))):mapped);
    if (input.kind === 'donations') row.donation_id ||= businessId('donations',row);
    if (input.kind === 'metrics') row.metric_id ||= businessId('metrics',row);
    try { validate(input.kind,row);const id=row[idFields[input.kind]];if(seen.has(id)) fail(`编号 ${id} 与第 ${seen.get(id)} 行重复`);seen.set(id,index+2);valid.push(row); } catch(error) { errors.push({ row:index+2, error:error.message }); }
  });
  const hash=createHash('sha256').update(input.kind).update(bytes).update(JSON.stringify(Object.entries(effectiveMapping).sort())).digest('hex');
  return { kind:input.kind, filename:input.filename, hash, row_count:rows.length, valid_count:valid.length, errors, headers, rows:valid, duplicate:hasImport(hash) };
}
function report(period,period_start,period_end) {
  if(period && !/^\d{4}-\d{2}$/.test(period)) fail('报告周期须为 YYYY-MM');
  if(period_start||period_end){
    for(const value of [period_start,period_end])if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)fail('请选择有效的开始和结束日期');
    if(period_start>period_end)fail('开始日期不能晚于结束日期');
    period=`${period_start} 至 ${period_end}`;
  }
  const inPeriod=value=>{
    if(!period)return true;
    if(!value)return false;
    let day=String(value).slice(0,10);
    if(/[zZ]$|[+-]\d{2}:\d{2}$/.test(String(value))){const timestamp=Date.parse(value);if(!Number.isNaN(timestamp))day=new Date(timestamp+8*3600000).toISOString().slice(0,10);}
    return period_start?day>=period_start&&day<=period_end:day.startsWith(period);
  };
  const channels=list('channels'),posts=list('posts').filter(x=>inPeriod(x.published_at||x.publish_time)),metrics=list('metrics').filter(x=>inPeriod(x.snapshot_at)),plans=list('plans').filter(x=>inPeriod(x.due_at||x.scheduled_at)),donations=list('donations').filter(x=>inPeriod(x.period_end)),approvedAi=list('ai_runs').filter(x=>x.provider!=='mock'&&x.review_status==='approved'&&inPeriod(x.created_at));
  const active=donations.filter(x=>x.metric_key==='active_monthly_donors'&&x.unit==='people'&&x.project==='全机构'&&x.fundraising_platform==='全渠道'&&String(x.definition||'').includes('去重')).sort((a,b)=>String(b.period_end).localeCompare(String(a.period_end)))[0];
  const evidence=[...channels.map(x=>x.channel_id),...posts.map(x=>x.post_id),...metrics.map(x=>x.metric_id),...plans.map(x=>x.plan_id),...donations.map(x=>x.donation_id),...approvedAi.map(x=>x.run_id)];
  const feedback=plans.filter(x=>x.feedback).map(x=>({plan_id:x.plan_id,feedback:x.feedback}));
  return { report_id:`REPORT_${randomUUID()}`, period:period || null, created_at:new Date().toISOString(), summary:`账号 ${channels.length} 个；本期作品 ${posts.length} 条；指标记录 ${metrics.length} 条；计划 ${plans.length} 条（有反馈 ${feedback.length} 条）；月捐汇总 ${donations.length} 条；机构期末月捐人数 ${active?`${active.value} 人`:'待提供跨渠道去重汇总'}；已审核 AI 运行 ${approvedAi.length} 条。`, evidence_ids:evidence, feedback, ai_recommendations:approvedAi.flatMap(x=>(x.result?.recommendations||[]).map(text=>({run_id:x.run_id,text}))), limitations:['指标按原始口径保存，不跨平台混加','没有归因证据时不计算内容到月捐转化率','未知值不等于零','机构总人数仅接受标明跨渠道去重的全机构全渠道汇总','本期作品按发布日期、指标按快照日期、计划按截止日、月捐按统计期末筛选'], source_type:'manual' };
}
function donationSummary() {
  const grouped=new Map();
  for(const row of list('donations')) {
    const key=JSON.stringify([row.project||null,row.fundraising_platform||null,row.metric_key,row.unit,row.definition||null]);
    if(!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(row);
  }
  return [...grouped.values()].map(rows=>{
    rows.sort((a,b)=>String(b.period_end).localeCompare(String(a.period_end)));
    const [latest,previous]=rows;
    const comparable=Boolean(previous&&latest.metric_key==='active_monthly_donors'&&latest.unit==='people'&&latest.period_end!==previous.period_end);
    return { project:latest.project||null,fundraising_platform:latest.fundraising_platform||null,metric_key:latest.metric_key,unit:latest.unit,definition:latest.definition||null,latest:{period_end:latest.period_end,value:latest.value,id:latest.donation_id},previous:previous?{period_end:previous.period_end,value:previous.value,id:previous.donation_id}:null,net_change:comparable?latest.value-previous.value:null,growth_rate:comparable&&previous.value>0?(latest.value-previous.value)/previous.value:null,comparable };
  });
}
export async function handleV1(request,response,pathname,{json,readJson}) {
  if (!pathname.startsWith('/api/v1/')) return false;
  let importMeta={};
  const startedAt=new Date().toISOString();
  const send=(status,body)=>{
    if(pathname==='/api/v1/imports'&&request.method==='POST')logImport({...importMeta,started_at:startedAt,finished_at:new Date().toISOString(),status:status>=400?'failed':body.duplicate?'duplicate':'success',error:status>=400?body.error:null,validation_errors:body.details||[],imported:body.imported||0,responsible_role:'工作台操作员'});
    json(response,status,body);return true;
  };
  try {
    if (pathname==='/api/v1/platforms' && request.method==='GET') return send(200,{items:[{platform:'微信服务号/订阅号',status:'pending_authorization'},{platform:'抖音',status:'pending_authorization'},{platform:'B站',status:'pending_authorization'},{platform:'小红书',status:'manual_import_only'}]});
    if (pathname==='/api/v1/ai/config' && request.method==='GET') return send(200,aiConfig());
    if (pathname==='/api/v1/ai/runs' && request.method==='POST') return send(201,await runAi(await readJson(request)));
    if (pathname==='/api/v1/donations/summary' && request.method==='GET') return send(200,{items:donationSummary()});
    if (pathname==='/api/v1/bootstrap' && request.method==='GET') return send(200,Object.fromEntries(['channels','posts','cases','metrics','topics','plans'].map(k=>[k,list(k)])));
    if (pathname==='/api/v1/imports' && request.method==='GET') return send(200,{items:imports(),total:imports().length});
    if (pathname==='/api/v1/import-attempts' && request.method==='GET') return send(200,{items:importAttempts(),total:importAttempts().length});
    if (pathname==='/api/v1/imports/preview' && request.method==='POST') { const p=await decodeImport(await readJson(request,7_000_000)); const {rows,...safe}=p; return send(200,{...safe, sample:rows.slice(0,5)}); }
    if (pathname==='/api/v1/imports' && request.method==='POST') {
      const input=await readJson(request,7_000_000);
      importMeta={kind:String(input.kind||'').slice(0,40),filename:String(input.filename||'').slice(0,200)};
      for(const key of ['source_ref','exported_at','period_start','period_end','contract_version']) {
        if(input[key]!=null){if(typeof input[key]!=='string'||input[key].length>500)fail('导入来源元数据格式无效');importMeta[key]=input[key]||null;}
      }
      const p=await decodeImport(input);
      importMeta={...importMeta,hash:p.hash,row_count:p.row_count,valid_count:p.valid_count,channel_ids:[...new Set(p.rows.map(row=>row.channel_id).filter(Boolean))]};
      if(p.errors.length) return send(422,{error:'导入包含错误行，未写入数据',details:p.errors});
      if(p.duplicate) return send(200,{duplicate:true,imported:0,hash:p.hash});
      for(const row of p.rows){
        const existing=get(p.kind,row[idFields[p.kind]]);
        if(existing && !['channels','cases'].includes(p.kind)) {
          addConflict(p.kind,row[idFields[p.kind]],p.hash,'同 ID 已存在，需人工核对来源');
          return send(409,{error:`编号 ${row[idFields[p.kind]]} 已存在，未覆盖原记录`});
        }
      }
      db.exec('BEGIN');
      try { for(const row of p.rows) {
        const old=get(p.kind,row[idFields[p.kind]]);
        put(p.kind,{...old,...row,source_type:old?.source_type||'file_import',supplement_source_ref:old?row.source_ref||null:undefined,last_imported_at:new Date().toISOString(),verification_status:'unverified'});
      } addImport(p.hash,p.kind,p.filename,p.rows.length); db.exec('COMMIT'); }
      catch(error){db.exec('ROLLBACK');throw error;}
      return send(201,{duplicate:false,imported:p.rows.length,hash:p.hash});
    }
    const parts=pathname.slice('/api/v1/'.length).split('/'); const kind=parts[0]; const id=parts[1];
    if(kinds.has(kind)&&id&&parts[2]==='history'&&parts.length===3&&request.method==='GET') return send(200,{items:auditHistory(kind,decodeURIComponent(id))});
    if(!kinds.has(kind)||parts.length>2) return send(404,{error:'接口不存在'});
    if(kind==='channels'&&id&&request.method==='DELETE') {
      const old=get(kind,decodeURIComponent(id));if(!old||old.deleted_at)return send(404,{error:'账号不存在'});
      const deleted_at=new Date().toISOString();
      db.exec('BEGIN');try{put(kind,{...old,deleted_at});audit(kind,old.channel_id,{deleted_at:{before:null,after:deleted_at}});db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
      return send(200,{deleted:true,channel_id:old.channel_id});
    }
    if(request.method==='GET') {
      if(id){const value=get(kind,decodeURIComponent(id)); return value?send(200,value):send(404,{error:'记录不存在'});}
      const all=list(kind); return send(200,{items:all,total:all.length});
    }
    if(request.method==='POST'&&!id) {
      if(kind==='ai_runs') return send(405,{error:'请使用受校验的 AI 运行接口'});
      const row=cleanRow(await readJson(request)); row[idFields[kind]] ||= kind==='metrics'||kind==='donations'?businessId(kind,row):`${idPrefix[kind]}_${randomUUID()}`;
      if(kind==='reports') return send(201,put('reports',{...report(row.period,row.period_start,row.period_end),period_start:row.period_start||null,period_end:row.period_end||null,time_zone:'Asia/Shanghai'}));
      validate(kind,row); if(get(kind,row[idFields[kind]])) return send(409,{error:'编号已存在'});
      return send(201,put(kind,{...row,source_type:'manual',verification_status:'unverified'}));
    }
    if(request.method==='PATCH'&&id) {
      if(['reports','metrics','donations','topics'].includes(kind)) return send(405,{error:'该记录不可直接改写；请保留来源并新增更正记录'});
      const old=get(kind,decodeURIComponent(id)); if(!old)return send(404,{error:'记录不存在'});
      const patch=await readJson(request); if(!patch||typeof patch!=='object'||Array.isArray(patch))fail('更新格式无效');
      if(kind==='ai_runs' && (Object.keys(patch).some(key=>key!=='review_status')||!['approved','rejected'].includes(patch.review_status))) fail('AI 运行仅允许更新审核状态');
      if(kind==='ai_runs' && old.provider==='mock' && patch.review_status==='approved') fail('mock 分析不能审核为正式建议');
      delete patch[idFields[kind]]; delete patch.source_type; delete patch.last_imported_at; delete patch.last_success_at; delete patch.sync_status;
      const next={...old,...patch};validate(kind,next);
      const changes=Object.fromEntries(Object.keys(patch).filter(key=>JSON.stringify(old[key])!==JSON.stringify(next[key])).map(key=>[key,{before:old[key]??null,after:next[key]}]));
      db.exec('BEGIN');try{put(kind,next);if(Object.keys(changes).length)audit(kind,String(id),changes);db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
      return send(200,next);
    }
    return send(405,{error:'不支持的方法'});
  } catch(error) { return send(error.status||400,{error:error.message,details:error.details}); }
}
