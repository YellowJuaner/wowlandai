import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Route, Routes, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { DATA_SOURCE_META, loadData, saveChannels } from './services/data';
import type { DataSource } from './services/data';
import type { Channel, ContractData } from './types/contract';
import type { ExtensionData, PlanReview, TopicValidation } from './types/extension';
import { DEMO_EXT_POSTS, loadExtension, savePlanReviews, saveTopicValidations } from './services/extension';
import { SourceContext, ExtensionContext, useSource, SourceBadge, Header, Panel, Empty, Stat, blank, date } from './ui';
import { generateTopic, generateReport, getPlatformPermissions, listTopics, listReports, reviewTopic, reviewReport, type GeneratedTopic, type GeneratedReport, type PlatformKey, type PlatformPermission } from './services/ai';
import { GenerationHistory } from './pages/GenerationHistory';
import { formatApiError } from './services/apiResponse';
const levels = {low:'低', medium:'中', high:'高'};
import Dashboard from './pages/Dashboard';
import ImportCenter from './pages/ImportCenter';
import Workflow from './pages/Workflow';
import Settings from './pages/Settings';

const nav = [
  ['/', '运营总览', '01'], ['/dashboard', '数据看板', '02'], ['/accounts', '账号管理', '03'], ['/calendar', '运营日历', '04'],
  ['/cases', '公益案例库', '05'], ['/topics', 'AI 分析与选题', '06'], ['/workflow', '发布与验证', '07'],
  ['/analytics', '传播效果分析', '08'], ['/import', '数据导入', '09'], ['/settings', '系统配置', '10'],
];

const SOURCE_STORAGE_KEY = 'qizhi-data-source-v02';

const statusText = (value?: string | null) => value === 'demo' ? 'DEMO' : value === 'public' ? '公开' : value === 'authorized' ? '获准' : '未标注';
const statusDetail = (value?: string | null) => value === 'demo' ? 'DEMO 演示' : value === 'public' ? '公开信息' : value === 'authorized' ? '获准数据' : '未标注';
const LOGO_SRC = `${import.meta.env.BASE_URL}assets/qizhi-logo.png`;

const PLATFORM_OPTIONS: { key: PlatformKey; name: string }[] = [
  { key: 'website', name: '官方网站' }, { key: 'app', name: '手机 APP' }, { key: 'wechatMini', name: '微信小程序' },
  { key: 'wechatService', name: '微信公众号（服务号）' }, { key: 'wechatSubscription', name: '微信公众号（订阅号）' },
  { key: 'wechatVideo', name: '微信视频号' }, { key: 'douyin', name: '抖音' }, { key: 'bilibili', name: '哔哩哔哩' },
  { key: 'xiaohongshu', name: '小红书' }, { key: 'weibo', name: '微博' }, { key: 'baidu', name: '百度' },
  { key: 'nanfang', name: '南方+' }, { key: 'toutiao', name: '今日头条' }, { key: 'netease', name: '网易号' }, { key: 'sohu', name: '搜狐号' },
];
const PLATFORM_ALIASES: Record<string, PlatformKey> = Object.fromEntries([
  ...PLATFORM_OPTIONS.flatMap(item => [[item.name, item.key], [item.name.replace(/[（）]/g, ''), item.key]]),
  ['微信公众号', 'wechatService'], ['公众号', 'wechatService'], ['B站', 'bilibili'], ['百度号', 'baidu'], ['百家号', 'baidu'],
]) as Record<string, PlatformKey>;
function platformKeyForName(name: string | undefined) { return name ? PLATFORM_ALIASES[name] : undefined; }
function platformPermissionAllowed(permissions: Partial<Record<PlatformKey, PlatformPermission>>, name: string | undefined, action: keyof PlatformPermission) {
  const key = platformKeyForName(name);
  return !key || permissions[key]?.[action] !== false;
}
function usePlatformPermissions() {
  const [permissions, setPermissions] = useState<Partial<Record<PlatformKey, PlatformPermission>>>({});
  useEffect(() => { let active = true; void getPlatformPermissions().then(result => { if (active) setPermissions(result.permissions); }).catch(() => undefined); return () => { active = false; }; }, []);
  return permissions;
}

