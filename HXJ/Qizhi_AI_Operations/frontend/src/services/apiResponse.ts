const hints: Record<number, string> = {
  401: '模型认证失败，请联系管理员检查服务端密钥。',
  403: '机构数据尚未获准发送到外部模型，请联系管理员。',
  404: '找不到记录或接口，请检查数据来源和后端版本。',
  409: '记录已审核，请刷新历史记录。',
  413: '文件超过 2 MB，请拆分后重试。',
  422: '数据校验失败，请检查字段、日期及引用关系。',
  429: '模型请求过于频繁，请稍后重试。',
  502: '模型服务暂时不可用，请稍后重试。',
  504: '模型响应超时，请缩小范围或稍后重试。',
};
export class ApiClientError extends Error {
  code: string;
  status: number;
  requestId?: string;
  details: unknown[];
  constructor(code: string, status: number, message: string, requestId?: string, details: unknown[] = []) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.details = details;
  }
}
const issueHints: Record<string, string> = {
  required: '缺少必填值', unknown_column: '模板中没有此字段', missing_required_column: '缺少必填列',
  invalid_type: '字段类型不正确', object_required: '需要一个 JSON 对象',
  duplicate_or_existing_id: 'ID 在文件中重复或已入库', account_not_found: '请先导入对应账号',
  account_platform_mismatch: '平台与账号不匹配', content_not_found: '请先导入对应内容',
  content_owner_mismatch: '内容与账号或平台不匹配', invalid_period: '结束日期不能早于开始日期',
  invalid_url: '请填写有效的网址', invalid_or_duplicate_header: 'CSV 表头无效或列名重复',
  CSV_RECORD_INCONSISTENT_COLUMNS: '数据列数与表头不一致', CSV_QUOTE_NOT_CLOSED: '引号未闭合',
  unknown_reference: '引用的证据不存在', missing_evidence: '缺少证据引用', invalid_json: 'JSON 格式错误',
};
export function formatIssueReason(reason: unknown): string {
  if (typeof reason !== 'string') return '';
  return Object.hasOwn(issueHints, reason) ? issueHints[reason] : reason;
}
export function formatApiError(error: unknown) {
  if (!(error instanceof ApiClientError)) return error instanceof Error ? error.message : '请求失败，请稍后重试。';
  const reasons = error.details.slice(0, 3).map(d => {
    if (!d || typeof d !== 'object') return '';
    const { row, field, reason } = d as Record<string, unknown>;
    return [row ? `第 ${row} 行` : '', field, formatIssueReason(reason)].filter(Boolean).join(' ');
  });
  return [error.message, ...reasons, error.requestId && `请求 ID ${error.requestId}`].filter(Boolean).join(' · ');
}
export async function readResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  const id = body?.meta?.request_id || response.headers.get('X-Request-ID') || undefined;
  if (response.ok && body?.success === true && body.meta?.request_id && 'data' in body) return body.data as T;
  const failure = body?.error;
  const code = failure?.code || `HTTP_${response.status}`;
  const message = code === 'MODEL_OUTPUT_INVALID' ? '模型输出未通过格式或证据校验，请稍后重试。'
    : code === 'LOCAL_ONLY' ? '系统配置仅允许在服务器本机打开。'
    : code === 'SETTINGS_CHANGED' ? '配置已被更新，请刷新页面后再试。'
    : hints[response.status] || failure?.message || '服务响应格式异常，请检查后端地址和 API 反向代理。';
  throw new ApiClientError(code, response.status, message, id, Array.isArray(failure?.details) ? failure.details : []);
}
