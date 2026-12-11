import {useEffect,useState} from 'react';
import {NavLink} from 'react-router-dom';
import {Panel,useSource} from '../ui';
import {api} from '../services/api';
import LyyHandoff from './LyyHandoff';
import {hideCaseContent} from '../services/zhWeek3';
import type {ContractData} from '../types/contract';
interface Candidate{candidate_ref:string;title:string;target_audience:string;reason:string;suggested_format:string;evidence_case_refs:string[];risks:string[];limitations:string[];validation_metric_refs:string[]}
interface Run{request_id:string;mode:string;created_at:string;candidates:Candidate[];decisions?:{candidate_ref:string;decision:string;note:string;topic_id:string|null}[]}
function CandidateCard({c,run,refresh}:{c:Candidate;run:Run;refresh:()=>void}){
 const {source}=useSource();const [note,setNote]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);const decision=run.decisions?.find(d=>d.candidate_ref===c.candidate_ref);
 const review=async(value:string)=>{setBusy(true);setError('');try{await api('/topics/review',{space:source,request_id:run.request_id,candidate_ref:c.candidate_ref,decision:value,note});refresh();}catch(e){setError(e instanceof Error?e.message:'保存失败');}finally{setBusy(false);}};
 return <div className="topic-candidate"><h3>{c.title}</h3><p>{c.reason}</p><p>受众：{c.target_audience} · 形式：{c.suggested_format}</p><p>证据：{c.evidence_case_refs.map(id=><NavLink className="text-link" key={id} to={`/cases?case=${encodeURIComponent(id)}`}>{id} </NavLink>)}</p><p>建议指标：{c.validation_metric_refs.join('、')||'待明确'}</p><p className="muted">风险与局限：{[...c.risks,...c.limitations].join('；')}</p>
 {decision?<p role="status">复核：{{accepted:'已采纳为待审选题',needs_changes:'待修改',rejected:'不采纳'}[decision.decision]??decision.decision} · {decision.note}{decision.topic_id&&'；刷新页面可在选题列表查看。仍未批准发布。'}</p>:<><label className="block-label">复核依据<textarea value={note} maxLength={2000} onChange={e=>setNote(e.target.value)} /></label><div className="plan-actions"><button disabled={busy||!note.trim()} onClick={()=>review('accepted')}>采纳为待审选题</button><button className="secondary" disabled={busy||!note.trim()} onClick={()=>review('needs_changes')}>要求修改</button><button className="secondary" disabled={busy||!note.trim()} onClick={()=>review('rejected')}>不采纳</button></div></>}{error&&<p className="error" role="alert">{error}</p>}</div>;
}
export default function TopicWorkbench({data}:{data:ContractData}){
 const {source,setSource}=useSource();const [cases,setCases]=useState<string[]>([]),[channels,setChannels]=useState<string[]>([]),[mode,setMode]=useState('direct');const [runs,setRuns]=useState<Run[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');const [revision,setRevision]=useState(0);
 useEffect(()=>{setCases([]);setChannels([]);setRuns([]);setError('');},[source]);
 useEffect(()=>{let active=true;api<Run[]>(`/topics/candidates?space=${source}`).then(r=>{if(active)setRuns(r);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[source,revision]);
 const toggle=(ids:string[],id:string)=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id];
 return <>{source==='real'&&<LyyHandoff/>}<Panel title="AI 选题推荐工作流"><p>根据所选案例提出候选，再由人工复核。采纳后新增待审选题，不自动批准发布，不覆盖旧选题。</p><p className="muted">复用 <NavLink to="/settings">设置</NavLink> 中的模型配置。H02 权限清单已收到；真实案例外部模型入口仍未开放，当前仅支持 DEMO。离线方式只是模板演示。</p>
 {source==='real'&&<div className="notice">当前限制来自真实数据使用范围，不代表你的 API 连接失败。<button className="secondary" onClick={()=>setSource('demo')}>切换 DEMO，测试我的 API</button></div>}
 <div className="topic-picker"><fieldset disabled={source!=='demo'||busy}><legend>参考案例（最多 10 条）</legend>{data.cases.filter(c=>source==='demo'||!hideCaseContent(c.case_id)).map(c=><label key={c.case_id}><input type="checkbox" checked={cases.includes(c.case_id)} onChange={()=>setCases(toggle(cases,c.case_id))}/>{c.title}</label>)}</fieldset><fieldset disabled={source!=='demo'||busy}><legend>目标账号（最多 5 个）</legend>{data.channels.map(c=><label key={c.channel_id}><input type="checkbox" checked={channels.includes(c.channel_id)} onChange={()=>setChannels(toggle(channels,c.channel_id))}/>{c.account_name} · {c.platform}</label>)}</fieldset></div>
 <div className="filters"><label>运行方式<select value={mode} disabled={busy} onChange={e=>setMode(e.target.value)}><option value="direct">已配置模型 · AI 推荐</option><option value="coze">扣子选题工作流（需独立配置）</option><option value="offline">离线模板演示（非 AI）</option></select></label><button disabled={busy||source!=='demo'||!cases.length||cases.length>10||!channels.length||channels.length>5} onClick={async()=>{setBusy(true);setError('');try{await api('/topics/generate',{space:source,mode,case_ids:cases,channel_ids:channels,request_id:crypto.randomUUID()});setRevision(r=>r+1);}catch(e){setError(e instanceof Error?e.message:'生成失败');}finally{setBusy(false);}}}>{busy?'正在分析案例…':'生成并保存候选'}</button></div>
 {error&&<p className="error" role="alert">{error}</p>}{runs.map(run=><section key={run.request_id}><h3>{run.mode==='offline'?'离线模板 · 非 AI 输出':'AI 选题候选 · 待人工复核'}</h3><p className="muted">{run.created_at}</p>{run.candidates.map(c=><CandidateCard key={c.candidate_ref} c={c} run={run} refresh={()=>setRevision(r=>r+1)}/>)}</section>)}
 </Panel></>;
}
