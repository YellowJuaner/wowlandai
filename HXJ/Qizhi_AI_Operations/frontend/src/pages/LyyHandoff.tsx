import {NavLink} from 'react-router-dom';
import {Panel} from '../ui';
import delivery from '../mock/real/lyy-week3.json';
export default function LyyHandoff(){
 return <Panel title="李彦颜 12.11 · H04/H06 选题交接">
  <p>已收到工作流设计和 3 条待复核候选。以下为离线交付样例，不是真实 AI 调用结果；扣子工作流 ID 与在线授权仍待提供。</p>
  <p className="notice">H2 新版单独保留，原 TOPIC_H2_002 的 rejected 状态不变。全部候选待张红复核，未自动纳入正式选题、简报或排期。</p>
  {delivery.candidates.map(c=><details key={c.topic_id}><summary>{c.topic_id} · {c.topic_title}</summary>
   <p>交付状态：pending / untested · {c.topic_version_or_ref}</p>
   {c.previous_version_ref&&<p>前版本：{c.previous_version_ref}</p>}
   <p>{c.recommendation_reason}</p>
   <p>参考证据：{c.evidence_case_ids.map(id=><NavLink key={id} className="text-link" to={`/cases?case=${encodeURIComponent(id)}`}>{id} </NavLink>)}</p>
   {c.conditional_case_ids.length>0&&<p className="notice">条件授权证据：{c.conditional_case_ids.join('、')}。仅保留待复核交接，不自动转为模型外发许可。H06 说明中的全部白名单表述与此不一致，已登记反馈。</p>}
   <p>建议形式：{c.suggested_format} · 指标：{c.validation_metrics.join('；')}</p>
   <p>风险与局限：{[...c.risks,c.limitations].join('；')}</p>
   <p>必改项：{c.required_changes.join('；')}</p>
  </details>)}
  {Object.entries(delivery.documents).map(([name,body])=><details key={name}><summary>{name}</summary><pre className="handoff-document">{body}</pre></details>)}
 </Panel>;
}
