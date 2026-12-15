/**
 * 数据看板：借鉴抖音创作者中心“数据总览 + 作品数据”。
 * A5 账号周看板 · A2/A3 单条作品复盘卡（24h / 7d）· A4 同账号基线 · 渠道月捐转化。
 * 只在单一账号内比较；跨账号、跨平台不相加。
 */
import { useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useExtension, useSource, Header, Panel, Stat, SourceBadge, ProposalBadge, PendingContract, Empty, blank, date } from '../ui';
import type { PageProps } from '../ui';
import type { MetricWindow, PostWindowMetric } from '../types/extension';
import { compareToBaseline, donationConversion, fmtDelta, fmtNum, fmtPct, weekSummary, windowOf, BASELINE_MIN_POSTS, isNum } from '../services/analytics';
import type { BaselineResult } from '../services/analytics';

const LEVEL_TEXT: Record<BaselineResult['level'], string> = { above: '高于基线', near: '接近基线', below: '低于基线', insufficient: '样本不足', unknown: '暂无数据' };

function BaselineTag({ r }: { r: BaselineResult }) {
  const title = r.level === 'insufficient' ? `同账号仅 ${r.sample} 条可比作品，需至少 ${BASELINE_MIN_POSTS - 1} 条` : r.baseline !== null ? `基线（同账号其他 ${r.sample} 条中位数）：${fmtNum(r.baseline, 2)}` : '';
  return <span className={`level-tag level-${r.level}`} title={title}>{LEVEL_TEXT[r.level]}{r.ratio !== null ? ` ×${r.ratio.toFixed(2)}` : ''}</span>;
}

function TrafficBar({ m }: { m: PostWindowMetric }) {
  if (!m.traffic_source) return <span className="muted">流量来源：暂无数据</span>;
  const entries = Object.entries(m.traffic_source).filter(([, v]) => isNum(v) && v > 0);
  return <div className="traffic" aria-label="流量来源占比">
    <div className="traffic-bar">{entries.map(([k, v], i) => <span key={k} className={`traffic-seg seg-${i % 5}`} style={{ width: `${v * 100}%` }} title={`${k} ${fmtPct(v)}`} />)}</div>
    <div className="traffic-legend">{entries.map(([k, v], i) => <span key={k}><i className={`seg-${i % 5}`} />{k} {fmtPct(v)}</span>)}</div>
  </div>;
}