/** 台账核实情况：activity_status 为“待核实”或缺公开主页链接的账号需要郭宇补齐。 */
const needsCheck = (c: Channel) => c.activity_status === '待核实';
const missingUrl = (c: Channel) => !c.profile_url;
function verifySummary(channels: Channel[]) {
  return { total: channels.length, pending: channels.filter(needsCheck).length, noUrl: channels.filter(missingUrl).length };
}

/** 从案例 features 中的“发布账号：名称（属性）”读出账号属性，用于筛选；读不到时为“未标注”。 */
function accountType(features: string | null | undefined): string {
  const attr = features?.match(/发布账号：[^（(]*[（(]([^）)]*)[）)]/)?.[1] ?? '';
  if (!attr) return '未标注';
  if (attr.includes('第三方')) return attr.includes('媒体') ? '第三方媒体' : attr.includes('企业') ? '第三方企业' : '第三方个人';
  if (attr.includes('官方')) return '机构官方';
  if (attr.includes('项目')) return '官方项目';
  return '其他认证';
}

/** 预置公益节点，仅作排期参考；年度清单待机构确认。月份从 1 开始。 */
const CAUSE_EVENTS: { month: number; start: number; end: number; name: string }[] = [
  { month: 4, start: 23, end: 23, name: '世界读书日' },
  { month: 6, start: 1, end: 1, name: '六一儿童节' },
  { month: 9, start: 5, end: 5, name: '中华慈善日' },
  { month: 9, start: 7, end: 9, name: '99 公益日' },
  { month: 12, start: 5, end: 5, name: '国际志愿者日' },
];
const pad = (n: number) => String(n).padStart(2, '0');

function readInitialSource(): DataSource {
  if (typeof window === 'undefined') return 'demo';
  try {
    const saved = window.localStorage.getItem(SOURCE_STORAGE_KEY);
    return saved === 'real' || saved === 'institution' ? saved : 'demo';
  } catch {
    return 'demo';
  }
}

