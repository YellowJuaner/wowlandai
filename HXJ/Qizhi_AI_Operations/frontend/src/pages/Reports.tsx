import { useEffect, useState } from 'react';
import { Header, Panel, useSource, blank } from '../ui';
import { api } from '../services/api';

interface Report {
  id:string; mode:string; created_at:string; human_confirmed:boolean;
  input:{facts:{fact_id:string;channel_id:string;metric_key:string;window:string;value:number|null;sample_count:number}[];data_quality:string[]};
  output:{summary:string;findings:{statement:string;fact_ids:string[]}[];actions:{statement:string;fact_ids:string[]}[];limitations:string[]};
}
export default function Reports() {
  const {source} = useSource();
  const [start,setStart]=useState('2026-12-01');
  const [end,setEnd]=useState(new Date().toLocaleDateString('en-CA'));
  const [mode,setMode]=useState('offline');
  const [reports,setReports]=useState<Report[]>([]);
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;setReports([]);setError('');api<Report[]>(`/reports?space=${source}`).then(r=>{if(active)setReports(r);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[source]);
  return <><Header title="运营报告" subtitle="先核对统计事实，再阅读解释与建议；离线模板和在线调用分别标记。" />
    <Panel title="生成报告"><div className="filters">
      <label>开始日期<input type="date" value={start} onChange={e=>setStart(e.target.value)} /></label>
      <label>结束日期<input type="date" value={end} onChange={e=>setEnd(e.target.value)} /></label>
      <label>生成方式<select value={mode} onChange={e=>setMode(e.target.value)}><option value="offline">离线数据摘要（不调用 AI）</option><option value="coze" disabled={source==='real'}>扣子运营报告（需已配置权限）</option></select></label>
      <button disabled={busy||!start||!end||start>end} onClick={async()=>{setBusy(true);setError('');try{const report=await api<Report>('/reports',{space:source,start,end,mode,request_id:crypto.randomUUID()});setReports(r=>[report,...r]);}catch(e){setError(e instanceof Error?e.message:'生成失败');}finally{setBusy(false);}}}>{busy?'正在生成…':'生成并保存'}</button>
    </div><p className="muted">真实数据向模型传输的许可待确认；当前可生成离线摘要。作品按发布时间筛选，窗口指标分别统计，不计算月捐归因。</p></Panel>
    {error&&<p className="error" role="alert">{error}</p>}
    {!reports.length&&<Panel title="历史报告"><p>暂无报告。</p></Panel>}
    {reports.map(r=><Panel key={r.id} title={r.mode==='offline'?'离线数据摘要 · 未调用 AI':'扣子运营报告 · 待人工确认'} extra={<button className="secondary" onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`report-${r.id}.json`;a.click();URL.revokeObjectURL(url);}}>导出 JSON</button>}>
      <p>{r.output.summary}</p><p className="muted">保存时间：{r.created_at}；未完成正式人工确认。</p>
      <div className="table-wrap"><table><thead><tr><th>证据</th><th>账号</th><th>指标</th><th>窗口</th><th>值</th><th>样本</th></tr></thead><tbody>{r.input.facts.map(f=><tr key={f.fact_id}><td>{f.fact_id}</td><td>{f.channel_id}</td><td>{f.metric_key}</td><td>{f.window}</td><td>{blank(f.value)}</td><td>{f.sample_count}</td></tr>)}</tbody></table></div>
      <h3>发现与建议</h3>{[...r.output.findings,...r.output.actions].map((f,i)=><p key={i}>{f.statement}（依据：{f.fact_ids.join('、')}）</p>)}
      <h3>局限</h3>{[...r.input.data_quality,...r.output.limitations].map((s,i)=><p className="muted" key={i}>{s}</p>)}
    </Panel>)}
  </>;
}
