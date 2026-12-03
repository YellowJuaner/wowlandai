import { createContext, useContext, useEffect, useState } from 'react';
import { NavLink, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import { DATA_SOURCE_META, loadData, saveChannels } from './services/data';
import type { DataSource } from './services/data';
import type { Channel, ContractData } from './types/contract';
import ModelSettings from './ModelSettings';
import { useAuth } from './AuthGate';
import { OverviewV1, ImportsV1, CalendarV1, CasesV1, AnalyticsV1, DonationsV1, ReportsV1, AiV1 } from './v1/Workspace';
import AccountManager from './v1/AccountManager';

const nav = [
  ['/', '运营总览', '01'], ['/accounts', '账号管理', '02'], ['/imports', '数据接入中心', '03'], ['/calendar', '运营日历', '04'],
  ['/cases', '公益案例库', '05'], ['/topics', 'AI 分析与策略', '06'], ['/analytics', '传播效果分析', '07'],
  ['/donations', '月捐增长', '08'], ['/reports', '运营报告', '09'], ['/settings/model', '设置', '10'],
];

const SOURCE_STORAGE_KEY = 'qizhi-data-source-v02';

const blank = (value: string | number | null | undefined) => value === null || value === undefined || value === '' ? '暂无数据' : String(value);
const date = (value: string | null | undefined) => value ? value.slice(0, 10) : '暂无日期';
const statusText = (value?: string | null) => value === 'demo' ? 'DEMO' : value === 'public' ? '公开' : value === 'authorized' ? '获准' : '未标注';
const statusDetail = (value?: string | null) => value === 'demo' ? 'DEMO 演示' : value === 'public' ? '公开信息' : value === 'authorized' ? '获准数据' : '未标注';

const SourceContext = createContext<{ source: DataSource; setSource: (source: DataSource) => void }>({
  source: 'real',
  setSource: () => undefined,
});
const useSource = () => useContext(SourceContext);

function readInitialSource(): DataSource { return 'real'; }

function SourceBadge() {
  const { source } = useSource();
  return <span className={source === 'real' ? 'source-chip' : 'demo-chip'}>{DATA_SOURCE_META[source].badge}</span>;
}

function Header({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-head"><div><div className="eyebrow">齐志公益 · 首周原型</div><h1>{title}</h1><p>{subtitle}</p></div><div className="head-action">{action}</div></div>;
}

function Panel({ title, children, extra }: { title: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return <section className="panel"><div className="panel-head"><h2>{title}</h2>{extra}</div>{children}</section>;
}

function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>;
}

function Overview({ data }: { data: ContractData }) {
  const { source } = useSource();
  const meta = DATA_SOURCE_META[source];
  const isReal = source === 'real';
  const recent = [...data.posts].sort((a, b) => (b.publish_time ?? '').localeCompare(a.publish_time ?? '')).slice(0, 5);
  const knownViews = data.metrics.filter(m => m.views !== null && m.views !== undefined);
  return <>
    <Header title="运营总览" subtitle={isReal ? '只读查看公开账号台账与案例；内容、计划与传播指标尚未导入。' : '集中查看账号、近期内容与待办。当前仅展示契约样例。'} action={<SourceBadge />} />
    <div className="notice">{meta.note}</div>
    {isReal ? <div className="stats">
      <Stat label="公开账号" value={data.channels.length} note="来源：V0.2 real_data/channels.csv" />
      <Stat label="公开案例" value={data.cases.length} note="来源：V0.2 real_data/cases.csv" />
      <Stat label="AI 选题" value={data.topics.length} note="离线最小验证，review_status=pending" />
      <Stat label="传播指标" value={data.metrics.length} note="首轮未导入 Metric 记录" />
    </div> : <div className="stats">
      <Stat label="样例账号" value={data.channels.length} note="来源：Channel 样例" />
      <Stat label="样例内容记录" value={data.posts.length} note="来源：Post 样例" />
      <Stat label="样例运营计划" value={data.plans.length} note="来源：Plan 样例" />
      <Stat label="有播放值的记录" value={knownViews.length} note="仅记录条数，不跨平台求和" />
    </div>}
    <div className="grid-two">
      <Panel title="近期内容" extra={<NavLink to="/calendar" className="text-link">查看运营日历 →</NavLink>}>
        {recent.length ? <div className="rows">{recent.map(p => <div className="row" key={p.post_id}><span className="date-box">{date(p.publish_time)}</span><div className="row-main"><b>{p.title}</b><small>{blank(data.channels.find(c => c.channel_id === p.channel_id)?.account_name)} · {blank(p.topic)}</small></div><span className="small-tag">{statusText(p.data_status)}</span></div>)}</div> : <Empty text={isReal ? '真实数据首轮未含 Post 记录；等待账号历史内容导入。' : '暂无内容记录'} />}
      </Panel>
      <Panel title="待处理计划" extra={<NavLink to="/calendar" className="text-link">查看全部 →</NavLink>}>
        {data.plans.length ? <div className="rows">{data.plans.slice(0, 5).map(p => <div className="row" key={p.plan_id}><span className="date-box">{date(p.scheduled_at)}</span><div className="row-main"><b>{p.plan_title}</b><small>{blank(p.owner_role)} · {blank(data.channels.find(c => c.channel_id === p.channel_id)?.account_name)}</small></div><span className="small-tag">{blank(p.status)}</span></div>)}</div> : <Empty text={isReal ? '真实数据首轮未含 Plan 记录。' : '暂无运营计划'} />}
      </Panel>
    </div>
    <div className="grid-two">
      <Panel title="各平台运营概况"><div className="rows">{data.channels.map(c => <div className="row" key={c.channel_id}><span className="platform-mark">{c.platform.slice(0, 1)}</span><div className="row-main"><b>{c.account_name}</b><small>{c.platform} · {blank(c.activity_status)}</small></div><span className="small-tag">{statusText(c.data_status)}</span></div>)}</div></Panel>
      <Panel title="传播数据记录">
        <p className="muted">首周仅展示原始指标。播放、阅读、互动各有独立口径；暂无可用的跨期趋势与月捐归因数据。</p>
        {data.metrics.length ? data.metrics.map(m => <div className="metric-line" key={m.metric_id}><span>{date(m.collected_at)} · {m.post_id}</span><b>播放 {blank(m.views)} · 阅读 {blank(m.reads)} · 点赞 {blank(m.likes)}</b></div>) : <Empty text={isReal ? '真实数据首轮未含 Metric 记录；传播分析待授权数据接入。' : '暂无传播数据'} />}
      </Panel>
    </div>
  </>;
}

const emptyForm = { platform: '', account_name: '', profile_url: '', content_type: '', activity_status: '', available_metrics: '', pilot_suggestion: '' };
type Form = typeof emptyForm;

function Accounts({ data, onSave }: { data: ContractData; onSave: (channels: Channel[]) => void }) {
  const { source } = useSource();
  const readOnly = source === 'real';
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Channel | null>(null);
  const [editing, setEditing] = useState<Channel | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [error, setError] = useState('');
  const platforms = [...new Set(data.channels.map(c => c.platform))];
  const filtered = data.channels.filter(c => (!platform || c.platform === platform) && (!status || (c.activity_status ?? '') === status) && (!query || `${c.account_name} ${c.platform}`.toLowerCase().includes(query.trim().toLowerCase())));
  const history = selected ? data.posts.filter(p => p.channel_id === selected.channel_id) : [];
  const open = (channel: Channel | null) => {
    setEditing(channel);
    setForm(channel ? { platform: channel.platform, account_name: channel.account_name, profile_url: channel.profile_url ?? '', content_type: channel.content_type ?? '', activity_status: channel.activity_status ?? '', available_metrics: channel.available_metrics ?? '', pilot_suggestion: channel.pilot_suggestion ?? '' } : emptyForm);
    setError('');
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.platform.trim() || !form.account_name.trim()) { setError('请填写平台和账号名称。'); return; }
    if (form.profile_url.trim()) {
      try { const url = new URL(form.profile_url); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); } catch { setError('公开主页链接应为 http 或 https 地址。'); return; }
    }
    const channel: Channel = { channel_id: editing?.channel_id ?? `CHANNEL_DEMO_${Date.now()}`, platform: form.platform.trim(), account_name: form.account_name.trim(), profile_url: form.profile_url.trim() || null, content_type: form.content_type.trim() || null, activity_status: form.activity_status.trim() || null, available_metrics: form.available_metrics.trim() || null, pilot_suggestion: form.pilot_suggestion.trim() || null, data_status: 'demo' };
    const next = editing ? data.channels.map(c => c.channel_id === editing.channel_id ? channel : c) : [...data.channels, channel];
    try { onSave(next); } catch { setError('本地保存失败，请检查浏览器存储权限。'); return; }
    setEditing(null); setSelected(channel); setForm(emptyForm);
    (document.getElementById('account-dialog') as HTMLDialogElement).close();
  };
  const closeDialog = () => { (document.getElementById('account-dialog') as HTMLDialogElement).close(); setError(''); };
  return <>
    <Header title="账号管理" subtitle={readOnly ? '只读查看 15 个公开账号台账；真实数据不在浏览器内修改。' : '维护平台账号台账；本地新增和编辑记录均标记为演示数据。'} action={<>{readOnly && <span className="small-tag">只读</span>}<SourceBadge />{!readOnly && <button className="primary" onClick={() => { open(null); (document.getElementById('account-dialog') as HTMLDialogElement).showModal(); }}>＋ 新增账号</button>}</>} />
    <div className="notice">{readOnly ? '公开台账只读：数据状态为 public，账号更新时间与平台授权状态待确认；本页不会写入真实数据。' : '台账不代表已授权平台账号或已接入 API。页面修改仅保存在当前浏览器。'}</div>
    <Panel title="账号列表" extra={<span className="muted">共 {filtered.length} 条</span>}>
      <div className="filters">
        <label>搜索账号<input value={query} onChange={e => setQuery(e.target.value)} placeholder="输入账号名称或平台" /></label>
        <label>平台筛选<select value={platform} onChange={e => setPlatform(e.target.value)}><option value="">全部平台</option>{platforms.map(p => <option key={p}>{p}</option>)}</select></label>
        <label>运营状态<select value={status} onChange={e => setStatus(e.target.value)}><option value="">全部状态</option>{[...new Set(data.channels.map(c => c.activity_status).filter((x): x is string => Boolean(x)))].map(s => <option key={s}>{s}</option>)}</select></label>
        <button className="secondary" onClick={() => { setQuery(''); setPlatform(''); setStatus(''); }}>清除筛选</button>
      </div>
      {filtered.length ? <div className="table-wrap"><table><thead><tr><th>平台 / 账号</th><th>内容类型</th><th>运营状态</th><th>可得指标</th><th>来源</th><th>操作</th></tr></thead><tbody>{filtered.map(c => <tr key={c.channel_id}><td><b>{c.account_name}</b><small>{c.platform}</small></td><td>{blank(c.content_type)}</td><td>{blank(c.activity_status)}</td><td>{blank(c.available_metrics)}</td><td><span className="small-tag">{statusText(c.data_status)}</span></td><td><button className="link-button" onClick={() => setSelected(c)}>详情</button>{!readOnly && <button className="link-button" onClick={() => { open(c); (document.getElementById('account-dialog') as HTMLDialogElement).showModal(); }}>编辑</button>}</td></tr>)}</tbody></table></div> : <Empty text={readOnly ? '没有符合条件的公开账号。' : '没有符合条件的账号；可调整筛选或新增演示账号。'} />}
    </Panel>
    {selected && <Panel title="账号详情" extra={<button className="link-button" onClick={() => setSelected(null)}>关闭</button>}>
      <div className="detail-grid">
        <div><span>平台</span><b>{selected.platform}</b></div>
        <div><span>账号名称</span><b>{selected.account_name}</b></div>
        <div><span>运营状态</span><b>{blank(selected.activity_status)}</b></div>
        <div><span>数据来源</span><b>{statusDetail(selected.data_status)}</b></div>
        <div><span>数据更新时间</span><b>契约未提供，待确认</b></div>
        <div><span>历史内容</span><b>{history.length ? `${history.length} 条${readOnly ? '记录' : '样例'}` : (readOnly ? '首轮未导入 Post 记录' : '暂无关联内容')}</b></div>
      </div>
      {history.length > 0 && <div className="rows">{history.map(p => <div className="row" key={p.post_id}><span className="date-box">{date(p.publish_time)}</span><span className="row-main"><b>{p.title}</b><small>{blank(p.topic)}</small></span></div>)}</div>}
      {selected.profile_url && <a className="text-link" href={selected.profile_url} target="_blank" rel="noreferrer">打开公开主页 →</a>}
    </Panel>}
    {!readOnly && <dialog id="account-dialog" className="dialog"><form onSubmit={submit}>
      <div className="dialog-head"><h2>{editing ? '编辑账号' : '新增演示账号'}</h2><button type="button" className="close" onClick={closeDialog} aria-label="关闭">×</button></div>
      <p className="muted">本地台账演示；不会连接真实平台。</p>
      <div className="form-grid">{([['platform', '平台 *'], ['account_name', '账号名称 *'], ['profile_url', '公开主页链接'], ['content_type', '主要内容类型'], ['activity_status', '运营状态'], ['available_metrics', '可得指标'], ['pilot_suggestion', '试点建议']] as [keyof Form, string][]).map(([key, label]) => <label key={key}>{label}<input value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} placeholder={key === 'platform' ? '例如：微信视频号' : undefined} /></label>)}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="secondary" onClick={closeDialog}>取消</button><button type="submit" className="primary">保存演示账号</button></div>
    </form></dialog>}
  </>;
}

