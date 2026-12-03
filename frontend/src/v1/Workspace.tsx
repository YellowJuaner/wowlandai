import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

type Row = Record<string, any>;
type Collection = { items: Row[]; total: number };
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body as T;
}
function useList(kind: string) {
  const [items, setItems] = useState<Row[]>([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const refresh = () => { setLoading(true); api<Collection>(kind).then(x => { setItems(x.items); setError(''); }).catch(e => setError(e.message)).finally(() => setLoading(false)); };
  useEffect(refresh, [kind]);
  return { items, error, loading, refresh };
}
function Heading({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return <div className="page-head"><div><div className="eyebrow">齐志公益 · 运营工作台</div><h1>{title}</h1><p>{description}</p></div><div className="head-action">{children}</div></div>;
}
function State({ error, loading, empty, count }: { error: string; loading: boolean; empty: string; count: number }) {
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (loading) return <p className="loading">正在读取业务库…</p>;
  if (!count) return <div className="empty">{empty}</div>;
  return null;
}
const show = (value: unknown) => value === null || value === undefined || value === '' ? '—' : String(value);

export function OverviewV1() {
  const channels=useList('channels'), posts=useList('posts'), metrics=useList('metrics'), plans=useList('plans'), donations=useList('donations');
  const covered=new Set(posts.items.map(x=>x.channel_id).filter(Boolean));
  const imported=new Set([...channels.items.filter(x=>x.source_type==='file_import'||x.last_imported_at||x.auth_status==='authorized').map(x=>x.channel_id),...covered]).size;
  const activeDonors=donations.items.filter(x=>x.metric_key==='active_monthly_donors'&&x.unit==='people'&&x.project==='全机构'&&x.fundraising_platform==='全渠道'&&String(x.definition||'').includes('去重')).sort((a,b)=>String(b.period_end).localeCompare(String(a.period_end)))[0];
  return <><Heading title="运营总览" description="业务库中的运营记录；公开快照与已导入数据分别标记。" />
    <div className="stats">{[['账号',channels.items.length,'/accounts'],['有作品或导入的账号',imported,'/imports'],['作品覆盖率',channels.items.length?`${Math.round(covered.size/channels.items.length*100)}%`:'—','/analytics'],['指标记录',metrics.items.length,'/analytics'],['机构月捐人数',activeDonors?.value??'待汇总','/donations']].map(([label,value,path])=><Link className="stat" to={String(path)} key={String(label)}><span>{label}</span><strong>{value}</strong><small>查看详情 →</small></Link>)}</div>
    <div className="grid-two"><section className="panel"><div className="panel-head"><h2>近期计划</h2><Link className="text-link" to="/calendar">管理计划</Link></div>{plans.items.length ? plans.items.slice(0,5).map(x=><div className="row" key={x.plan_id}><div className="row-main"><b>{show(x.title||x.plan_title)}</b><small>{show(x.due_at||x.scheduled_at)} · {show(x.status)}</small></div></div>) : <p className="empty">暂无计划，去运营日历创建。</p>}</section>
    <section className="panel"><div className="panel-head"><h2>月捐数据</h2><Link className="text-link" to="/donations">导入或录入</Link></div><p className="muted">{donations.items.length ? `已有 ${donations.items.length} 条脱敏汇总记录；请按相同口径查看，不自动计算内容转化率。` : '尚无脱敏月捐汇总；历史口述人数未作为当前数据。'}</p></section></div>
    <p className="muted">{channels.error||posts.error||metrics.error||plans.error||donations.error}</p>
  </>;
}

export function AccountsV1() {
  const data=useList('channels'); const [editing,setEditing]=useState<Row|null>(null); const [message,setMessage]=useState('');
  async function save(event: React.FormEvent){event.preventDefault();if(!editing)return;try{await api(`channels/${encodeURIComponent(editing.channel_id)}`,{method:'PATCH',body:JSON.stringify(editing)});setEditing(null);setMessage('账号已保存到业务库。');data.refresh();}catch(e){setMessage((e as Error).message);}}
  return <><Heading title="账号管理" description="公开台账已迁入业务库；授权、活跃和同步状态分别记录。"><Link className="primary" to="/imports">导入账号数据</Link></Heading>
    {message&&<p role="status" className="notice">{message}</p>}<State {...data} count={data.items.length} empty="暂无账号。" />
    <section className="panel"><div className="table-wrap"><table><thead><tr><th>账号</th><th>平台</th><th>来源</th><th>活跃</th><th>授权</th><th>负责人</th><th>操作</th></tr></thead><tbody>{data.items.map(x=><tr key={x.channel_id}><td><b>{show(x.account_name)}</b><small>{x.channel_id}</small></td><td>{show(x.platform)}</td><td>{show(x.source_type)}</td><td>{show(x.activity_status)}</td><td>{show(x.auth_status)}</td><td>{show(x.owner)}</td><td><button className="link-button" onClick={()=>setEditing({...x})}>编辑</button></td></tr>)}</tbody></table></div></section>
    {editing&&<div className="v1-modal" role="dialog" aria-modal="true" aria-label="编辑账号"><form className="v1-card" onSubmit={save}><h2>编辑账号 · {editing.channel_id}</h2>{[['account_name','账号名称'],['profile_url','主页链接'],['owner','负责人代号'],['activity_status','活跃状态'],['certification_status','认证状态'],['connection_method','接入方式'],['auth_status','授权状态']].map(([key,label])=><label key={key}>{label}<input value={editing[key]??''} onChange={e=>setEditing({...editing,[key]:e.target.value||null})}/></label>)}<div className="dialog-actions"><button className="secondary" type="button" onClick={()=>setEditing(null)}>取消</button><button className="primary">保存</button></div></form></div>}
  </>;
}

export function ImportsV1() {
  const [provenance,setProvenance]=useState<Record<string,string>>({source_ref:'',exported_at:'',period_start:'',period_end:'',contract_version:''});
  const jobs=useList('imports'),platforms=useList('platforms'); const [kind,setKind]=useState('posts'),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState<Row|null>(null),[mapping,setMapping]=useState<Record<string,string>>({}),[mappingDirty,setMappingDirty]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const fields:Record<string,string[]>={posts:['post_id','channel_id','title','content_url','published_at','source_ref'],metrics:['subject_type','subject_id','metric_key','value','unit','snapshot_at','aggregation_type','source_ref'],channels:['channel_id','platform','account_name','profile_url','owner','auth_status'],donations:['period_start','period_end','project','fundraising_platform','metric_key','value','unit','source_ref'],cases:['case_id','title','organization','source_url'],plans:['plan_id','title','channel_id','owner','due_at','status']};
  async function payload(){if(!file)throw new Error('请选择 CSV 或 XLSX 文件');const base64=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(new Error('读取文件失败'));r.readAsDataURL(file);});return {kind,filename:file.name,content_base64:base64,mapping,...provenance};}
  async function run(commit:boolean){setBusy(true);setError('');setMessage('');try{const result=await api<Row>(commit?'imports':'imports/preview',{method:'POST',body:JSON.stringify(await payload())});if(commit){setMessage(result.duplicate?'同一文件已经导入，未重复写入。':`已导入 ${result.imported} 条记录。`);setPreview(null);jobs.refresh();}else{setPreview(result);setMappingDirty(false);}}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  function downloadErrors(){
    const content=JSON.stringify({filename:file?.name,kind,errors:preview?.errors||[]},null,2);
    const url=URL.createObjectURL(new Blob([content],{type:'application/json;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='import-errors.json';link.click();URL.revokeObjectURL(url);
  }
  return <><Heading title="数据接入中心" description="上传机构获准导出的 CSV/XLSX；先预览校验，再提交到独立业务库。" />
    <section className="panel"><div className="panel-head"><h2>导入来源说明</h2></div><div className="v1-form v1-inline">{[['source_ref','来源说明','text'],['exported_at','后台导出时间（含时区）','text'],['period_start','统计开始日期','date'],['period_end','统计结束日期','date'],['contract_version','上游契约版本','text']].map(([key,label,type])=><label key={key}>{label}<input type={type} value={provenance[key]} onChange={e=>setProvenance({...provenance,[key]:e.target.value})}/></label>)}</div><p className="muted">未收到李彦颜冻结版前，请勿标为正式 V0.3 校验通过。来源说明仅描述获准文件，不填写个人信息或密钥。</p></section>
    {preview?.errors?.length>0&&<button className="secondary" onClick={downloadErrors}>下载错误行报告</button>}
    <div className="notice">下载空白模板：{[['channels','账号'],['posts','作品'],['metrics','指标'],['donations','月捐'],['cases','案例'],['plans','计划']].map(([name,label])=><a className="text-link" style={{marginRight:14}} href={`/templates/${name}.csv`} download key={name}>{label} CSV</a>)}</div>
    <section className="panel"><div className="panel-head"><h2>平台接口状态</h2><span className="small-tag">尚未完成机构授权</span></div><div className="v1-platforms">{platforms.items.map(x=><div key={x.platform}><b>{x.platform}</b><small>{x.status==='manual_import_only'?'当前使用合规文件导入':'待应用和账号授权'}</small></div>)}</div></section>
    <section className="panel"><div className="panel-head"><h2>导入文件</h2></div><div className="v1-form"><label>数据类型<select value={kind} onChange={e=>{setKind(e.target.value);setPreview(null);setMapping({});}}>{[['posts','作品'],['metrics','运营指标'],['channels','账号补充'],['donations','脱敏月捐汇总'],['cases','公益案例'],['plans','运营计划']].map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></label><label>选择文件<input type="file" accept=".csv,.xlsx" onChange={e=>{setFile(e.target.files?.[0]||null);setPreview(null);setMapping({});}} /></label><div className="dialog-actions"><button className="secondary" disabled={busy||!file} onClick={()=>run(false)}>预览校验</button><button className="primary" disabled={busy||!preview||mappingDirty||preview.errors?.length>0||preview.duplicate} onClick={()=>run(true)}>确认导入</button></div></div>
    {preview?.headers&&<div className="v1-form v1-inline">{fields[kind].map(target=><label key={target}>{target}<select value={mapping[target]||''} onChange={e=>{setMapping({...mapping,[target]:e.target.value});setMappingDirty(true);}}><option value="">同名列或留空</option>{preview.headers.map((source:string)=><option value={source} key={source}>{source}</option>)}</select></label>)}{mappingDirty&&<p className="muted">字段映射已更改，请重新预览后提交。</p>}</div>}
    {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}{preview&&<div className="notice">共 {preview.row_count} 行，可导入 {preview.valid_count} 行；错误 {preview.errors.length} 行；{preview.duplicate?'该文件已导入。':'尚未写入。'}{preview.errors?.map((x:Row)=><div key={x.row}>第 {x.row} 行：{x.error}</div>)}</div>}</section>
    <section className="panel"><div className="panel-head"><h2>导入记录</h2></div><State {...jobs} count={jobs.items.length} empty="尚无导入记录。" /><div className="table-wrap"><table><thead><tr><th>文件</th><th>类型</th><th>行数</th><th>导入时间</th></tr></thead><tbody>{jobs.items.map(x=><tr key={x.hash}><td>{x.filename}</td><td>{x.kind}</td><td>{x.row_count}</td><td>{x.created_at}</td></tr>)}</tbody></table></div></section>
    <ImportAttemptHistory />
    <p className="muted">请只导入脱敏业务汇总。导入记录表示文件入库，不表示平台 API 已授权。</p>
  </>;
}

function ImportAttemptHistory(){
  const data=useList('import-attempts');
  return <section className="panel"><div className="panel-head"><h2>导入操作与失败记录</h2><button className="secondary" onClick={data.refresh}>刷新记录</button></div><State {...data} count={data.items.length} empty="暂无导入操作。" /><div className="table-wrap"><table><thead><tr><th>时间 / 批次</th><th>文件 / 类型</th><th>状态</th><th>校验 / 入库</th><th>账号</th><th>失败原因</th></tr></thead><tbody>{data.items.map(x=><tr key={x.attempt_id}><td>{x.finished_at}<small>#{x.attempt_id} · {x.responsible_role}</small></td><td>{x.filename}<small>{x.kind}</small></td><td>{x.status}</td><td>{show(x.valid_count)} / {x.imported}</td><td>{x.channel_ids?.join(', ')||'—'}</td><td>{x.error||'—'}{x.validation_errors?.map((v:Row,i:number)=><small key={i}>第 {v.row} 行：{v.error}</small>)}</td></tr>)}</tbody></table></div></section>;
}

export function CalendarV1() {
  const data=useList('plans');const [form,setForm]=useState<Row>({title:'',due_at:'',owner:'',objective:''}),[error,setError]=useState('');
  async function create(e:React.FormEvent){e.preventDefault();try{await api('plans',{method:'POST',body:JSON.stringify({...form,status:'draft'})});setForm({title:'',due_at:'',owner:'',objective:''});setError('');data.refresh();}catch(x){setError((x as Error).message);}}
  async function update(x:Row,patch:Row){try{await api(`plans/${encodeURIComponent(x.plan_id)}`,{method:'PATCH',body:JSON.stringify(patch)});data.refresh();}catch(e){setError((e as Error).message);}}
  return <><Heading title="运营日历" description="创建计划、记录执行状态和实际反馈；AI 建议须审核后再进入计划。" /><section className="panel"><div className="panel-head"><h2>新建计划</h2></div><form className="v1-form v1-inline" onSubmit={create}><label>任务名称<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>截止日期<input type="date" value={form.due_at} onChange={e=>setForm({...form,due_at:e.target.value})}/></label><label>负责人<input value={form.owner} onChange={e=>setForm({...form,owner:e.target.value})}/></label><label>目标<input value={form.objective} onChange={e=>setForm({...form,objective:e.target.value})}/></label><button className="primary">创建计划</button></form></section>{error&&<p className="form-error">{error}</p>}
    <section className="panel"><div className="panel-head"><h2>计划列表</h2></div><State {...data} count={data.items.length} empty="暂无计划，使用上方表单创建。" />{data.items.map(x=><div className="v1-list-row" key={x.plan_id}><div><b>{show(x.title||x.plan_title)}</b><small>{show(x.due_at||x.scheduled_at)} · {show(x.owner||x.owner_role)} · {show(x.objective)}</small></div><select aria-label={`${x.title||x.plan_title} 状态`} value={x.status||'draft'} onChange={e=>update(x,{status:e.target.value})}>{['draft','scheduled','in_progress','completed','cancelled'].map(s=><option key={s}>{s}</option>)}</select><input aria-label={`${x.title||x.plan_title} 执行反馈`} placeholder="执行反馈" defaultValue={x.feedback||''} onBlur={e=>{if(e.target.value!==(x.feedback||''))update(x,{feedback:e.target.value});}} /></div>)}</section>
  </>;
}

export function CasesV1() {
  const data=useList('cases'); const [error,setError]=useState('');
  async function review(x:Row,status:string){try{await api(`cases/${encodeURIComponent(x.case_id)}`,{method:'PATCH',body:JSON.stringify({review_status:status})});data.refresh();}catch(e){setError((e as Error).message);}}
  return <><Heading title="公益案例库" description="保留原始公开案例与来源，补充人工审核状态。" /><p className="notice">内容审核与来源核验是两件事；“审核通过”不会自动把来源标为已核验。</p><State {...data} count={data.items.length} empty="暂无案例。" />{error&&<p className="form-error">{error}</p>}<section className="panel">{data.items.map(x=><div className="v1-list-row" key={x.case_id}><div><b>{x.title}</b><small>{x.organization} · {x.case_id} · 内容审核 {show(x.review_status||'待审核')} · 来源核验 {show(x.verification_status||'未核验')}</small><p className="muted">{show(x.summary)}</p>{x.source_url&&<a className="text-link" href={x.source_url} target="_blank" rel="noreferrer">查看原始来源</a>}</div><div className="v1-actions"><button className="secondary" onClick={()=>review(x,'approved')}>内容审核通过</button><button className="secondary" onClick={()=>review(x,'rejected')}>退回</button></div></div>)}</section></>;
}

export function AnalyticsV1() {
  const posts=useList('posts'),metrics=useList('metrics'),channels=useList('channels');const [channel,setChannel]=useState(''),[error,setError]=useState(''),[postForm,setPostForm]=useState<Row>({channel_id:'',title:'',content_url:'',source_ref:''}),[metricForm,setMetricForm]=useState<Row>({subject_id:'',metric_key:'views',value:'',unit:'views',aggregation_type:'cumulative',source_ref:''});
  const visible=posts.items.filter(x=>!channel||x.channel_id===channel);
  async function createPost(e:React.FormEvent){e.preventDefault();try{await api('posts',{method:'POST',body:JSON.stringify(postForm)});setPostForm({channel_id:'',title:'',content_url:'',source_ref:''});setError('');posts.refresh();}catch(x){setError((x as Error).message);}}
  async function createMetric(e:React.FormEvent){e.preventDefault();try{await api('metrics',{method:'POST',body:JSON.stringify({...metricForm,subject_type:'post',snapshot_at:new Date().toISOString()})});setMetricForm({subject_id:'',metric_key:'views',value:'',unit:'views',aggregation_type:'cumulative',source_ref:''});setError('');metrics.refresh();}catch(x){setError((x as Error).message);}}
  return <><Heading title="传播效果分析" description="按作品显示原始指标和采集时间；不同平台口径不混加。"><Link className="primary" to="/imports">批量导入</Link></Heading>
    <div className="grid-two"><section className="panel"><div className="panel-head"><h2>补录作品</h2></div><form className="v1-form" onSubmit={createPost}><label>账号<select required value={postForm.channel_id} onChange={e=>setPostForm({...postForm,channel_id:e.target.value})}><option value="">请选择</option>{channels.items.map(x=><option key={x.channel_id} value={x.channel_id}>{x.account_name} · {x.platform}</option>)}</select></label><label>作品标题<input required value={postForm.title} onChange={e=>setPostForm({...postForm,title:e.target.value})}/></label><label>来源链接<input type="url" value={postForm.content_url} onChange={e=>setPostForm({...postForm,content_url:e.target.value})}/></label><label>来源说明<input value={postForm.source_ref} onChange={e=>setPostForm({...postForm,source_ref:e.target.value})}/></label><button className="primary">保存作品</button></form></section>
    <section className="panel"><div className="panel-head"><h2>补录指标快照</h2></div><form className="v1-form" onSubmit={createMetric}><label>作品<select required value={metricForm.subject_id} onChange={e=>setMetricForm({...metricForm,subject_id:e.target.value})}><option value="">请选择</option>{posts.items.map(x=><option key={x.post_id} value={x.post_id}>{x.title}</option>)}</select></label><label>指标键<input required value={metricForm.metric_key} onChange={e=>setMetricForm({...metricForm,metric_key:e.target.value})}/></label><label>实际数值<input required type="number" min="0" value={metricForm.value} onChange={e=>setMetricForm({...metricForm,value:e.target.value})}/></label><label>单位<input required value={metricForm.unit} onChange={e=>setMetricForm({...metricForm,unit:e.target.value})}/></label><label>来源说明<input required value={metricForm.source_ref} onChange={e=>setMetricForm({...metricForm,source_ref:e.target.value})}/></label><button className="primary">保存当前快照</button></form></section></div>
    {error&&<p className="form-error">{error}</p>}<div className="filters"><label>账号<select value={channel} onChange={e=>setChannel(e.target.value)}><option value="">全部账号</option>{channels.items.map(x=><option key={x.channel_id} value={x.channel_id}>{x.account_name} · {x.platform}</option>)}</select></label></div><State {...posts} count={visible.length} empty="尚无作品。请从数据接入中心导入，缺失指标不能视为零。" /><section className="panel">{visible.map(x=><div className="v1-list-row" key={x.post_id}><div><b>{x.title}</b><small>{x.channel_id} · {show(x.published_at||x.publish_time)} · {show(x.source_type)}</small>{(x.content_url||x.source_url)&&<a className="text-link" href={x.content_url||x.source_url} target="_blank" rel="noreferrer">作品来源</a>}</div><div>{metrics.items.filter(m=>m.subject_type==='post'&&m.subject_id===x.post_id).map(m=><div className="metric-line" key={m.metric_id}><span>{m.metric_key} · {m.snapshot_at}</span><b>{show(m.value)} {m.unit}</b></div>)}</div></div>)}</section>{metrics.error&&<p className="form-error">{metrics.error}</p>}</>;
}

export function DonationsV1() {
  const data=useList('donations'),summary=useList('donations/summary');const [form,setForm]=useState<Row>({period_start:'',period_end:'',metric_key:'active_monthly_donors',value:'',unit:'people',project:'',fundraising_platform:'',source_ref:''}),[error,setError]=useState('');
  async function create(e:React.FormEvent){e.preventDefault();try{await api('donations',{method:'POST',body:JSON.stringify(form)});setError('');data.refresh();summary.refresh();}catch(x){setError((x as Error).message);}}
  return <><Heading title="月捐增长" description="只录入脱敏汇总；没有同口径历史与归因证据时不计算增长率或转化率。"><Link className="secondary" to="/imports">批量导入</Link></Heading><section className="panel"><div className="panel-head"><h2>补录汇总</h2></div><form className="v1-form v1-inline" onSubmit={create}>{[['period_start','开始日期','date'],['period_end','结束日期','date'],['project','项目','text'],['fundraising_platform','筹款平台','text'],['metric_key','指标键','text'],['value','数值','number'],['unit','单位','text'],['source_ref','来源说明','text']].map(([key,label,type])=><label key={key}>{label}<input type={type} required={['period_start','period_end','metric_key','value','unit','source_ref'].includes(key)} value={form[key]??''} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}<button className="primary">保存汇总</button></form></section>{error&&<p className="form-error">{error}</p>}
    {summary.items.length>0&&<section className="panel"><div className="panel-head"><h2>同口径期间比较</h2></div><div className="v1-platforms">{summary.items.map((x,index)=><div key={index}><b>{x.metric_key} · {show(x.project)} / {show(x.fundraising_platform)}</b><small>最新 {x.latest.period_end}：{x.latest.value} {x.unit}</small><small>{x.comparable?`较 ${x.previous.period_end} 净变化 ${x.net_change}；增长率 ${x.growth_rate==null?'—':`${(x.growth_rate*100).toFixed(1)}%`}`:'缺少可比期，暂无增长率'}</small></div>)}</div><p className="muted">仅在项目、筹款平台、指标、单位及定义相同且有前一期存量时比较；不跨渠道求和。</p></section>}
    <State {...data} count={data.items.length} empty="尚无月捐汇总。请由筹款负责人提供带日期和口径的脱敏数据。" /><section className="panel"><div className="table-wrap"><table><thead><tr><th>期间</th><th>项目/平台</th><th>指标</th><th>数值</th><th>来源</th></tr></thead><tbody>{data.items.map(x=><tr key={x.donation_id}><td>{show(x.period_start)} 至 {show(x.period_end)}</td><td>{show(x.project)} / {show(x.fundraising_platform)}</td><td>{x.metric_key}</td><td>{x.value} {x.unit}</td><td>{x.source_ref}</td></tr>)}</tbody></table></div></section></>;
}

export function ReportsV1() {
  const data=useList('reports');const [start,setStart]=useState(''),[end,setEnd]=useState(''),[error,setError]=useState('');
  async function create(){if(!start||!end||start>end){setError('请选择有效的开始和结束日期');return;}try{await api('reports',{method:'POST',body:JSON.stringify({period_start:start,period_end:end})});data.refresh();setError('');}catch(e){setError((e as Error).message);}}
  function download(x:Row){
    const feedback=(x.feedback||[]).map((item:Row)=>`- 计划 ${item.plan_id}：${item.feedback}`).join('\n')||'- 暂无';
    const recommendations=(x.ai_recommendations||[]).map((item:Row)=>`- AI 运行 ${item.run_id}：${typeof item.text==='string'?item.text:JSON.stringify(item.text)}`).join('\n')||'- 暂无已审核的真实 AI 建议';
    const text=`# 齐志公益运营报告\n\n期间：${show(x.period)}\n\n${x.summary}\n\n证据 ID：${x.evidence_ids.join(', ')||'暂无'}\n\n## 执行反馈\n${feedback}\n\n## 已审核 AI 建议\n${recommendations}\n\n## 数据局限\n${x.limitations.map((v:string)=>`- ${v}`).join('\n')}\n`;
    const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`qizhi-report-${x.report_id}.md`;a.click();URL.revokeObjectURL(url);
  }
  return <><Heading title="运营报告" description="先生成可追溯的数据摘要；AI 未配置时仍可保存与导出。" /><section className="panel"><div className="panel-head"><h2>生成报告</h2></div><div className="v1-form v1-inline"><label>开始日期<input type="date" required value={start} max={end||undefined} onChange={e=>setStart(e.target.value)}/></label><label>结束日期<input type="date" required value={end} min={start||undefined} onChange={e=>setEnd(e.target.value)}/></label><button className="primary" onClick={create}>生成并保存</button></div></section>{error&&<p className="form-error">{error}</p>}<State {...data} count={data.items.length} empty="暂无报告。" /><section className="panel">{data.items.map(x=><div className="v1-list-row" key={x.report_id}><div><b>{show(x.period)} 运营报告</b><small>{x.created_at} · 证据 {x.evidence_ids.length} 条</small><p>{x.summary}</p></div><button className="secondary" onClick={()=>download(x)}>导出 Markdown</button></div>)}</section></>;
}

export function AiV1() {
  const runs=useList('ai_runs');const [type,setType]=useState('operations'),[config,setConfig]=useState<Row|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{api<Row>('ai/config').then(setConfig).catch(e=>setError(e.message));},[]);
  async function run(mode:'mock'|'live'){setBusy(true);setError('');setMessage('');try{const result=await api<Row>('ai/runs',{method:'POST',body:JSON.stringify({type,mode})});setMessage(result.provider==='mock'?'已生成本地合同演示；不代表真实 AI 分析。':'扣子工作流已返回结构化分析，待人工审核。');runs.refresh();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function review(x:Row,status:string){try{await api(`ai_runs/${encodeURIComponent(x.run_id)}`,{method:'PATCH',body:JSON.stringify({review_status:status})});runs.refresh();}catch(e){setError((e as Error).message);}}
  async function createPlan(x:Row,task:Row){if(x.provider==='mock'||x.review_status!=='approved')return;try{await api('plans',{method:'POST',body:JSON.stringify({title:task.title||task.action||'AI 建议任务',objective:task.objective||null,owner:task.owner||null,due_at:task.due_at||null,status:'draft',linked_ai_run_id:x.run_id})});setMessage('已将审核通过的建议转为草稿计划。');}catch(e){setError((e as Error).message);}}
  return <><Heading title="AI 分析与策略" description="四类工作流只解释业务库证据；数值由后端统计，建议需人工审核。" />
    <section className="panel"><div className="panel-head"><h2>发起分析</h2><span className="small-tag">{config?.approved&&config?.configured?'扣子已配置':'扣子未联调'}</span></div><div className="v1-form v1-inline"><label>任务类型<select value={type} onChange={e=>setType(e.target.value)}>{[['operations','运营分析'],['case_research','案例研究'],['donation_growth','月捐增长策略'],['weekly_report','运营周报']].map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><button className="primary" disabled={busy||!config?.approved||!config?.configured||!config?.workflows?.[type]} onClick={()=>run('live')}>运行扣子工作流</button><button className="secondary" disabled={busy} onClick={()=>run('mock')}>本地合同演示</button></div><p className="muted">未收到机构批准的扣子凭证和已发布工作流 ID 前，不发送数据到第三方。演示结果标记 mock，不转正式计划。</p>{error&&<p className="form-error">{error}</p>}{message&&<p className="form-success">{message}</p>}</section>
    <section className="panel"><div className="panel-head"><h2>分析历史</h2></div><State {...runs} count={runs.items.length} empty="尚无 AI 运行记录。V0.2 离线选题不作为实时 AI 结果。" />{runs.items.map(x=><div className="v1-list-row" key={x.run_id}><div><b>{x.type} · {x.provider==='mock'?'本地演示':'扣子'}</b><small>{x.created_at} · 审核 {x.review_status} · 证据 {x.evidence_ids?.length||0} 条</small><p>{x.result?.summary}</p><p className="muted">{x.result?.limitations?.join('；')}</p>{x.review_status==='approved'&&x.provider!=='mock'&&x.result?.proposed_tasks?.map((task:Row,index:number)=><button className="link-button" key={index} onClick={()=>createPlan(x,task)}>将建议 {index+1} 转为计划</button>)}</div><div className="v1-actions"><button className="secondary" disabled={x.provider==='mock'} onClick={()=>review(x,'approved')}>审核通过</button><button className="secondary" onClick={()=>review(x,'rejected')}>退回</button></div></div>)}</section>
  </>;
}

