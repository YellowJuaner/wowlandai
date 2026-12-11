/**
 * 发布与验证：A6 发布前检查清单 · A9 选题验证结论回写 · 内容创作组接口（简报导出 / 草稿导入）。
 * 闭环：选题 → 计划 → 简报交创作组 → 草稿回传 → 发布前检查 → 人工发布 → 导入数据 → 复盘 → 回写选题验证。
 */
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useExtension, useSource, Header, Panel, SourceBadge, ProposalBadge, PendingContract, Empty, blank, date } from '../ui';
import type { PageProps } from '../ui';
import type { ReviewState, ValidationResult, PlanReview } from '../types/extension';
import { CHECKLIST_ITEMS, REVIEW_STATE_LABEL, VALIDATION_LABEL, canTransition, missingRequired } from '../services/workflow';
import { buildBrief, validateDraft } from '../services/contentBridge';
import type { ContentBrief, ContentDraft } from '../services/contentBridge';
import { DEMO_EXT_POSTS } from '../services/extension';
import OperationsNotes from './OperationsNotes';
import ZhHandoff from './ZhHandoff';
const today = () => new Date().toISOString().slice(0, 10);


function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}

export default function Workflow({ data }: PageProps) {
  const { source } = useSource();
  const { ext, updatePlanReview, updateTopicValidation } = useExtension();
  const isReal = source === 'real';
  const [msg, setMsg] = useState<{ plan: string; text: string } | null>(null);
  const [briefs, setBriefs] = useState<ContentBrief[]>([]);
  const [drafts, setDrafts] = useState<ContentDraft[]>([]);
  const [draftErrors, setDraftErrors] = useState<string[]>([]);
  const allPosts = isReal ? data.posts : [...data.posts, ...DEMO_EXT_POSTS];

  const reviewOf = (planId: string): PlanReview => ext.planReviews.find(r => r.plan_id === planId) ?? { plan_id: planId, review_state: 'draft', checklist: [], reviewer_role: null, updated_at: today(), data_status: 'demo' };
  const toggle = (r: PlanReview, id: string) => updatePlanReview({ ...r, checklist: r.checklist.includes(id) ? r.checklist.filter(x => x !== id) : [...r.checklist, id], updated_at: today() });
  const move = (r: PlanReview, to: ReviewState) => {
    const check = canTransition(r.review_state, to, r.checklist);
    if (!check.ok) { setMsg({ plan: r.plan_id, text: check.reason ?? '不允许' }); return; }
    setMsg(null);
    updatePlanReview({ ...r, review_state: to, reviewer_role: to === 'approved' ? '审核人（角色待机构确认）' : r.reviewer_role, updated_at: today() });
  };
  const exportBrief = (planId: string) => {
    const plan = data.plans.find(p => p.plan_id === planId);
    const topic = data.topics.find(t => t.topic_id === plan?.topic_id);
    if (!plan || !topic) return;
    try {
    const brief = buildBrief(plan, topic, data.cases, data.channels.find(c => c.channel_id === plan.channel_id)?.platform ?? null, ext.donations.find(d => d.channel_id === plan.channel_id)?.entry_point ?? null);
    setBriefs(list => [...list.filter(b => b.brief_id !== brief.brief_id), brief]);
    downloadJson(`${brief.brief_id}.json`, brief);
    } catch (error) { setMsg({ plan: planId, text: error instanceof Error ? error.message : '无法导出简报' }); }
  };
  const onDraft = async (file: File | undefined) => {
    setDraftErrors([]);
    if (!file) return;
    try {
      const value: unknown = JSON.parse(await file.text());
      const errs = validateDraft(value, briefs);
      if (errs.length) { setDraftErrors(errs); return; }
      const d = value as ContentDraft;
      setDrafts(list => [...list.filter(x => x.draft_id !== d.draft_id), d]);
      const r = reviewOf(d.plan_id);
      if (r.review_state === 'draft') updatePlanReview({ ...r, review_state: 'pending_review', checklist: [...new Set([...r.checklist, ...d.self_checked])].filter(id => CHECKLIST_ITEMS.some(i => i.id === id)), updated_at: today() });
    } catch { setDraftErrors(['不是有效的 JSON 文件']); }
  };
  const setValidation = (topicId: string, patch: Partial<{ validation_result: ValidationResult; validation_post_ids: string[]; note: string }>) => {
    const cur = ext.topicValidations.find(v => v.topic_id === topicId) ?? { topic_id: topicId, validation_result: 'untested' as ValidationResult, validation_post_ids: [], note: '', updated_at: today(), data_status: 'demo' as const };
    updateTopicValidation({ ...cur, ...patch, updated_at: today() });
  };

  return <>
    <Header title="发布与验证" subtitle="把选题、创作、审核、发布、复盘串成一轮：计划审核前完成检查清单，复盘后把结论写回选题。" action={<><ProposalBadge /><SourceBadge /></>} />
    <ZhHandoff section="brief" />
    <OperationsNotes data={data} />
    <div className="flow-strip" aria-label="闭环流程">{['选题', '计划', '简报交创作组', '草稿回传', '发布前检查', '人工发布', '导入数据', '复盘', '回写选题'].map((s, i) => <span key={s}><b>{i + 1}</b>{s}</span>)}</div>

    <Panel title="发布前检查（A6）" extra={<span className="muted">清单条目为建议稿，待机构确认</span>}>
      {isReal ? <PendingContract what="计划与审核记录" /> : data.plans.length ? data.plans.map(p => {
        const r = reviewOf(p.plan_id);
        const miss = missingRequired(r.checklist);
        const topic = data.topics.find(t => t.topic_id === p.topic_id);
        const draft = drafts.find(d => d.plan_id === p.plan_id);
        return <div key={p.plan_id} className="plan-review">
          <div className="plan-review-head">
            <div><b>{p.plan_title}</b><small>{date(p.scheduled_at)} · {blank(data.channels.find(c => c.channel_id === p.channel_id)?.account_name)} · 选题：{blank(topic?.topic_title)}</small></div>
            <span className={`state-tag state-${r.review_state}`}>{REVIEW_STATE_LABEL[r.review_state]}</span>
          </div>
          <ul className="checklist">{CHECKLIST_ITEMS.map(i => <li key={i.id}><label><input type="checkbox" checked={r.checklist.includes(i.id)} disabled={r.review_state === 'published'} onChange={() => toggle(r, i.id)} />{i.text}{i.required && <em> 必填</em>}</label></li>)}</ul>
          {draft && <p className="muted">已收到创作组草稿：{draft.title}（{draft.kind}{draft.ai_generated ? '，含 AI 生成内容' : ''}）{draft.asset_url && <> · <a className="text-link" href={draft.asset_url} target="_blank" rel="noreferrer">打开草稿</a></>}</p>}
          <div className="plan-actions">
            {r.review_state === 'draft' && <button className="secondary" onClick={() => move(r, 'pending_review')}>提交审核</button>}
            {r.review_state === 'pending_review' && <><button className="primary" disabled={miss.length > 0} onClick={() => move(r, 'approved')}>审核通过</button><button className="secondary" onClick={() => move(r, 'draft')}>退回修改</button></>}
            {r.review_state === 'approved' && <><button className="secondary" onClick={() => move(r, 'scheduled')}>标记已排期</button><button className="secondary" onClick={() => move(r, 'published')}>已在平台发布</button></>}
            {r.review_state === 'scheduled' && <button className="secondary" onClick={() => move(r, 'published')}>已在平台发布</button>}
            {r.review_state !== 'published' && r.review_state !== 'cancelled' && <button className="link-button" onClick={() => move(r, 'cancelled')}>取消计划</button>}
            {topic && <button className="secondary" onClick={() => exportBrief(p.plan_id)}>导出创作简报</button>}
            {miss.length > 0 && r.review_state === 'pending_review' && <span className="muted">还差 {miss.length} 项必填</span>}
          </div>
          {msg?.plan === p.plan_id && <p className="form-error" role="alert">{msg.text}</p>}
        </div>;
      }) : <Empty text="暂无计划。" />}
    </Panel>

    <Panel title="内容创作组接口" extra={<NavLink className="text-link" to="/topics">查看选题 →</NavLink>}>
      <p className="muted">本工作台不生成宣传成品。与内容创作组通过两个 JSON 交接，格式见 <code>docs/content_creation_interface.md</code>：① “导出创作简报”把选题、证据出处、局限和必须遵守的约束交给创作组；② 创作组按 <code>ContentDraft</code> 格式回传草稿元数据（不含素材本体），上传后计划自动进入“待审核”。</p>
      {isReal ? <PendingContract what="计划" /> : <>
        <label className="file-drop">上传创作组草稿 JSON<input type="file" accept=".json,application/json" onChange={e => onDraft(e.target.files?.[0])} /></label>
        {!briefs.length && <p className="muted">先在上方导出一份简报，草稿的 brief_id 必须对应已导出的简报。</p>}
        {draftErrors.length > 0 && <ul className="form-error" role="alert">{draftErrors.map(e => <li key={e}>{e}</li>)}</ul>}
        {drafts.length > 0 && <p className="muted">本次会话已接收 {drafts.length} 份草稿（仅保存在当前页面）。</p>}
      </>}
    </Panel>

    <Panel title="选题验证（A9）" extra={<span className="muted">复盘后把结论写回选题假设</span>}>
      {isReal ? <PendingContract what="选题验证记录" /> : data.topics.length ? data.topics.map(t => {
        const v = ext.topicValidations.find(x => x.topic_id === t.topic_id);
        const linked = v?.validation_post_ids ?? [];
        return <div key={t.topic_id} className="validation">
          <div className="plan-review-head"><div><b>{t.topic_title}</b><small>验证指标：{t.validation_metrics?.join('、') || '暂无'}</small></div>
            <select aria-label="验证结论" value={v?.validation_result ?? 'untested'} onChange={e => setValidation(t.topic_id, { validation_result: e.target.value as ValidationResult })}>{(Object.keys(VALIDATION_LABEL) as ValidationResult[]).map(k => <option key={k} value={k}>{VALIDATION_LABEL[k]}</option>)}</select></div>
          <label className="block-label">依据作品（可多选）<select multiple value={linked} onChange={e => setValidation(t.topic_id, { validation_post_ids: [...e.target.selectedOptions].map(o => o.value) })}>{allPosts.map(p => <option key={p.post_id} value={p.post_id}>{date(p.publish_time)} · {p.title}</option>)}</select></label>
          <label className="block-label">结论说明<textarea rows={2} value={v?.note ?? ''} placeholder="例如：2 条作品 7 天评论高于基线，但样本少，暂不下结论。" onChange={e => setValidation(t.topic_id, { note: e.target.value })} /></label>
          {(v?.validation_result === 'supported' || v?.validation_result === 'not_supported') && linked.length < 3 && <p className="muted">提醒：依据作品少于 3 条，结论可能不稳定。</p>}
        </div>;
      }) : <Empty text="暂无选题。" />}
    </Panel>
  </>;
}
