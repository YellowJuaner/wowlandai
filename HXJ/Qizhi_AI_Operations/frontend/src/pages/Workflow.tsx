/**
 * 发布与验证：A6 发布前检查清单 · A9 选题验证结论回写 · 内容创作组接口（简报导出 / 草稿导入）。
 * 闭环：选题 → 计划 → 简报交创作组 → 草稿回传 → 发布前检查 → 人工发布 → 导入数据 → 复盘 → 回写选题验证。
 */
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useExtension, useSource, Header, Panel, SourceBadge, ProposalBadge, PendingContract, Empty, blank, date } from '../ui';
import type { PageProps } from '../ui';
import type { ReviewState, ValidationResult, PlanReview } from '../types/extension';
import { CHECKLIST_ITEMS, REVIEW_STATE_LABEL, VALIDATION_LABEL, canTransition, missingRequired } from '../services/workflow';
import { buildBrief, validateDraft, reviewAfterDraft } from '../services/contentBridge';
import type { ContentBrief, ContentDraft } from '../services/contentBridge';
import { DEMO_EXT_POSTS } from '../services/extension';
import OperationsNotes from './OperationsNotes';
import ZhHandoff from './ZhHandoff';
import ContentHandoff from './ContentHandoff';
const today = () => new Date().toISOString().slice(0, 10);


function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}

