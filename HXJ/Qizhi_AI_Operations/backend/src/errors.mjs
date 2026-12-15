import { z } from 'zod';

export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
export const invalid = (message, details) => new ApiError(422, 'VALIDATION_ERROR', message, details);
export const missing = () => new ApiError(404, 'REFERENCE_NOT_FOUND', '找不到请求的记录或接口');
export const badRequest = message => new ApiError(400, 'INVALID_REQUEST', message);
export function issues(error) {
  return error.issues.slice(0, 20).map(i => ({ field: i.path.join('.') || 'body', reason: i.code }));
}
export function normalize(error) {
  if (error instanceof ApiError) return error;
  if (error instanceof z.ZodError) return invalid('请求数据校验失败', issues(error));
  if (error.type === 'entity.too.large') return new ApiError(413, 'INVALID_REQUEST', '请求超过 2 MB');
  if (error.status >= 400 && error.status < 500) return badRequest('请求格式、编码或 JSON 无效');
  if (error.code?.startsWith('ERR_SQLITE')) return new ApiError(500, 'DATABASE_ERROR', '数据库操作失败');
  return new ApiError(500, 'INTERNAL_ERROR', '服务器内部错误');
}
