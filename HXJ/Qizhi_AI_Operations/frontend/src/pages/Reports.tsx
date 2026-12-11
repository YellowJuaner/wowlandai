import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Header, Panel, SourceBadge, useSource, blank } from '../ui';
import type { PageProps } from '../ui';
import { api } from '../services/api';

interface Fact {
  fact_id: string;
  channel_id: string;
  metric_key: string;
  window: string;
  value: number | null;
  unit?: string;
  sample_count: number;
  comparability_reason?: string;
}

interface Report {
  id: string;
  mode: string;
  created_at: string;
  human_confirmed: boolean;
  input: {
    period_start?: string;
    period_end?: string;
    channel_ids?: string[];
    facts: Fact[];
    data_quality: string[];
  };
  output: {
    report_id?: string;
    summary: string;
    findings: { finding_id?: string; statement: string; fact_ids: string[] }[];
    actions: { action_id?: string; statement: string; fact_ids: string[]; kind?: string; validation_metric_refs?: string[] }[];
    limitations: string[];
  };
  provider_meta?: { provider: string; model: string | null };
  workflow_trace?: { node: string; status: string; duration_ms: number; detail: string }[] | null;
  workflow_request?: { interface_version?: string; data_status?: string; payload?: { period_start?: string; period_end?: string } };
  h05_summary?: {
    report_id: string;
    data_status: string;
    period_start: string;
    period_end: string;
    fact_refs: string[];
    supported_findings: { finding_id?: string; statement: string; fact_ids: string[] }[];
    limitations: string[];
    model_input_allowed: boolean;
  };
}

interface HealthInfo {
  interface_version?: string;
  report_configured?: boolean;
  direct_report_configured?: boolean;
  direct_report_model?: string | null;
  topic_configured?: boolean;
}

