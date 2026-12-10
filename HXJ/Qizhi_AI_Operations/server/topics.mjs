import { requireValue, AppError } from './store.mjs';
import { INTERFACE_VERSION, validateTopicRequest, validateTopicResponse } from './workflow-protocol.mjs';
import { coze } from './reports.mjs';

/**
 * Web server adapter boundary for Lee Yanyan's TOPIC workflow (H01/H04).
 * Does NOT implement topic generation logic, does NOT auto-approve candidates,
 * and NEVER modifies existing H1/H3 pending or H2 rejected formal records.
 */
export async function runTopic(store, request, config = {}) {
  const { space, request_id, payload } = request ?? {};
  const data = store.read(space);
  requireValue(typeof request_id === 'string' && request_id.trim().length > 0 && request_id.length < 150, 'INVALID_INPUT', '请求编号无效');
  requireValue(payload && typeof payload === 'object' && !Array.isArray(payload), 'INVALID_INPUT', '选题请求缺少 payload');

  const dataStatus = space === 'demo' ? 'demo' : (request.data_status ?? 'public');
  const envelope = {
    interface_version: INTERFACE_VERSION,
    contract_version: '0.3',
    request_id,
    workflow_kind: 'TOPIC',
    data_status: dataStatus,
    payload: {
      case_refs: payload.case_refs,
      permitted_cases: payload.permitted_cases,
      project_context_refs: payload.project_context_refs ?? [],
      target_channel_ids: payload.target_channel_ids,
      report_summary: payload.report_summary ?? null,
    },
  };

  // Pre-call validation and hard permission interception (including C009/C010 and model_input_allowed).
  validateTopicRequest(envelope);
  requireValue(space === 'demo', 'PERMISSION_DENIED', '真实案例模型传输许可（H02）与机构确认尚未接入，当前禁止发送真实案例至模型', 403);
  requireValue(envelope.payload.case_refs.every(id => data.cases.some(c => c.case_id === id)), 'INVALID_INPUT', '选题请求引用了当前分区不存在的案例编号', 422);
  requireValue(envelope.payload.target_channel_ids.every(id => data.channels.some(c => c.channel_id === id)), 'INVALID_INPUT', '选题请求引用了当前分区不存在的账号编号', 422);

  requireValue(config.token && config.topicId, 'UPSTREAM_UNAVAILABLE', '选题工作流调用包与正式协议待李彦颜交付；未调用模型，未生成候选', 503, { retryable: false });

  const raw = await coze('TOPIC', envelope, config, config.fetcher ?? fetch);
  const validated = validateTopicResponse(raw, envelope);
  if (validated.status === 'error') {
    const status = validated.error.code === 'PERMISSION_DENIED' ? 403 : ['INVALID_INPUT', 'INSUFFICIENT_DATA', 'INVALID_OUTPUT'].includes(validated.error.code) ? 422 : 503;
    throw new AppError(validated.error.code, '选题工作流返回失败，未写入候选', status, { retryable: validated.error.retryable, field_path: validated.error.field_path ?? null });
  }

  return {
    request_id,
    space,
    persisted: false,
    requires_human_review: true,
    workflow_request: envelope,
    workflow_response: validated,
    candidates: validated.payload.candidates.map(c => ({
      ...c,
      review_status: 'pending',
      validation_result: 'untested',
    })),
  };
}