function Overview({ data }: { data: ContractData }) {
  const { source } = useSource();
  const meta = DATA_SOURCE_META[source];
  const isReal = source === 'real';
  const recent = [...data.posts].sort((a, b) => (b.publish_time ?? '').localeCompare(a.publish_time ?? '')).slice(0, 5);
  const knownViews = data.metrics.filter(m => m.views !== null && m.views !== undefined);
  return <>
    <Header title="运营总览" subtitle={source === 'institution' ? '查看已导入的机构账号、内容、案例与指标。' : isReal ? '只读查看公开账号台账与案例；内容、计划与传播指标尚未导入。' : '集中查看账号、近期内容与待办。当前仅展示契约样例。'} action={<SourceBadge />} />
    <div className="notice">{meta.note}</div>
    {source === 'institution' ? <div className="stats">
      {['账号','内容','案例','指标'].map((label,i) => <Stat key={label} label={'机构'+label} value={[data.channels,data.posts,data.cases,data.metrics][i].length} note="已入库记录" />)}
    </div> : isReal ? <div className="stats">
      <Stat label="公开账号" value={data.channels.length} note={`待核实 ${verifySummary(data.channels).pending} · 缺主页链接 ${verifySummary(data.channels).noUrl}`} />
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
  const readOnly = source === 'real' || source === 'institution';
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('');
  const [status, setStatus] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [selected, setSelected] = useState<Channel | null>(null);
  const [editing, setEditing] = useState<Channel | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [error, setError] = useState('');
  const platforms = [...new Set(data.channels.map(c => c.platform))];
  const summary = verifySummary(data.channels);
  const filtered = data.channels.filter(c => (!onlyIssues || needsCheck(c) || missingUrl(c)) && (!platform || c.platform === platform) && (!status || (c.activity_status ?? '') === status) && (!query || `${c.account_name} ${c.platform}`.toLowerCase().includes(query.trim().toLowerCase())));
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
    <Header title="账号管理" subtitle={source === 'institution' ? '机构账号由数据导入页维护，本页只读。' : readOnly ? '只读查看 15 个公开账号台账；真实数据不在浏览器内修改。' : '维护平台账号台账；本地新增和编辑记录均标记为演示数据。'} action={<>{readOnly && <span className="small-tag">只读</span>}<SourceBadge />{!readOnly && <button className="primary" onClick={() => { open(null); (document.getElementById('account-dialog') as HTMLDialogElement).showModal(); }}>＋ 新增账号</button>}</>} />
    <div className="notice">{source === 'institution' ? '导入账号仅用于分析，不表示平台接口已授权。' : readOnly ? '公开台账只读：数据状态为 public，账号更新时间与平台授权状态待确认；本页不会写入真实数据。' : '台账不代表已授权平台账号或已接入 API。页面修改仅保存在当前浏览器。'}</div>
    <div className="verify-bar" aria-label="台账核实情况">
      <span>台账核实：</span>
      <b>已核实 {summary.total - summary.pending}</b>
      <b className={summary.pending ? 'warn' : ''}>待核实 {summary.pending}</b>
      <b className={summary.noUrl ? 'warn' : ''}>缺主页链接 {summary.noUrl}</b>
      <label className="check"><input type="checkbox" checked={onlyIssues} onChange={e => setOnlyIssues(e.target.checked)} />只看需补齐</label>
    </div>
    <Panel title="账号列表" extra={<span className="muted">共 {filtered.length} 条</span>}>
      <div className="filters">
        <label>搜索账号<input value={query} onChange={e => setQuery(e.target.value)} placeholder="输入账号名称或平台" /></label>
        <label>平台筛选<select value={platform} onChange={e => setPlatform(e.target.value)}><option value="">全部平台</option>{platforms.map(p => <option key={p}>{p}</option>)}</select></label>
        <label>运营状态<select value={status} onChange={e => setStatus(e.target.value)}><option value="">全部状态</option>{[...new Set(data.channels.map(c => c.activity_status).filter((x): x is string => Boolean(x)))].map(s => <option key={s}>{s}</option>)}</select></label>
        <button className="secondary" onClick={() => { setQuery(''); setPlatform(''); setStatus(''); setOnlyIssues(false); }}>清除筛选</button>
      </div>
      {filtered.length ? <div className="table-wrap"><table><thead><tr><th>平台 / 账号</th><th>内容类型</th><th>运营状态</th><th>可得指标</th><th>来源</th><th>操作</th></tr></thead><tbody>{filtered.map(c => <tr key={c.channel_id}><td><b>{c.account_name}</b><small>{c.platform}{missingUrl(c) && <span className="warn-tag">缺主页链接</span>}</small></td><td>{blank(c.content_type)}</td><td>{blank(c.activity_status)}</td><td>{blank(c.available_metrics)}</td><td><span className="small-tag">{statusText(c.data_status)}</span></td><td><button className="link-button" onClick={() => setSelected(c)}>详情</button>{!readOnly && <button className="link-button" onClick={() => { open(c); (document.getElementById('account-dialog') as HTMLDialogElement).showModal(); }}>编辑</button>}</td></tr>)}</tbody></table></div> : <Empty text={readOnly ? '没有符合条件的公开账号。' : '没有符合条件的账号；可调整筛选或新增演示账号。'} />}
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

function MonthView({ data }: { data: ContractData }) {
  const firstPlan = [...data.plans].map(p => p.scheduled_at).filter((x): x is string => Boolean(x)).sort()[0];
  const today = new Date();
  const [cursor, setCursor] = useState(() => {
    const base = firstPlan ? new Date(`${firstPlan.slice(0, 10)}T00:00:00`) : today;
    return { y: base.getFullYear(), m: base.getMonth() + 1 };
  });
  const { y, m } = cursor;
  const days = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // 周一为一周第一天
  const prefix = `${y}-${pad(m)}-`;
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const move = (step: number) => setCursor(({ y: cy, m: cm }) => {
    const n = cm + step;
    return n < 1 ? { y: cy - 1, m: 12 } : n > 12 ? { y: cy + 1, m: 1 } : { y: cy, m: n };
  });
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return <Panel title={`${y} 年 ${m} 月`} extra={<div className="month-nav">
    <button className="secondary" onClick={() => move(-1)} aria-label="上个月">‹ 上月</button>
    <button className="secondary" onClick={() => setCursor({ y: today.getFullYear(), m: today.getMonth() + 1 })}>本月</button>
    <button className="secondary" onClick={() => move(1)} aria-label="下个月">下月 ›</button>
  </div>}>
    <div className="month-grid" role="grid" aria-label={`${y} 年 ${m} 月运营日历`}>
      {['一', '二', '三', '四', '五', '六', '日'].map(d => <div key={d} className="month-head" role="columnheader">周{d}</div>)}
      {cells.map((day, i) => {
        if (day === null) return <div key={`b${i}`} className="month-cell blank" />;
        const key = `${prefix}${pad(day)}`;
        const plans = data.plans.filter(p => p.scheduled_at?.slice(0, 10) === key);
        const events = CAUSE_EVENTS.filter(e => e.month === m && day >= e.start && day <= e.end);
        return <div key={key} className={`month-cell${key === todayKey ? ' today' : ''}`} role="gridcell">
          <span className="month-day">{day}</span>
          {events.map(e => <span key={e.name} className="cause-event">{e.name}</span>)}
          {plans.map(p => <span key={p.plan_id} className="plan-chip" title={`${p.plan_title} · ${blank(p.status)}`}>{p.plan_title}</span>)}
        </div>;
      })}
    </div>
    <p className="muted">橙色为预置公益节点（世界读书日、六一、中华慈善日、99 公益日、国际志愿者日），仅作排期参考，年度清单待机构确认；蓝色为运营计划。</p>
  </Panel>;
}

function Calendar({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  return <>
    <Header title="运营日历" subtitle={isReal ? '真实数据首轮未含 Plan 记录；月视图仅显示预置公益节点。' : '按月查看计划与公益节点；下方为计划列表。'} action={<SourceBadge />} />
    <MonthView data={data} />
    <Panel title="计划记录">{data.plans.length ? <div className="rows">{data.plans.map(p => <div className="row" key={p.plan_id}><span className="date-box">{date(p.scheduled_at)}</span><div className="row-main"><b>{p.plan_title}</b><small>{blank(data.channels.find(c => c.channel_id === p.channel_id)?.account_name)} · 负责人：{blank(p.owner_role)}</small></div><span className="small-tag">{blank(p.status)}</span></div>)}</div> : <Empty text={isReal ? '真实数据首轮未含 Plan 记录。' : '暂无计划记录'} />}</Panel>
  </>;
}

function Cases({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  const [params, setParams] = useSearchParams();
  const selected = params.get('case');
  const setSelected = (id: string | null) => setParams(id ? { case: id } : {}, { replace: false });
  const [org, setOrg] = useState('');
  const [acct, setAcct] = useState('');
  const [sort, setSort] = useState<'default' | 'comments' | 'date'>('default');
  const detailRef = useRef<HTMLDivElement>(null);
  const citedBy = (id: string) => data.topics.filter(t => t.evidence_case_ids.includes(id));
  const current = data.cases.find(c => c.case_id === selected);
  useEffect(() => { if (current) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [current]);
  const orgs = [...new Set(data.cases.map(c => c.organization).filter((x): x is string => Boolean(x)))];
  const accts = [...new Set(data.cases.map(c => accountType(c.features)))];
  const list = data.cases.filter(c => (!org || c.organization === org) && (!acct || accountType(c.features) === acct));
  // 评论数排序只在单一机构内启用，避免跨账号比较绝对数；未知值排在最后。
  const sorted = sort === 'comments' && org
    ? [...list].sort((a, b) => (b.comments ?? -1) - (a.comments ?? -1))
    : sort === 'date' ? [...list].sort((a, b) => (b.publish_time ?? '').localeCompare(a.publish_time ?? '')) : list;
  return <>
    <Header title="公益案例库" subtitle={source === 'institution' ? '核实状态由机构提供，请结合来源复核。' : isReal ? '15 条公开抖音案例，均保留来源链接与采集日期；指标为页面可见值。' : '案例列表和详情布局；真实案例由研究负责人后续提供。'} action={<SourceBadge />} />
    <Panel title="参考案例" extra={<span className="muted">共 {sorted.length} 条</span>}>
      <div className="filters">
        <label>机构<select value={org} onChange={e => setOrg(e.target.value)}><option value="">全部机构</option>{orgs.map(o => <option key={o}>{o}</option>)}</select></label>
        <label>发布账号属性<select value={acct} onChange={e => setAcct(e.target.value)}><option value="">全部属性</option>{accts.map(a => <option key={a}>{a}</option>)}</select></label>
        <label>排序<select value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="default">默认（案例编号）</option><option value="date">发布时间（新→旧）</option><option value="comments" disabled={!org}>评论数（需先选机构）</option></select></label>
        <button className="secondary" onClick={() => { setOrg(''); setAcct(''); setSort('default'); }}>清除筛选</button>
      </div>
      {sort === 'comments' && !org && <p className="muted">评论数排序仅在选定单一机构后生效，不跨账号比较。</p>}
      {sorted.length ? <div className="rows">{sorted.map(c => <button className={`row row-button${c.case_id === selected ? ' row-active' : ''}`} key={c.case_id} onClick={() => setSelected(c.case_id)}><span className="platform-mark">{c.case_id}</span><span className="row-main"><b>{c.title}</b><small>{source === 'institution' ? [c.source, c.verified ? '已核实' : '待核实'].join(' · ') : [c.organization, accountType(c.features)].join(' · ')} · {blank(c.topic)} · 评论 {blank(c.comments)}</small></span><span className="small-tag">{statusText(c.data_status)}</span><span className="text-link">查看详情 →</span></button>)}</div> : <Empty text="没有符合条件的案例" />}
    </Panel>
    {selected && !current && <div className="error" role="alert">未找到案例 {selected}，可能不属于当前数据源。</div>}
    {current && <div ref={detailRef}><Panel title={`案例详情 · ${current.case_id}`} extra={<button className="link-button" onClick={() => setSelected(null)}>关闭</button>}>
      <p>{blank(current.summary)}</p>
      <div className="detail-grid">
        <div><span>机构</span><b>{blank(current.organization)}</b></div>
        {source === 'institution' && <div><span>来源 / 核实状态</span><b>{current.source} · {current.verified ? '已核实' : '待核实'}</b></div>}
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
      {citedBy(current.case_id).length > 0 && <p className="muted">被以下选题引用：{citedBy(current.case_id).map(t => <NavLink key={t.topic_id} className="text-link evidence-link" to="/topics">{t.topic_title}</NavLink>)}</p>}
    </Panel></div>}
  </>;
}

function Topics({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  const platformPermissions = usePlatformPermissions();

  const [platform, setPlatform] = useState('抖音');
  const [requirement, setRequirement] = useState('');

  const platformOptions = useMemo(() => [...new Set([...PLATFORM_OPTIONS.map(item => item.name), ...data.channels.map(c => c.platform)])].filter(item => platformPermissionAllowed(platformPermissions, item, 'topic')), [data.channels, platformPermissions]);
  useEffect(() => { if (platformOptions.length && !platformOptions.includes(platform)) setPlatform(platformOptions[0]); }, [platform, platformOptions]);
  const canGenerateTopic = platformOptions.includes(platform) && platformPermissionAllowed(platformPermissions, platform, 'topic');

  const caseById = new Map(data.cases.map(c => [c.case_id, c]));
  const evidence = (ids: string[]) => ids.length ? <span className="evidence-list">{ids.map(id => {
    const item = caseById.get(id);
    return item
      ? <NavLink key={id} className="text-link evidence-link" to={`/cases?case=${encodeURIComponent(id)}`} title={item.title}>{id}《{item.title.length > 18 ? `${item.title.slice(0, 18)}…` : item.title}》</NavLink>
      : <span key={id} className="warn-tag">{id}（案例库中不存在）</span>;
  })}</span> : '暂无数据';
  return <>
    <Header title="AI 分析与选题" subtitle={isReal ? '公开快照与新生成结果均需人工复核。' : '可使用 Mock 或后端配置的 OpenAI 兼容模型生成。'} action={<SourceBadge />} />
    <GenerationHistory<GeneratedTopic> title="生成公益选题" list={listTopics} review={reviewTopic} form={(busy, run) => <>
      <div className="filters">
        <label>平台<select disabled={busy || !platformOptions.length} value={platform} onChange={e=>setPlatform(e.target.value)}>{platformOptions.map(p=><option key={p}>{p}</option>)}</select></label>
        <label>补充要求<input disabled={busy} maxLength={2000} value={requirement} onChange={e=>setRequirement(e.target.value)} placeholder="例如突出普通人可参与的行动" /></label>
        <button className="primary" disabled={busy || !canGenerateTopic} onClick={() => run(() => generateTopic({source, platforms:[platform], user_requirement:requirement}))}>生成选题</button>
      </div>
      <p className="muted">{!platformOptions.length ? '当前没有启用公益选题的平台，请先到系统配置开启权限。' : '请勿输入个人信息。选题需人工复核，审核后不会自动发布。'}</p>
    </>}>
      {t => <div className="detail-grid">
        <div><span>摘要</span><b>{t.topic_summary}</b></div>
        <div><span>目标受众 / 平台</span><b>{t.target_audience} · {t.recommended_platforms.join('、')}</b></div>
        <div><span>推荐依据</span><b>{t.recommendation_reason}</b></div>
        <div><span>证据案例</span><b>{evidence(t.evidence_case_ids)}</b></div>
        <div><span>指标引用</span><b>{t.evidence_metric_ids.join('、') || '暂无引用'}</b></div>
        <div><span>验证方法</span>{t.validation_metrics.map((m,i)=><b key={i}>{m.metric_name} {m.target_value ?? ''} · {m.measurement_method}</b>)}</div>
        <div><span>建议形式 / 开场</span><b>{t.suggested_format} · {t.suggested_hook}</b></div>
        <div><span>参与建议</span><b>{t.suggested_cta}</b></div>
        <div><span>局限 · 置信度{levels[t.confidence]}</span><b>{t.limitations.join('；')}</b></div>
      </div>}
    </GenerationHistory>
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
    </Panel>) : source === 'institution' ? null : <Panel title="选题建议"><Empty text={isReal ? '真实数据首轮未含 Topic 记录。' : '暂无选题'} /></Panel>}
  </>;
}

function Analytics({ data }: { data: ContractData }) {
  const { source } = useSource();
  const isReal = source === 'real';
  const platformPermissions = usePlatformPermissions();
  const reportChannels = useMemo(() => data.channels.filter(c => platformPermissionAllowed(platformPermissions, c.platform, 'report')), [data.channels, platformPermissions]);
  const [account,setAccount] = useState(reportChannels[0]?.channel_id || '');
  useEffect(() => { if (reportChannels.length && !reportChannels.some(c => c.channel_id === account)) setAccount(reportChannels[0].channel_id); }, [account, reportChannels]);
  const dates = data.metrics.flatMap(m => [m.period_start || m.collected_at, m.period_end || m.collected_at]).filter((d): d is string => !!d).map(d=>d.slice(0,10)).sort();
  const year = new Date().getFullYear();
  const [start,setStart] = useState(dates[0] || year + '-01-01');
  const [end,setEnd] = useState(dates.at(-1) || year + '-12-31');
  const channel = reportChannels.find(c=>c.channel_id===account);
  return <>
    <Header title="传播效果分析" subtitle={isReal ? '真实数据首轮未含 Metric 记录，AI 报告会标注数据不足。' : '保留原始指标分析，并支持生成结构化 AI 运营报告。'} action={<SourceBadge />} />
    <GenerationHistory<GeneratedReport> title="AI 辅助运营报告" list={listReports} review={reviewReport} form={(busy,run) => <>
      <div className="filters">
        <label>账号<select disabled={busy || !reportChannels.length} value={account} onChange={e=>setAccount(e.target.value)}>{reportChannels.map(c=><option key={c.channel_id} value={c.channel_id}>{c.platform} · {c.account_name}</option>)}</select></label>
        <label>开始日期<input disabled={busy} type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>结束日期<input disabled={busy} type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label>
        <button className="primary" disabled={busy || !channel || !start || !end || start > end || !platformPermissionAllowed(platformPermissions, channel?.platform, 'report')} onClick={()=>run(()=>generateReport({source,account_id:account,platform:channel?.platform,period_start:start,period_end:end}))}>生成报告</button>
      </div>
      <p className="muted">{!reportChannels.length ? '当前没有启用运营报告的平台，请先到系统配置开启权限。' : !channel ? '请先导入账号。' : !start || !end || start > end ? '请选择有效的起止日期。' : '报告按账号与周期筛选指标，生成后须人工审核。'}</p>
    </>}>
      {r => <><p>{r.executive_summary}</p><div className="detail-grid">
        <div><span>账号 / 平台</span><b>{blank(r.account_id)} · {blank(r.platform)}</b></div>
        <div><span>周期 / 数据状态</span><b>{r.period_start} 至 {r.period_end} · {{complete:'完整',partial:'部分可用',insufficient:'数据不足'}[r.data_status]}</b></div>
        {r.key_findings.map((x,i)=><div key={'f'+i}><span>{{fact:'事实',calculation:'计算',inference:'推测'}[x.type]} · 置信度{levels[x.confidence]}</span><b>{x.finding}</b><small>依据 {x.evidence_metric_ids.join('、')}</small></div>)}
        {r.anomalies.map((x,i)=><div key={'a'+i}><span>异常 · {x.metric_ids.join('、')}</span><b>{x.description}</b><small>可能原因 {x.possible_explanations.join('、') || '待核实'}</small></div>)}
        {r.recommendations.map((x,i)=><div key={'r'+i}><span>建议 · 优先级{levels[x.priority]}</span><b>{x.action} · {x.reason}</b><small>观察指标 {x.expected_metric}</small></div>)}
        <div><span>局限</span><b>{r.limitations.join('；')}</b></div>
      </div></>}
    </GenerationHistory>
    <div className="notice">{source === 'institution' ? '下表列出全部导入指标。未知值留空，不能根据互动量推断月捐增长。' : isReal ? '真实快照未导入传播指标；页面保留原始口径展示区，不计算月捐转化。' : '播放、阅读与互动指标分别展示。所有当前数值仅用于页面验证。'}</div>
    <Panel title="内容指标">{data.metrics.length ? <div className="table-wrap"><table><thead><tr><th>指标 ID</th><th>内容 ID</th><th>采集日期</th><th>播放</th><th>阅读</th><th>点赞</th><th>评论</th><th>转发</th>{source === 'institution' && <><th>周期</th><th>收藏</th><th>新增粉丝</th><th>主页访问</th><th>月捐点击</th><th>月捐转化</th></>}</tr></thead><tbody>{data.metrics.map(m => <tr key={m.metric_id}><td>{m.metric_id}</td><td>{m.post_id}</td><td>{date(m.collected_at)}</td><td>{blank(m.views)}</td><td>{blank(m.reads)}</td><td>{blank(m.likes)}</td><td>{blank(m.comments)}</td><td>{blank(m.shares)}</td>{source === 'institution' && <><td>{m.period_start} 至 {m.period_end}</td><td>{blank(m.saves)}</td><td>{blank(m.followers_gained)}</td><td>{blank(m.profile_visits)}</td><td>{blank(m.donation_clicks)}</td><td>{blank(m.donation_conversions)}</td></>}</tr>)}</tbody></table></div> : <Empty text={isReal ? '真实数据首轮未含 Metric 记录。' : '暂无传播数据'} />}</Panel>
    <Panel title="单条内容原始指标图">
      {data.metrics.length ? <>{data.metrics.map(m => <div key={m.metric_id} className="chart-group"><div className="muted">{m.post_id} · {date(m.collected_at)}</div>{([['播放', m.views], ['阅读', m.reads], ['点赞', m.likes], ['评论', m.comments], ['转发', m.shares]] as [string, number | null | undefined][]).map(([label, value]) => <div className="chart-row" key={label}><span>{label}</span><div className="chart-track"><div className="chart-bar" style={{ width: value == null ? '0%' : `${Math.min(100, Math.max(5, value / Math.max(1, ...[m.views, m.reads, m.likes, m.comments, m.shares].filter((n): n is number => n != null)) * 100))}%` }} /></div><b>{blank(value)}</b></div>)}</div>)}<p className="muted">仅展示单条内容的原始量级，不作跨平台比较。</p></> : <Empty text={isReal ? '尚无指标记录，暂不生成图表。' : '暂无可视化数据'} />}
    </Panel>
    <Panel title="趋势与渠道比较"><Empty text={source === 'institution' ? '请按同一账号和统计口径复核趋势。' : isReal ? '真实数据首轮未含 Metric / Post 记录，不足以形成同平台趋势。' : '样例不足以形成同平台跨期趋势；接入获准数据后展示。'} /></Panel>
  </>;
}

export default function App() {
  const [data, setData] = useState<ContractData | null>(null);
  const [error, setError] = useState('');
  const [source, updateSource] = useState<DataSource>(readInitialSource);
  const revision = useRef(0);
  const setSource = (next: DataSource) => {
    if (next === source) return;
    revision.current++;
    setData(null);
    setError('');
    updateSource(next);
  };
  const currentRevision = revision.current;
  const onImported = async () => {
    if (source !== 'institution' || revision.current !== currentRevision) return;
    const next = await loadData('institution');
    if (revision.current === currentRevision) setData(next);
  };
  const [ext, setExt] = useState<ExtensionData>(() => loadExtension(readInitialSource()));
  const route = useLocation();
  const meta = DATA_SOURCE_META[source];

  useEffect(() => {
    let active = true;
    setError('');
    setData(null);
    setExt(loadExtension(source));
    try { window.localStorage.setItem(SOURCE_STORAGE_KEY, source); } catch { /* 本地存储不可用时仅影响记忆，不影响演示 */ }
    loadData(source)
      .then(next => { if (active) setData(source === 'demo' ? { ...next, posts: [...next.posts, ...DEMO_EXT_POSTS.filter(p => !next.posts.some(x => x.post_id === p.post_id))] } : next); })
      .catch(e => { if (active) setError(formatApiError(e)); });
    return () => { active = false; };
  }, [source]);

  const save = (channels: Channel[]) => {
    saveChannels(channels);
    setData(current => current ? { ...current, channels } : current);
  };
  const label = nav.find(([path]) => path === route.pathname)?.[1] ?? '运营总览';
  const extValue = useMemo(() => ({
    ext,
    updatePlanReview: (review: PlanReview) => setExt(cur => {
      if (source !== 'demo') return cur;
      const planReviews = [...cur.planReviews.filter(r => r.plan_id !== review.plan_id), review];
      try { savePlanReviews(planReviews); } catch { /* 本地存储不可用时仅当前页面生效 */ }
      return { ...cur, planReviews };
    }),
    updateTopicValidation: (validation: TopicValidation) => setExt(cur => {
      if (source !== 'demo') return cur;
      const topicValidations = [...cur.topicValidations.filter(v => v.topic_id !== validation.topic_id), validation];
      try { saveTopicValidations(topicValidations); } catch { /* 同上 */ }
      return { ...cur, topicValidations };
    }),
  }), [ext, source]);

  return <SourceContext.Provider value={{ source, setSource }}><ExtensionContext.Provider value={extValue}>
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><img src={LOGO_SRC} alt="齐志社工中心标志" /><span className="brand-subtitle">AI 运营工作台</span></div>
        <div className="nav-caption">工作空间</div>
        <nav aria-label="主导航">{nav.map(([path, title, number]) => <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}><span>{number}</span>{title}</NavLink>)}</nav>
        <div className="source-switch" role="group" aria-label="数据源切换">
          <div className="source-switch-label">数据源</div>
          <button type="button" className={source === 'demo' ? 'active' : ''} aria-pressed={source === 'demo'} onClick={() => setSource('demo')}>DEMO 样例</button>
          <button type="button" className={source === 'real' ? 'active' : ''} aria-pressed={source === 'real'} onClick={() => setSource('real')}>真实公开数据 V0.2</button>
          <button type="button" className={source === 'institution' ? 'active' : ''} aria-pressed={source === 'institution'} onClick={() => setSource('institution')}>机构授权数据</button>
        </div>
        <div className="sidebar-foot">第二周原型 · 扩展层为契约建议<br />{meta.foot}</div>
      </aside>
      <main className="main">
        <div className="topbar"><span>工作台 / {label}</span><span className="topbar-right">{meta.topbar}</span></div>
        <div className="content">
          <Routes key={source}>
            <Route path="/settings" element={<Settings />} />
            {error ? <Route path="*" element={<div className="error" role="alert">数据读取失败：{error}</div>} /> : !data ? <Route path="*" element={<div className="loading">{meta.loading}</div>} /> : <>
            <Route path="/" element={<Overview data={data} />} />
            <Route path="/accounts" element={<Accounts data={data} onSave={save} />} />
            <Route path="/calendar" element={<Calendar data={data} />} />
            <Route path="/cases" element={<Cases data={data} />} />
            <Route path="/topics" element={<Topics data={data} />} />
            <Route path="/analytics" element={<Analytics data={data} />} />
            <Route path="/dashboard" element={<Dashboard data={data} />} />
            <Route path="/workflow" element={<Workflow data={data} />} />
            <Route path="/import" element={<ImportCenter data={data} onImported={onImported} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
            </>}
          </Routes>
        </div>
      </main>
    </div>
  </ExtensionContext.Provider></SourceContext.Provider>;
}