function Calendar({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  return <>
    <Header title="运营日历" subtitle={isReal ? '真实数据首轮未含 Plan 记录；接入运营计划后在此展示。' : '按计划日期查看选题与发布状态；首周提供计划列表。'} action={<SourceBadge />} />
    <Panel title="计划记录">{data.plans.length ? <div className="rows">{data.plans.map(p => <div className="row" key={p.plan_id}><span className="date-box">{date(p.scheduled_at)}</span><div className="row-main"><b>{p.plan_title}</b><small>{blank(data.channels.find(c => c.channel_id === p.channel_id)?.account_name)} · 负责人：{blank(p.owner_role)}</small></div><span className="small-tag">{blank(p.status)}</span></div>)}</div> : <Empty text={isReal ? '真实数据首轮未含 Plan 记录。' : '暂无计划记录'} />}</Panel>
  </>;
}

function Cases({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  const [selected, setSelected] = useState<string | null>(null);
  const current = data.cases.find(c => c.case_id === selected);
  return <>
    <Header title="公益案例库" subtitle={isReal ? '15 条公开抖音案例，均保留来源链接与采集日期；指标为页面可见值。' : '案例列表和详情布局；真实案例由研究负责人后续提供。'} action={<SourceBadge />} />
    <Panel title="参考案例">
      {data.cases.length ? <div className="rows">{data.cases.map(c => <button className="row row-button" key={c.case_id} onClick={() => setSelected(c.case_id)}><span className="platform-mark">案</span><span className="row-main"><b>{c.title}</b><small>{c.organization} · {c.platform} · {blank(c.topic)}</small></span><span className="small-tag">{statusText(c.data_status)}</span><span className="text-link">查看详情 →</span></button>)}</div> : <Empty text="暂无案例" />}
    </Panel>
    {current && <Panel title="案例详情" extra={<button className="link-button" onClick={() => setSelected(null)}>关闭</button>}>
      <p>{blank(current.summary)}</p>
      <div className="detail-grid">
        <div><span>机构</span><b>{blank(current.organization)}</b></div>
        <div><span>平台 / 形式</span><b>{blank(current.platform)} · {blank(current.content_type)}</b></div>
        <div><span>主题</span><b>{blank(current.topic)}</b></div>
        <div><span>发布时间</span><b>{date(current.publish_time)}</b></div>
        <div><span>采集日期</span><b>{date(current.collected_at)}</b></div>
        <div><span>数据状态</span><b>{statusDetail(current.data_status)}</b></div>
      </div>
      <div className="case-metrics">
        <div><span>播放</span><b>{blank(current.views)}</b></div>
        <div><span>阅读</span><b>{blank(current.reads)}</b></div>
        <div><span>点赞</span><b>{blank(current.likes)}</b></div>
        <div><span>评论</span><b>{blank(current.comments)}</b></div>
        <div><span>分享</span><b>{blank(current.shares)}</b></div>
      </div>
      {current.features && <p className="muted">传播特征：{current.features}</p>}
      {current.reference_value && <p className="muted">参考价值：{current.reference_value}</p>}
      {current.source_url ? <a className="text-link" href={current.source_url} target="_blank" rel="noreferrer">打开原文链接 →</a> : <p className="muted">无公开原文链接。</p>}
    </Panel>}
  </>;
}

function Topics({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  const caseById = new Map(data.cases.map(c => [c.case_id, c]));
  const evidence = (ids: string[]) => ids.map(id => {
    const item = caseById.get(id);
    return item ? `${id}《${item.title}》` : id;
  }).join('；') || '暂无数据';
  return <>
    <Header title="AI 分析与选题" subtitle={isReal ? '李彦颜 V0.2 离线最小验证输出（3 条）；证据与局限待张红复核，review_status 均为 pending。' : '仅展示结构化选题样例；真实分析由接口负责人交接。'} action={<SourceBadge />} />
    {data.topics.length ? data.topics.map(t => <Panel key={t.topic_id} title={t.topic_title} extra={<><span className="small-tag">审核：{t.review_status}</span> <span className="small-tag">{statusText(t.data_status)}</span></>}>
      <div className="detail-grid">
        <div><span>推荐依据</span><b>{blank(t.recommendation_reason)}</b></div>
        <div><span>推荐平台</span><b>{t.recommended_platforms?.join('、') || '暂无数据'}</b></div>
        <div><span>参考案例</span><b>{evidence(t.evidence_case_ids)}</b></div>
        <div><span>建议形式</span><b>{blank(t.suggested_format)}</b></div>
        <div><span>验证指标</span><b>{t.validation_metrics?.join('、') || '暂无数据'}</b></div>
        <div><span>局限</span><b>{blank(t.limitations)}</b></div>
      </div>
      <p className="muted">目标受众：契约 V0.2 未定义该字段，待接口负责人确认；AI 输出需人工审核后才可作为正式选题。</p>
    </Panel>) : <Panel title="选题建议"><Empty text={isReal ? '真实数据首轮未含 Topic 记录。' : '暂无选题'} /></Panel>}
  </>;
}

function Analytics({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  return <>
    <Header title="传播效果分析" subtitle={isReal ? '真实数据首轮未含 Metric 记录；接入授权指标后展示同平台比较。' : '按原始指标展示基础分析；暂无真实归因时不计算月捐转化。'} action={<SourceBadge />} />
    <div className="notice">{isReal ? '真实快照未导入传播指标；页面保留原始口径展示区，不计算月捐转化。' : '播放、阅读与互动指标分别展示。所有当前数值仅用于页面验证。'}</div>
    <Panel title="内容指标">{data.metrics.length ? <div className="table-wrap"><table><thead><tr><th>内容 ID</th><th>采集日期</th><th>播放</th><th>阅读</th><th>点赞</th><th>评论</th><th>转发</th></tr></thead><tbody>{data.metrics.map(m => <tr key={m.metric_id}><td>{m.post_id}</td><td>{date(m.collected_at)}</td><td>{blank(m.views)}</td><td>{blank(m.reads)}</td><td>{blank(m.likes)}</td><td>{blank(m.comments)}</td><td>{blank(m.shares)}</td></tr>)}</tbody></table></div> : <Empty text={isReal ? '真实数据首轮未含 Metric 记录。' : '暂无传播数据'} />}</Panel>
    <Panel title="单条内容原始指标图">
      {data.metrics.length ? <>{data.metrics.map(m => <div key={m.metric_id} className="chart-group"><div className="muted">{m.post_id} · {date(m.collected_at)}</div>{([['播放', m.views], ['阅读', m.reads], ['点赞', m.likes], ['评论', m.comments], ['转发', m.shares]] as [string, number | null | undefined][]).map(([label, value]) => <div className="chart-row" key={label}><span>{label}</span><div className="chart-track"><div className="chart-bar" style={{ width: value == null ? '0%' : `${Math.min(100, Math.max(5, value / Math.max(1, ...[m.views, m.reads, m.likes, m.comments, m.shares].filter((n): n is number => n != null)) * 100))}%` }} /></div><b>{blank(value)}</b></div>)}</div>)}<p className="muted">仅展示单条内容的原始量级，不作跨平台比较。</p></> : <Empty text={isReal ? '尚无指标记录，暂不生成图表。' : '暂无可视化数据'} />}
    </Panel>
    <Panel title="趋势与渠道比较"><Empty text={isReal ? '真实数据首轮未含 Metric / Post 记录，不足以形成同平台趋势。' : '样例不足以形成同平台跨期趋势；接入获准数据后展示。'} /></Panel>
  </>;
}

export default function App() {
  const { user, logout } = useAuth();
  const [data, setData] = useState<ContractData | null>(null);
  const [error, setError] = useState('');
  const [source, setSource] = useState<DataSource>(readInitialSource);
  const route = useLocation();
  const meta = DATA_SOURCE_META[source];

  useEffect(() => {
    let active = true;
    setError('');
    setData(null);
    try { window.localStorage.setItem(SOURCE_STORAGE_KEY, source); } catch { /* 本地存储不可用时仅影响记忆，不影响演示 */ }
    loadData(source)
      .then(next => { if (active) setData(next); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : '数据读取失败'); });
    return () => { active = false; };
  }, [source]);

  const save = (channels: Channel[]) => {
    saveChannels(channels);
    setData(current => current ? { ...current, channels } : current);
  };
  const label = nav.find(([path]) => path === route.pathname)?.[1] ?? '运营总览';

  return <SourceContext.Provider value={{ source, setSource }}>
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><img src="/assets/qizhi-logo.png" alt="齐志社工中心标志" /><span className="brand-subtitle">AI 运营工作台</span></div>
        <div className="nav-caption">工作空间</div>
        <nav aria-label="主导航">{nav.map(([path, title, number]) => <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}><span>{number}</span>{title}</NavLink>)}</nav>
        <div className="sidebar-foot">{!user.development && <><span>{user.email}</span><button type="button" className="logout-button" onClick={logout}>退出登录</button><br /></>}{meta.foot}</div>
      </aside>
      <main className="main">
        <div className="topbar"><span>工作台 / {label}</span><span className="topbar-right">{meta.topbar}</span></div>
        <div className="content">
          {error ? <div className="error" role="alert">数据读取失败：{error}</div> : !data ? <div className="loading">{meta.loading}</div> : source === 'real' ? <Routes>
            <Route path="/" element={<OverviewV1 />} />
            <Route path="/accounts" element={<AccountManager />} />
            <Route path="/imports" element={<ImportsV1 />} />
            <Route path="/calendar" element={<CalendarV1 />} />
            <Route path="/cases" element={<CasesV1 />} />
            <Route path="/topics" element={<AiV1 />} />
            <Route path="/analytics" element={<AnalyticsV1 />} />
            <Route path="/donations" element={<DonationsV1 />} />
            <Route path="/reports" element={<ReportsV1 />} />
            <Route path="/settings/model" element={<ModelSettings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes> : <Routes>
            <Route path="/" element={<Overview data={data} />} />
            <Route path="/accounts" element={<Accounts data={data} onSave={save} />} />
            <Route path="/imports" element={<Navigate to="/" replace />} />
            <Route path="/calendar" element={<Calendar data={data} />} />
            <Route path="/cases" element={<Cases data={data} />} />
            <Route path="/topics" element={<Topics data={data} />} />
            <Route path="/analytics" element={<Analytics data={data} />} />
            <Route path="/donations" element={<Navigate to="/" replace />} />
            <Route path="/reports" element={<Navigate to="/" replace />} />
            <Route path="/settings/model" element={<ModelSettings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>}
        </div>
      </main>
    </div>
  </SourceContext.Provider>;
}