function downloadJson(filename: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toH05Summary(report: Report, source: 'demo' | 'real') {
  if (report.h05_summary) return report.h05_summary;
  const dataStatus = report.workflow_request?.data_status ?? (source === 'demo' ? 'demo' : 'public');
  return {
    report_id: report.id,
    data_status: dataStatus,
    period_start: report.workflow_request?.payload?.period_start ?? `${report.input.period_start ?? ''}T00:00:00+08:00`,
    period_end: report.workflow_request?.payload?.period_end ?? `${report.input.period_end ?? ''}T23:59:59+08:00`,
    fact_refs: report.input.facts.map(f => f.fact_id),
    supported_findings: report.mode === 'offline' ? [] : report.output.findings,
    limitations: report.mode === 'offline'
      ? ['离线DEMO摘要，未调用AI，不作为真实运营结论', ...report.output.limitations]
      : report.output.limitations,
    model_input_allowed: false,
  };
}

export default function Reports({ data }: PageProps) {
  const { source, setSource } = useSource();
  const [start, setStart] = useState('2026-12-01');
  const [end, setEnd] = useState(new Date().toLocaleDateString('en-CA'));
  const [channelId, setChannelId] = useState('');
  const [mode, setMode] = useState('offline');
  const [reports, setReports] = useState<Report[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api<HealthInfo>('/health').then(h => { if (active) setHealth(h); }).catch(() => { /* 健康检查失败不阻断页面 */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setReports([]);
    setError('');
    setChannelId('');
    if (source === 'real') setMode('offline');
    api<Report[]>(`/reports?space=${source}`).then(r => { if (active) setReports(r); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [source]);

  const formatEvidence = (factIds: string[], facts: Fact[]) => {
    const byId = new Map(facts.map(f => [f.fact_id, f]));
    return factIds.map(id => {
      const f = byId.get(id);
      return f ? `${id}（${f.channel_id} · ${f.metric_key}/${f.window} = ${blank(f.value)}）` : id;
    }).join('；');
  };

  return <>
    <Header title="运营报告" subtitle="先核对程序计算的统计事实，再阅读解释与待验证假设；离线模板和在线调用分别标记。" action={<SourceBadge />} />
    {source==='real'&&<div className="notice">真实数据当前只能生成离线摘要，这与 API 是否连通无关。<button className="secondary" onClick={()=>{setSource('demo');setMode('direct');}}>切换 DEMO，测试我的 API</button></div>}
    <Panel title="生成报告" extra={<><span className="small-tag">{health?.direct_report_configured ? `个人 API：已配置（${health.direct_report_model}）` : '个人 API：未配置'}</span> <span className="small-tag">{health?.report_configured ? '扣子 REPORT 已配置（仅 DEMO 可在线）' : '扣子 REPORT 未配置（仅离线摘要）'}</span></>}>
      {source === 'demo' && <p><button className="secondary" disabled={busy || !data.posts.some(p => p.publish_time)} onClick={() => {
        const first = data.posts.find(p => p.publish_time);
        if (!first) return;
        const dates = data.posts.filter(p => p.channel_id === first.channel_id).flatMap(p => p.publish_time ? [p.publish_time.slice(0, 10)] : []).sort();
        setChannelId(first.channel_id);
        setStart(dates[0]);
        setEnd(new Date().toLocaleDateString('en-CA'));
        setMode('direct');
        setError('');
      }}>填入个人 API 测试范围</button> <span className="muted">使用已有示例作品准备账号与日期，点击“生成并保存”后才调用 API。</span></p>}
      <div className="filters">
        <label>开始日期<input type="date" value={start} onChange={e => setStart(e.target.value)} /></label>
        <label>结束日期<input type="date" value={end} onChange={e => setEnd(e.target.value)} /></label>
        <label>统计账号<select value={channelId} onChange={e => setChannelId(e.target.value)}>
          <option value="">全部账号（{data.channels.length}）</option>
          {data.channels.map(c => <option key={c.channel_id} value={c.channel_id}>{c.account_name}（{c.platform}）</option>)}
        </select></label>
        <label>生成方式<select value={mode} onChange={e => setMode(e.target.value)}>
          <option value="offline">离线数据摘要（不调用 AI）</option>
          <option value="direct" disabled={source === 'real'}>我的 API · AI 分析（仅 DEMO）</option>
          <option value="coze" disabled={source === 'real'}>扣子运营报告（需已配置权限，仅 DEMO）</option>
        </select></label>
        <button disabled={busy || !start || !end || start > end} onClick={async () => {
          setBusy(true); setError('');
          try {
            const payload = {
              space: source,
              start,
              end,
              mode,
              channel_ids: channelId ? [channelId] : [],
              request_id: crypto.randomUUID(),
            };
            const report = await api<Report>('/reports', payload);
            setReports(r => [report, ...r]);
          } catch (e) {
            setError(e instanceof Error ? e.message : '生成失败');
          } finally {
            setBusy(false);
          }
        }}>{busy ? '正在生成…' : '生成并保存'}</button>
      </div>
      <p className="muted">真实数据向模型传输的许可待确认；当前真实分区仅可生成离线摘要。作品按发布时间筛选，24h/7d 窗口分别统计，不计算月捐归因。报告不会修改选题或审核状态。如需配置直连大模型接口，请前往 <NavLink to="/settings" className="text-link">模型设置 →</NavLink></p>
    </Panel>
    {error && <p className="error" role="alert">{error}</p>}
    {!reports.length && <Panel title="历史报告"><p>暂无报告。</p></Panel>}
    {reports.map(r => <Panel
      key={r.id}
      title={r.mode === 'offline' ? '离线数据摘要 · 未调用 AI' : r.mode === 'direct' ? `个人 API · AI 分析（${r.provider_meta?.model ?? '模型未记录'}）· 待人工确认` : '扣子运营报告 · 待人工确认'}
      extra={<>
        <button className="secondary" onClick={() => downloadJson(`report-summary-${r.id}.json`, toH05Summary(r, source))}>导出 H05 摘要</button>{' '}
        <button className="secondary" onClick={() => downloadJson(`report-${r.id}.json`, r)}>导出完整 JSON</button>
      </>}
    >
      <p>{r.output.summary}</p>
      <p className="muted">
        报告编号：{r.id} · 周期：{r.input.period_start ?? '—'} 至 {r.input.period_end ?? '—'} · 协议：{r.workflow_request?.interface_version ?? '历史格式'} · 状态：{r.workflow_request?.data_status ?? source} · 保存时间：{r.created_at} · 未完成机构正式人工确认。
      </p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>证据</th><th>账号</th><th>指标</th><th>窗口</th><th>值（程序原值）</th><th>样本</th><th>可比性说明</th></tr></thead>
          <tbody>{r.input.facts.map(f => <tr key={f.fact_id}><td>{f.fact_id}</td><td>{f.channel_id}</td><td>{f.metric_key}</td><td>{f.window}</td><td>{blank(f.value)}</td><td>{f.sample_count}</td><td className="muted">{f.comparability_reason ?? '—'}</td></tr>)}</tbody>
        </table>
      </div>
      {r.workflow_trace?.length ? <details><summary>工作流节点执行轨迹（{r.workflow_trace.length} 个节点）</summary>
        <div className="table-wrap"><table><thead><tr><th>节点</th><th>状态</th><th>耗时(ms)</th><th>说明</th></tr></thead><tbody>{r.workflow_trace.map((t, i) => <tr key={i}><td>{t.node}</td><td>{t.status}</td><td>{t.duration_ms}</td><td className="muted">{t.detail}</td></tr>)}</tbody></table></div></details> : null}
      <h3>证据支持的发现</h3>
      {r.output.findings.length ? r.output.findings.map((f, i) => <p key={f.finding_id ?? i}><b>{f.finding_id ?? `F-${i + 1}`}</b>：{f.statement} <span className="muted">（依据：{formatEvidence(f.fact_ids, r.input.facts)}）</span></p>) : <p className="muted">当前无可用发现条目。</p>}
      <h3>待验证行动建议（hypothesis）</h3>
      {r.output.actions.length ? r.output.actions.map((a, i) => <p key={a.action_id ?? i}><b>{a.action_id ?? `A-${i + 1}`}</b> [{a.kind ?? 'hypothesis'}]：{a.statement} <span className="muted">（依据：{formatEvidence(a.fact_ids, r.input.facts)}）</span></p>) : <p className="muted">当前无行动建议。</p>}
      <h3>数据质量与局限</h3>
      {[...r.input.data_quality, ...r.output.limitations].map((s, i) => <p className="muted" key={i}>{s}</p>)}
    </Panel>)}
  </>;
}