export default function Dashboard({ data }: PageProps) {
  const { source } = useSource();
  const { ext } = useExtension();
  const isReadOnly = source !== 'demo';
  const channelsWithData = data.channels.filter(c => ext.snapshots.some(s => s.channel_id === c.channel_id) || data.posts.some(p => p.channel_id === c.channel_id && ext.windowMetrics.some(m => m.post_id === p.post_id)));
  const [channelId, setChannelId] = useState(channelsWithData[0]?.channel_id ?? '');
  const [win, setWin] = useState<MetricWindow>('7d');
  const [openPost, setOpenPost] = useState<string | null>(null);
  const channel = data.channels.find(c => c.channel_id === channelId);
  const postChannel = useMemo(() => new Map(data.posts.map(p => [p.post_id, p.channel_id])), [data.posts]);
  const posts = data.posts.filter(p => p.channel_id === channelId && ext.windowMetrics.some(m => m.post_id === p.post_id)).sort((a, b) => (b.publish_time ?? '').localeCompare(a.publish_time ?? ''));
  const week = weekSummary(ext.snapshots, channelId);
  const conversion = donationConversion(ext.donations, ext.snapshots, channelId);
  const reviewOf = (postId: string) => ext.reviews.find(r => r.post_id === postId);

  return <>
    <Header title="数据看板" subtitle="参考抖音创作者中心的数据总览与作品数据：按账号看本周变化、单条作品 24 小时 / 7 天表现，以及与本账号历史的对比。" action={<><ProposalBadge /><SourceBadge /></>} />
    <div className="notice">只在同一账号内比较。播放、互动保持平台原口径，不跨账号或跨平台相加；“破圈”优先看非粉丝观看占比、推荐流量占比和粉丝净增。月捐转化只用机构月捐工具按渠道专属入口统计的人数，不从互动推断。</div>
    {isReadOnly || !channelsWithData.length ? <Panel title="账号数据"><PendingContract what="账号周快照与作品窗口指标" /></Panel> : <>
      <div className="filters dash-filters">
        <label>账号<select value={channelId} onChange={e => { setChannelId(e.target.value); setOpenPost(null); }}>{channelsWithData.map(c => <option key={c.channel_id} value={c.channel_id}>{c.platform} · {c.account_name}</option>)}</select></label>
        <label>观察窗口<select value={win} onChange={e => setWin(e.target.value as MetricWindow)}><option value="24h">发布后 24 小时</option><option value="7d">发布后 7 天</option></select></label>
        <NavLink className="secondary button-link" to="/import">导入新数据 →</NavLink>
      </div>

      <Panel title={`本周概况 · ${channel?.account_name ?? ''}`} extra={<span className="muted">{week.current ? `${date(week.current.period_start)} 至 ${date(week.current.period_end)} · 采集 ${date(week.current.collected_at)}` : '暂无快照'}</span>}>
        {week.current ? <div className="stats">
          <Stat label="粉丝总数" value={fmtNum(week.current.followers)} note={`本周净增 ${fmtDelta(week.current.followers_net)}（上周 ${fmtDelta(week.previous?.followers_net)}）`} />
          <Stat label="本周发布" value={fmtNum(week.current.posts_count)} note={`较上周 ${fmtDelta(week.delta.posts_count)}`} />
          <Stat label="本周播放" value={fmtNum(week.current.views_total)} note={`较上周 ${fmtDelta(week.delta.views_total)}`} />
          <Stat label="主页访问" value={fmtNum(week.current.profile_visits)} note={week.delta.profile_visits === null ? '本周或上周缺数据' : `较上周 ${fmtDelta(week.delta.profile_visits)}`} />
        </div> : <Empty text="该账号暂无周快照。" />}
      </Panel>

      <Panel title="作品复盘" extra={<span className="muted">共 {posts.length} 条 · 基线 = 同账号其他作品同窗口中位数，±20% 内为“接近”</span>}>
        {posts.length ? <div className="table-wrap"><table className="review-table"><thead><tr><th>作品</th><th>播放</th><th>完播率</th><th>非粉丝占比</th><th>粉丝净增</th><th>互动（赞 / 评 / 转 / 藏）</th><th>复盘</th></tr></thead><tbody>
          {posts.map(p => {
            const m = windowOf(ext.windowMetrics, p.post_id, win);
            if (!m) return <tr key={p.post_id}><td><b>{p.title}</b><small>{date(p.publish_time)}</small></td><td colSpan={6} className="muted">该窗口暂无数据</td></tr>;
            const bView = compareToBaseline(m, ext.windowMetrics, postChannel, 'views');
            const bDone = compareToBaseline(m, ext.windowMetrics, postChannel, 'completion_rate');
            const bNon = compareToBaseline(m, ext.windowMetrics, postChannel, 'non_follower_ratio');
            const review = reviewOf(p.post_id);
            const open = openPost === p.post_id;
            return [<tr key={p.post_id} className={open ? 'row-open' : ''}>
              <td><button className="link-button title-button" onClick={() => setOpenPost(open ? null : p.post_id)} aria-expanded={open}><b>{p.title}</b></button><small>{date(p.publish_time)} · {blank(p.topic)}</small></td>
              <td>{fmtNum(m.views)}<BaselineTag r={bView} /></td>
              <td>{fmtPct(m.completion_rate)}<BaselineTag r={bDone} /></td>
              <td>{fmtPct(m.non_follower_ratio)}<BaselineTag r={bNon} /></td>
              <td>{fmtDelta(m.followers_gained)}</td>
              <td>{fmtNum(m.likes)} / {fmtNum(m.comments)} / {fmtNum(m.shares)} / {fmtNum(m.saves)}</td>
              <td>{review ? <span className="small-tag">已复盘</span> : <span className="muted">待复盘</span>}</td>
            </tr>, open && <tr key={`${p.post_id}-card`} className="card-row"><td colSpan={7}>
              <div className="review-card">
                <div className="review-windows">{(['24h', '7d'] as MetricWindow[]).map(w => { const x = windowOf(ext.windowMetrics, p.post_id, w); return <div key={w} className="review-window"><h3>{w === '24h' ? '发布后 24 小时' : '发布后 7 天'}</h3>{x ? <>
                  <dl><dt>播放</dt><dd>{fmtNum(x.views)}</dd><dt>完播率</dt><dd>{fmtPct(x.completion_rate)}</dd><dt>平均播放时长</dt><dd>{isNum(x.avg_watch_seconds) ? `${x.avg_watch_seconds} 秒` : '暂无数据'}</dd><dt>主页访问</dt><dd>{fmtNum(x.profile_visits)}</dd><dt>粉丝净增</dt><dd>{fmtDelta(x.followers_gained)}</dd><dt>采集日期</dt><dd>{date(x.collected_at)}</dd></dl>
                  <TrafficBar m={x} /></> : <p className="muted">暂无数据</p>}</div>; })}</div>
                <div className="review-note"><h3>复盘结论</h3>{review ? <><p>{review.review_note}</p><small className="muted">{review.reviewer_role} · {date(review.reviewed_at)}</small></> : <p className="muted">尚未填写。建议写一句：这条作品相对基线的表现、可能原因、下次要改的一点。</p>}
                  <p className="muted">数据来源：导入批次 {blank(m.import_batch_id)} · {m.data_status === 'demo' ? 'DEMO 虚构数据' : m.data_status}</p></div>
              </div>
            </td></tr>];
          })}
        </tbody></table></div> : <Empty text="该账号暂无作品窗口指标。" />}
      </Panel>

      <Panel title="渠道月捐转化" extra={<span className="muted">数据来源：机构月捐管理工具 · 渠道专属官方入口</span>}>
        {conversion.length ? <>
          <div className="table-wrap"><table><thead><tr><th>周期</th><th>专属入口</th><th>新增月捐人数</th><th>本周播放</th><th>每千次播放新增月捐</th><th>主页访问 → 月捐</th></tr></thead><tbody>
            {conversion.map(r => <tr key={r.period_start}><td>{date(r.period_start)} 至 {date(r.period_end)}</td><td>{r.entry_point}</td><td>{fmtNum(r.new_monthly_donors)}</td><td>{fmtNum(r.views_total)}</td><td>{isNum(r.per_thousand_views) ? r.per_thousand_views.toFixed(2) : '暂无数据'}</td><td>{fmtPct(r.per_profile_visit, 1)}</td></tr>)}
          </tbody></table></div>
          <p className="muted">转化率 = 该渠道专属入口在同一周期的新增月捐人数 ÷ 同期播放（或主页访问）。只说明“这个入口在这一周带来了多少人”，不能归因到某一条作品；任一端缺数据时不计算。来源：{conversion[0].source_system}。</p>
        </> : <Empty text="暂无渠道月捐记录。需机构为该账号设置专属官方月捐入口，并由月捐管理工具按周导出新增人数；在此之前不计算转化率。" />}
      </Panel>
    </>}
  </>;
}
