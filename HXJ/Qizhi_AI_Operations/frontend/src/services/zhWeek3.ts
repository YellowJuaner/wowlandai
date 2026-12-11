import delivery from '../mock/real/zh-week3.json' with {type:'json'};
export {delivery as zhWeek3};
export const casePermission=(id:string)=>delivery.permissions.find(p=>p.case_id===id);
/** Deny by default. These are handoff restrictions, not platform/guardian consent. */
export const hideCaseContent=(id:string)=>{const p=casePermission(id);return !p||p.internal_use!=='yes'||p.public_reference_allowed==='no';};
export const permissionLabel=(value:string)=>({yes:'允许',no:'禁止',conditional:'有条件',pending:'待确认'}[value]??value);
export function assertHandoffBrief(topicId:string,caseIds:string[]){
 const h=delivery.handoffs.find(h=>h.topic_id===topicId);
 if(!h||h.handoff_status!=='pending_draft')throw new Error('张红第三周交接尚未允许该选题生成简报（H2 阻塞 / H3 顺延）。');
 const expected=JSON.parse(h.approved_material_refs) as string[];
 if(caseIds.length!==expected.length||new Set(caseIds).size!==expected.length||caseIds.some(id=>!expected.includes(id)||casePermission(id)?.model_input_allowed!=='yes'))throw new Error('简报证据与已复核交接不一致，请重新复核。');
}
