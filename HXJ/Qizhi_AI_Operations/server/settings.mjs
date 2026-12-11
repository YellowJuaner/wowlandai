import { readFileSync, writeFileSync, unlinkSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { requireValue, AppError } from './store.mjs';
import { isLocalLlmBaseUrl, isSafeLlmBaseUrl, isDirectLlmConfigured } from './report-workflow.mjs';

/** Mask an API key for display; the plaintext key is never returned by any endpoint. */
export function maskApiKey(key) {
  if (typeof key !== 'string' || !key.trim()) return null;
  const k = key.trim();
  return k.length >= 8 ? `${k.slice(0, 3)}****${k.slice(-4)}` : '已配置';
}

function loadSaved(settingsPath) {
  if (!settingsPath || !existsSync(settingsPath)) return null;
  try {
    const v = JSON.parse(readFileSync(settingsPath, 'utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}

/**
 * UI-managed LLM settings. Saved only on the local server (settingsPath, gitignored);
 * with settingsPath=null it is memory-only (tests). Falls back to server env config.
 */
export function createLlmSettingsStore(baseConfig = {}, settingsPath = null) {
  let saved = loadSaved(settingsPath);
  const getEffectiveConfig = () => saved ? {
    ...baseConfig,
    llmBaseUrl: saved.llmBaseUrl,
    llmModel: saved.llmModel,
    llmApiKey: saved.llmApiKey,
    llmJsonMode: saved.llmJsonMode,
    timeoutMs: saved.timeoutMs,
  } : { ...baseConfig };
  const getPublicView = () => {
    const eff = getEffectiveConfig();
    const hasKey = typeof eff.llmApiKey === 'string' && eff.llmApiKey.trim().length > 0;
    return {
      source: saved ? 'ui_local' : (baseConfig.llmBaseUrl || baseConfig.llmModel || baseConfig.llmApiKey ? 'env' : 'none'),
      configured: isDirectLlmConfigured(eff),
      is_local_endpoint: isLocalLlmBaseUrl(eff.llmBaseUrl),
      llm_base_url: eff.llmBaseUrl ?? '',
      llm_model: eff.llmModel ?? '',
      llm_json_mode: eff.llmJsonMode !== false,
      llm_timeout_ms: Number.isInteger(eff.timeoutMs) && eff.timeoutMs > 0 ? eff.timeoutMs : 45000,
      has_api_key: hasKey,
      api_key_masked: maskApiKey(eff.llmApiKey),
      coze_report_configured: !!(baseConfig.token && baseConfig.reportId),
      coze_topic_configured: !!(baseConfig.token && baseConfig.topicId),
    };
  };
  const save = (input = {}) => {
    requireValue(input && typeof input === 'object' && !Array.isArray(input), 'INVALID_INPUT', '请求格式无效');
    const url = typeof input.llm_base_url === 'string' ? input.llm_base_url.trim() : '';
    requireValue(url.length > 0 && url.length <= 300 && isSafeLlmBaseUrl(url), 'INVALID_INPUT', '接口地址无效：外部云端必须使用 https:// 且不能为内网地址；本机 Ollama 可使用 http://127.0.0.1:11434/v1');
    const model = typeof input.llm_model === 'string' ? input.llm_model.trim() : '';
    requireValue(model.length > 0 && model.length <= 120, 'INVALID_INPUT', '请填写模型名称');
    const jsonMode = input.llm_json_mode === undefined ? true : input.llm_json_mode;
    requireValue(typeof jsonMode === 'boolean', 'INVALID_INPUT', 'JSON 模式参数无效');
    const timeoutMs = input.llm_timeout_ms === undefined ? 45000 : input.llm_timeout_ms;
    requireValue(Number.isInteger(timeoutMs) && timeoutMs >= 5000 && timeoutMs <= 120000, 'INVALID_INPUT', '超时时间须在 5000 至 120000 毫秒之间');
    let nextKey;
    if (input.clear_api_key === true) nextKey = '';
    else if (typeof input.llm_api_key === 'string' && input.llm_api_key.trim().length > 0) {
      requireValue(input.llm_api_key.trim().length <= 300, 'INVALID_INPUT', 'API Key 过长');
      nextKey = input.llm_api_key.trim();
    } else nextKey = getEffectiveConfig().llmApiKey ?? '';
    requireValue(isLocalLlmBaseUrl(url) || nextKey, 'INVALID_INPUT', '外部云端模型接口需要填写 API Key；本机 Ollama（127.0.0.1 / localhost）可留空');
    saved = { llmBaseUrl: url, llmModel: model, llmApiKey: nextKey, llmJsonMode: jsonMode, timeoutMs };
    if (settingsPath) {
      mkdirSync(dirname(settingsPath), { recursive: true });
      writeFileSync(settingsPath, JSON.stringify(saved, null, 2), 'utf8');
    }
    return getPublicView();
  };
  const reset = () => {
    saved = null;
    if (settingsPath && existsSync(settingsPath)) unlinkSync(settingsPath);
    return getPublicView();
  };
  return { getEffectiveConfig, getPublicView, save, reset };
}

/** Lightweight connectivity probe (GET /models); does not consume model quota. */
export async function testLlmConnection(effectiveConfig, fetcher = fetch) {
  requireValue(isDirectLlmConfigured(effectiveConfig), 'UPSTREAM_UNAVAILABLE', '请先填写并保存有效的接口地址、模型名称及所需 API Key', 503, { retryable: false });
  const base = String(effectiveConfig.llmBaseUrl).replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  const headers = { Accept: 'application/json' };
  if (typeof effectiveConfig.llmApiKey === 'string' && effectiveConfig.llmApiKey.trim()) headers.Authorization = `Bearer ${effectiveConfig.llmApiKey.trim()}`;
  let response;
  try {
    response = await fetcher(`${base}/models`, { method: 'GET', headers, signal: AbortSignal.timeout(10000) });
  } catch (error) {
    const timeout = ['TimeoutError', 'AbortError'].includes(error?.name);
    return { ok: false, status: 0, partial: false, message: timeout ? '连接超时，请检查网络、代理或本机服务是否正常响应。' : '无法连接到接口地址，请检查 URL、网络连通性或本机 Ollama 是否已启动。' };
  }
  if (response.ok) return { ok: true, status: response.status, partial: false, message: '接口连通成功（已完成端点与鉴权校验，未消耗模型额度）。' };
  if ([401, 403].includes(response.status)) return { ok: false, status: response.status, partial: false, message: '鉴权失败（HTTP 401/403），请核对 API Key 是否正确、已启用且未过期。' };
  if ([404, 405].includes(response.status)) return { ok: true, status: response.status, partial: true, message: '接口端点可达（该平台未开放 /models 列表属正常情况，可直接前往「运营报告」用 DEMO 数据试运行）。' };
  return { ok: false, status: response.status, partial: false, message: `接口返回异常状态（HTTP ${response.status}），请检查接口地址与账号额度。` };
}
