import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { currentUser, handleAuth } from './auth.mjs';
import { handleV1 } from './v1/routes.mjs';

const envPath = resolve(import.meta.dirname, '../.env.local');
if (existsSync(envPath)) process.loadEnvFile(envPath);

const HOST = '127.0.0.1';
const PORT = Number(process.env.QIZHI_API_PORT || 8787);
const allowedOrigins = new Set(['http://127.0.0.1:5173', 'http://localhost:5173']);
let config = null;

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  response.end(JSON.stringify(body));
}

async function readJson(request, maxLength = 16_384) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > maxLength) throw new Error('请求内容过大');
  }
  try { return JSON.parse(body); } catch { throw new Error('请求不是有效的 JSON'); }
}

function validate(input) {
  if (!input || typeof input !== 'object') throw new Error('请填写模型配置');
  const baseUrl = String(input.baseUrl ?? '').trim().replace(/\/+$/, '');
  const model = String(input.model ?? '').trim();
  const apiKey = String(input.apiKey ?? '').trim() || config?.apiKey || '';
  let url;
  try { url = new URL(baseUrl); } catch { throw new Error('服务地址不是有效 URL'); }
  if (url.username || url.password || url.search || url.hash) throw new Error('服务地址不能包含账号、参数或片段');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) {
    throw new Error('远程服务须使用 HTTPS；HTTP 仅允许本机地址');
  }
  if (!model || model.length > 120) throw new Error('请填写有效的模型名称');
  if (!apiKey || apiKey.length > 2048) throw new Error('请填写 API Key');
  return { baseUrl, model, apiKey };
}

const server = createServer(async (request, response) => {
  try {
  const pathname = new URL(request.url ?? '/', `http://${HOST}:${PORT}`).pathname;
  if (pathname === '/api/llm/health' && request.method === 'GET') return json(response, 200, { ok: true });
  if (!pathname.startsWith('/api/llm/') && !pathname.startsWith('/api/auth/') && !pathname.startsWith('/api/v1/')) return json(response, 404, { error: '接口不存在' });
  if (request.method !== 'GET' && !allowedOrigins.has(request.headers.origin)) return json(response, 403, { error: '请求来源不允许' });
  if (await handleAuth(request, response, pathname, json, readJson)) return;
  if (!currentUser(request)) return json(response, 401, { error: '请先登录工作台' });
  if (await handleV1(request, response, pathname, { json, readJson })) return;
  if (pathname === '/api/llm/config' && request.method === 'GET') {
    return json(response, 200, { configured: Boolean(config), baseUrl: config?.baseUrl ?? '', model: config?.model ?? '' });
  }
  if (pathname === '/api/llm/config' && request.method === 'DELETE') {
    config = null;
    return json(response, 200, { configured: false });
  }
  if (pathname === '/api/llm/config' && request.method === 'POST') {
    try {
      config = validate(await readJson(request));
      return json(response, 200, { configured: true, baseUrl: config.baseUrl, model: config.model });
    } catch (error) { return json(response, 400, { error: error.message }); }
  }
  if (pathname === '/api/llm/test' && request.method === 'POST') {
    if (!config) return json(response, 400, { error: '请先保存模型配置' });
    try {
      const upstream = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Bearer ${config.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: config.model, messages: [{ role: 'user', content: 'Reply with OK.' }], max_tokens: 8 }),
      });
      if (!upstream.ok) return json(response, 502, { error: `模型服务返回 HTTP ${upstream.status}；请核对服务地址、模型名和密钥` });
      const result = await upstream.json();
      if (!Array.isArray(result.choices)) return json(response, 502, { error: '接口响应不是预期的 Chat Completions 格式' });
      return json(response, 200, { ok: true, model: result.model ?? config.model });
    } catch (error) {
      const message = error?.name === 'TimeoutError' ? '连接超时（15 秒）' : '无法连接模型服务；请检查地址与网络';
      return json(response, 502, { error: message });
    }
  }
  return json(response, 404, { error: '接口不存在' });
  } catch (error) {
    console.error('API error:', error?.message ?? error);
    return json(response, 500, { error: '服务暂时不可用' });
  }
});

server.listen(PORT, HOST, () => console.log(`LLM settings API: http://${HOST}:${PORT}`));
