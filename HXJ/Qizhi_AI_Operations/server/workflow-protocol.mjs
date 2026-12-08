import { requireValue, AppError } from './store.mjs';
export const INTERFACE_VERSION='0.1-draft';
const errors=new Set(['INVALID_INPUT','PERMISSION_DENIED','INSUFFICIENT_DATA','INVALID_OUTPUT','UPSTREAM_TIMEOUT','UPSTREAM_UNAVAILABLE']);
const text=v=>typeof v==='string'&&v.trim().length>0;
const strings=v=>Array.isArray(v)&&v.every(text);
export function validateEnvelope(value,request=null) {
  requireValue(value&&value.interface_version===INTERFACE_VERSION&&value.contract_version==='0.3'&&text(value.request_id)&&['REPORT','TOPIC'].includes(value.workflow_kind)&&['demo','public','authorized'].includes(value.data_status),'INVALID_OUTPUT','H01 信封版本、标识或数据状态无效',422);
  if(request) {
    for(const key of ['interface_version','contract_version','request_id','workflow_kind','data_status'])requireValue(value[key]===request[key],'INVALID_OUTPUT',`H01 响应 ${key} 与请求不一致`,422);
    requireValue(['ok','error'].includes(value.status),'INVALID_OUTPUT','H01 响应状态缺失',422);
  }
  if(value.status==='error') {
    requireValue(value.payload===null&&value.error&&errors.has(value.error.code)&&text(value.error.message)&&typeof value.error.retryable==='boolean'&&(!value.error.retryable||value.error.code==='UPSTREAM_TIMEOUT'),'INVALID_OUTPUT','H01 错误响应无效',422);
    return value;
  }
  requireValue(value.payload&&typeof value.payload==='object'&&!Array.isArray(value.payload),'INVALID_OUTPUT','H01 payload 缺失',422);
  if(value.status!==undefined) requireValue(value.status==='ok'&&value.error===null,'INVALID_OUTPUT','H01 成功响应必须 error=null',422);
  return value;
}
export function reportRequest(input,request_id,data_status,report_id) {
  return {interface_version:INTERFACE_VERSION,contract_version:'0.3',request_id,workflow_kind:'REPORT',data_status,payload:{...input,report_id,permitted_context_refs:[]}};
}
export function unwrapReport(response,request) {
  validateEnvelope(response,request);
  if(response.status==='error') {
    const status=response.error.code==='PERMISSION_DENIED'?403:['INVALID_INPUT','INSUFFICIENT_DATA','INVALID_OUTPUT'].includes(response.error.code)?422:503;
    throw new AppError(response.error.code,'工作流返回失败，未保存结果',status,{retryable:response.error.retryable,field_path:response.error.field_path??null});
  }
  requireValue(response.payload.report_id===request.payload.report_id,'INVALID_OUTPUT','报告编号与请求不一致',422);
  return response.payload;
}
// Adapter boundary only; no topic generation and no automatic approval.
export function validateTopicRequest(request) {
  validateEnvelope(request);
  const p=request.payload;
  requireValue(request.workflow_kind==='TOPIC'&&strings(p.case_refs)&&p.case_refs.length>0&&Array.isArray(p.permitted_cases)&&strings(p.project_context_refs)&&strings(p.target_channel_ids),'INVALID_INPUT','选题请求缺少 H01 字段');
  requireValue(new Set(p.case_refs).size===p.case_refs.length&&p.permitted_cases.length===p.case_refs.length,'INVALID_INPUT','案例集合重复或不一致');
  requireValue(!p.case_refs.some(id=>['C009','C010'].includes(id))&&p.permitted_cases.every(c=>c&&p.case_refs.includes(c.case_ref)&&c.model_input_allowed===true)&&new Set(p.permitted_cases.map(c=>c.case_ref)).size===p.case_refs.length,'PERMISSION_DENIED','案例模型使用许可不足或包含禁用案例',403);
  requireValue(p.report_summary===null||(p.report_summary&&p.report_summary.model_input_allowed===true&&p.report_summary.data_status===request.data_status),'PERMISSION_DENIED','报告摘要未获准或混入其他数据状态',403);
  return request;
}
export function validateTopicResponse(response,request) {
  validateTopicRequest(request);validateEnvelope(response,request);
  if(response.status==='error')return response;
  const candidates=response.payload.candidates;
  requireValue(Array.isArray(candidates)&&candidates.length>0,'INVALID_OUTPUT','选题候选缺失',422);
  const seen=new Set();
  for(const c of candidates) {
    requireValue(c&&['candidate_ref','candidate_version_ref','title','target_audience','suggested_format','reason'].every(k=>text(c[k]))&&['target_channel_ids','evidence_case_refs','validation_metric_refs','risks','limitations'].every(k=>strings(c[k]))&&c.review_required===true,'INVALID_OUTPUT','候选字段不符合 H01',422);
    requireValue(c.evidence_case_refs.length>0&&c.evidence_case_refs.every(id=>request.payload.case_refs.includes(id))&&c.target_channel_ids.every(id=>request.payload.target_channel_ids.includes(id))&&!['topic_id','review_status','validation_result'].some(k=>k in c)&&!seen.has(c.candidate_version_ref),'INVALID_OUTPUT','候选存在无效证据、越权状态或重复版本',422);
    seen.add(c.candidate_version_ref);
  }
  return response;
}
