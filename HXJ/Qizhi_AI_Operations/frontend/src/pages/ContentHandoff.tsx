import {useState} from 'react';
import type {ContentBrief,ContentDraft,DraftKind} from '../services/contentBridge';
import {BRIEF_SCHEMA_VERSION} from '../services/contentBridge';
export default function ContentHandoff({brief,draft,onSubmit}:{brief:ContentBrief;draft?:ContentDraft;onSubmit:(draft:ContentDraft)=>boolean}){
 const [title,setTitle]=useState(draft?.title??brief.topic_title),[kind,setKind]=useState<DraftKind>(draft?.kind??'video'),[url,setUrl]=useState(draft?.asset_url??''),[caption,setCaption]=useState(draft?.caption??''),[tags,setTags]=useState(draft?.hashtags.join(' ')??''),[role,setRole]=useState(draft?.submitted_by_role??'内容创作组'),[ai,setAi]=useState(draft?.ai_generated??false),[checked,setChecked]=useState<string[]>(draft?.self_checked??[]),[saved,setSaved]=useState(false);
 return <div className="inline-handoff">
  <section aria-label="创作简报"><h3>{brief.topic_title}</h3><p>{brief.recommendation_reason}</p><p>建议形式：{brief.suggested_format??'待确定'} · 平台：{brief.platform??'待确定'}</p>
   <details><summary>参考证据与创作要求</summary>{brief.evidence.map(e=><p key={e.case_id}><b>{e.case_id} · {e.title}</b><br/>{e.summary}{e.source_url&&<> · <a href={e.source_url} target="_blank" rel="noreferrer">查看来源</a></>}</p>)}<p>局限：{brief.limitations}</p><ul>{brief.constraints.map(c=><li key={c.id}>{c.text}</li>)}</ul></details>
   <p>验证指标：{brief.validation_metrics.join('、')||'待明确'}</p><p>官方捐赠入口：{brief.official_donation_entry??'尚未提供，请勿自行添加'}</p>
  </section>
  <form onSubmit={e=>{e.preventDefault();setSaved(false);const ok=onSubmit({schema_version:BRIEF_SCHEMA_VERSION,draft_id:crypto.randomUUID(),brief_id:brief.brief_id,plan_id:brief.plan_id,title:title.trim(),kind,asset_url:url.trim()||null,caption:caption.trim()||null,hashtags:tags.split(/[\s，,]+/).filter(Boolean),self_checked:checked,ai_generated:ai,submitted_by_role:role.trim(),submitted_at:new Date().toISOString(),data_status:brief.data_status});setSaved(ok);}} onChange={()=>setSaved(false)}>
   <h3>填写草稿</h3><div className="filters"><label>草稿标题<input required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>内容形式<select value={kind} onChange={e=>setKind(e.target.value as DraftKind)}><option value="video">视频</option><option value="image_text">图文</option><option value="article">文章</option><option value="live_script">直播脚本</option></select></label><label>提交人或角色<input required maxLength={100} value={role} onChange={e=>setRole(e.target.value)}/></label></div>
   <label className="block-label">草稿链接（飞书或网盘，可选）<input type="url" placeholder="https://…" value={url} onChange={e=>setUrl(e.target.value)}/></label>
   <label className="block-label">草稿文案或说明<textarea rows={5} maxLength={10000} value={caption} onChange={e=>setCaption(e.target.value)}/></label>
   <label className="block-label">话题（空格或逗号分隔）<input value={tags} onChange={e=>setTags(e.target.value)}/></label>
   <p><label><input type="checkbox" checked={ai} onChange={e=>setAi(e.target.checked)}/> 使用了 AI 生成内容</label></p>
   <details><summary>创作组自查（不代替审核人核对）</summary>{brief.constraints.map(c=><label className="block-label" key={c.id}><input type="checkbox" checked={checked.includes(c.id)} onChange={e=>setChecked(v=>e.target.checked?[...v,c.id]:v.filter(id=>id!==c.id))}/>{c.text}</label>)}</details>
   <button type="submit" className="primary">提交草稿并进入待审核</button>{saved&&<p role="status">草稿已提交。请在上方重新完成发布前检查，尚未批准发布。</p>}
  </form>
 </div>;
}
