import { ApiError } from './errors.mjs';
import { mockTopic, mockReport, PROMPT_VERSION } from './promptBuilder.mjs';

const unavailable = () => new ApiError(502, 'MODEL_UNAVAILABLE', '模型服务不可用，请检查配置或稍后重试');
export const outputError = (details = []) => new ApiError(502, 'MODEL_OUTPUT_INVALID', '模型输出无法通过校验', details);
function integer(value, fallback, min, max) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
export function settings(env = process.env) {
  const provider = env.AI_PROVIDER || 'mock';
  return { provider, model: provider === 'mock' ? 'mock-model' : env.AI_MODEL?.trim() || '',
    key: env.AI_API_KEY?.trim(), base: env.AI_BASE_URL?.trim().replace(/\/+$/, ''),
    timeout: integer(env.AI_TIMEOUT_MS, 60000, 1, 300000), retries: integer(env.AI_MAX_RETRIES, 1, 0, 3),
    logRaw: env.AI_LOG_RAW_OUTPUT === 'true', allowInstitution: env.AI_ALLOW_INSTITUTION_DATA === 'true' };
}
export function configured(config) {
  if (config.provider === 'mock') return true;
  if (config.provider !== 'openai-compatible' || !config.key || !config.model || !URL.canParse(config.base)) return false;
  const url = new URL(config.base);
  return !url.username && !url.password && !url.search && !url.hash &&
    (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)));
}
export function publicConfig(config) {
  return { provider: config.provider, model: config.model, prompt_version: PROMPT_VERSION, backend_version: 'v1' };
}
export class MockProvider {
  constructor(input, context) { Object.assign(this, { input, context }); }
  async generateStructured({ schemaName }) {
    const start = performance.now();
    const generate = schemaName === 'topic' ? mockTopic : mockReport;
    return { rawText: JSON.stringify(generate(this.input, this.context)), model: 'mock-model', provider: 'mock', latencyMs: Math.round(performance.now() - start) };
  }
}
export class OpenAICompatibleProvider {
  constructor(config) { this.config = config; }
  async generateStructured({ systemPrompt, userPrompt, requestId }) {
    const config = this.config;
    if (!configured(config) || config.provider !== 'openai-compatible') throw unavailable();
    const start = performance.now();
    const signal = AbortSignal.timeout(config.timeout);
    try {
      const response = await fetch(`${config.base}/chat/completions`, {
        method: 'POST', signal, redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.key}`, 'X-Request-ID': requestId },
        body: JSON.stringify({ model: config.model, temperature: 0.2, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }] })
      });
      if (!response.ok) {
        await response.body?.cancel();
        if ([401,403].includes(response.status)) throw new ApiError(401, 'MODEL_AUTH_ERROR', '模型认证失败');
        if (response.status === 429) throw new ApiError(429, 'MODEL_UNAVAILABLE', '模型请求过于频繁，请稍后重试');
        if ([408,504].includes(response.status)) throw new ApiError(504, 'MODEL_TIMEOUT', '模型响应超时');
        throw unavailable();
      }
      const body = await response.json();
      const rawText = body?.choices?.[0]?.message?.content;
      if (typeof rawText !== 'string' || !rawText.trim()) throw outputError([{ reason: 'empty_response' }]);
      return { rawText, model: config.model, provider: config.provider, latencyMs: Math.round(performance.now() - start) };
    } catch (error) {
      if (signal.aborted) throw new ApiError(504, 'MODEL_TIMEOUT', '模型响应超时');
      if (error instanceof ApiError) throw error;
      if (error instanceof SyntaxError) throw outputError([{ reason: 'invalid_response_json' }]);
      throw unavailable();
    }
  }
}