export default function Workflow(props: PageProps) {
  const {source}=useSource();
  return <WorkflowContent key={source} {...props}/>;
}
function WorkflowContent({ data }: PageProps) {
  const { source } = useSource();
  const { ext, updatePlanReview, updateTopicValidation } = useExtension();
  const isReal = source === 'real';
  const [msg, setMsg] = useState<{ plan: string; text: string } | null>(null);
  const storageKey = `qizhi-content-handoff-v1-${source}`;
  const [stored] = useState(() => {
    try {const value=JSON.parse(localStorage.getItem(storageKey)??'null');return value&&Array.isArray(value.briefs)&&Array.isArray(value.drafts)?value:{briefs:[],drafts:[]};}
    catch {return {briefs:[],drafts:[]};}
  });
  const [briefs, setBriefs] = useState<ContentBrief[]>(stored.briefs);
  const [drafts, setDrafts] = useState<ContentDraft[]>(stored.drafts);
  const [activeBriefId,setActiveBriefId] = useState('');
  const [storageError,setStorageError] = useState('');
  useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify({briefs,drafts}));setStorageError('');}catch{setStorageError('浏览器保存失败，请使用备用 JSON 下载留存本次交接。');}},[storageKey,briefs,drafts]);
  const activeBrief=briefs.find(b=>b.brief_id===activeBriefId);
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
  const prepareBrief = (planId: string) => {
    const plan = data.plans.find(p => p.plan_id === planId);
    const topic = data.topics.find(t => t.topic_id === plan?.topic_id);
    if (!plan || !topic) return;
    try {
    const brief = buildBrief(plan, topic, data.cases, data.channels.find(c => c.channel_id === plan.channel_id)?.platform ?? null, ext.donations.find(d => d.channel_id === plan.channel_id)?.entry_point ?? null);
    setBriefs(list => [...list.filter(b => b.brief_id !== brief.brief_id), brief]);
    setActiveBriefId(brief.brief_id);
    requestAnimationFrame(()=>document.getElementById('content-handoff')?.scrollIntoView({behavior:'smooth',block:'start'}));
    setDraftErrors([]);
    } catch (error) { setMsg({ plan: planId, text: error instanceof Error ? error.message : '无法导出简报' }); }
  };
  const submitDraft = (value: unknown): boolean => {
    setDraftErrors([]);
    const errs=validateDraft(value,briefs);
    if(errs.length){setDraftErrors(errs);return false;}
    const d=value as ContentDraft;
    const brief=briefs.find(b=>b.brief_id===d.brief_id);
    if(isReal||!data.plans.some(p=>p.plan_id===d.plan_id)||d.data_status!=='demo'||brief?.data_status!=='demo'){
      setDraftErrors(['当前只支持已有 DEMO 计划的草稿交接，不能跨数据分区提交。']);return false;
    }
    const r=reviewOf(d.plan_id);
    let nextReview: PlanReview;
    try{nextReview=reviewAfterDraft(r,today());}catch(e){setDraftErrors([e instanceof Error?e.message:'无法提交草稿']);return false;}
    setDrafts(list=>[...list.filter(x=>x.plan_id!==d.plan_id),d]);
    updatePlanReview(nextReview);    return true;
  };
  const onDraft = async (file: File | undefined) => {
    if(!file)return;
    try{submitDraft(JSON.parse(await file.text()));}catch{setDraftErrors(['不是有效的 JSON 文件']);}
  };  const setValidation = (topicId: string, patch: Partial<{ validation_result: ValidationResult; validation_post_ids: string[]; note: string }>) => {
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
            {topic && <button className="secondary" onClick={() => prepareBrief(p.plan_id)}>查看简报 / 提交草稿</button>}
            {miss.length > 0 && r.review_state === 'pending_review' && <span className="muted">还差 {miss.length} 项必填</span>}
          </div>
          {msg?.plan === p.plan_id && <p className="form-error" role="alert">{msg.text}</p>}
        </div>;
      }) : <Empty text="暂无计划。" />}
    </Panel>

    <section id="content-handoff">
    <Panel title="创作交接" extra={<NavLink className="text-link" to="/topics">查看选题 →</NavLink>}>
      <p className="muted">直接查看简报、填写草稿并提交审核。素材放在飞书或网盘，这里保存说明和链接；创作组自查不代替发布审核。</p>
      {isReal ? <PendingContract what="计划" /> : <>
        <label className="block-label">选择创作简报<select value={activeBriefId} onChange={e=>{setActiveBriefId(e.target.value);setDraftErrors([]);}}><option value="">请选择上方计划的创作简报</option>{briefs.map(b=><option key={b.brief_id} value={b.brief_id}>{b.topic_title} · {b.plan_id}</option>)}</select></label>
        {!briefs.length&&<p className="muted">点击上方计划的“查看简报 / 提交草稿”即可开始，无需下载文件。</p>}
        {activeBrief&&<ContentHandoff key={activeBrief.brief_id} brief={activeBrief} draft={drafts.find(d=>d.plan_id===activeBrief.plan_id)} onSubmit={submitDraft}/>}
        {draftErrors.length>0&&<ul className="form-error" role="alert">{draftErrors.map(e=><li key={e}>{e}</li>)}</ul>}
        {storageError&&<p className="form-error" role="alert">{storageError}</p>}
        <p className="muted">已提交 {drafts.length} 份草稿。交接记录保存在当前浏览器，刷新后保留；尚不支持跨电脑共享。</p>
        {drafts.map(d=><details key={d.draft_id}><summary>{d.title} · 草稿记录</summary><p>{d.caption??'未填写说明'}</p>{d.asset_url&&<a className="text-link" href={d.asset_url} target="_blank" rel="noreferrer">打开草稿</a>}<p>创作组自查：{d.self_checked.join('、')||'未勾选'} · 提交人：{d.submitted_by_role}</p><button className="secondary" onClick={()=>downloadJson(`${d.draft_id}.json`,d)}>下载草稿备份 JSON</button></details>)}
        <details><summary>文件交接（备用）</summary><p className="muted">需要与其他工具交换时再使用 JSON。</p>{activeBrief&&<button className="secondary" onClick={()=>downloadJson(`${activeBrief.brief_id}.json`,activeBrief)}>下载当前简报 JSON</button>}<label className="file-drop">导入草稿 JSON<input type="file" accept=".json,application/json" onChange={e=>onDraft(e.target.files?.[0])}/></label></details>
      </>}
    </Panel>
    </section>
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
