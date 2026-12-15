import { initializePlatforms, policy } from './platformPolicy.mjs';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { loadContextForSource } from './context.mjs';
import { settings, configured, publicConfig, outputError, MockProvider, OpenAICompatibleProvider } from './modelProvider.mjs';
import { buildPrompt, PROMPT_VERSION } from './promptBuilder.mjs';
import { parseJson } from './structuredOutputParser.mjs';
import { TopicSchema, ReportSchema, validateBusiness, TopicRequestSchema, ReportRequestSchema, ReviewRequestSchema, PaginationSchema } from './validationService.mjs';
import { openDatabase, save, list, find, review, saveImport, findImport } from './generationRecordService.mjs';
import { ApiError, normalize, badRequest, missing, invalid } from './errors.mjs';
import { parseImportBody, validateImportRows, digestRows, templateCsv, importTypes } from './importService.mjs';
import { localSettings } from './localSettings.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(here, '../..');
dotenv.config({ quiet: true, path: resolve(projectRoot, '.env') });

const iso = () => new Date().toISOString();
const requestId = req => req.requestId || randomUUID();
const success = (res, req, data, status = 200) => res.status(status).json({ success: true, data, meta: { request_id: requestId(req), timestamp: iso() } });
const failure = (res, req, error) => { const e = normalize(error); res.locals.errorCode = e.code; return res.status(e.status).json({ success: false, error: { code: e.code, message: e.message, details: e.details || [] }, meta: { request_id: requestId(req), timestamp: iso() } }); };
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const safeSummary = input => ({ source: input.source, period_start: input.period_start,
  period_end: input.period_end, platform_count: input.platforms?.length, has_requirement: Boolean(input.user_requirement) });

function writeLog(logger, event) {
  const value = { timestamp: iso(), ...event };
  if (typeof logger === 'function') logger(value);
  else if (logger?.info) logger.info(value);
}

function filterReportContext(context, input) {
  const account = context.channels.find(x => x.channel_id === input.account_id);
  if (!account) throw new ApiError(404, 'REFERENCE_NOT_FOUND', '当前数据源中找不到该账号', [{ field:'account_id', reason:'account_not_found' }]);
  if (input.platform && account.platform !== input.platform) throw invalid('账号与平台不匹配', [{field:'platform',reason:'account_platform_mismatch'}]);
  const owned = context.posts.filter(x => x.channel_id === input.account_id);
  const postIds = new Set(owned.map(x => x.post_id));
  const metrics = context.metrics.filter(x => {
    const owner = x.account_id ?? x.channel_id;
    if (owner && owner !== input.account_id || x.platform && x.platform !== account.platform) return false;
    if (x.post_id ? !postIds.has(x.post_id) : !owner) return false;
    const end = (x.period_end || x.collected_at || '').slice(0, 10);
    const start = x.period_start?.slice(0, 10) || end;
    return start >= input.period_start && end <= input.period_end && start <= end &&
      ['views','reads','likes','comments','shares','saves','followers_gained','profile_visits','donation_clicks','donation_conversions'].some(key => Number.isFinite(x[key]));
  });
  const cited = new Set(metrics.map(x => x.post_id));
  const posts = owned.filter(x => {
    const date = x.publish_time?.slice(0,10);
    return cited.has(x.post_id) || (date >= input.period_start && date <= input.period_end);
  });
  return { source: context.source, channels: [account], posts, metrics, cases: [] };
}

function providerFor(config, input, context) {
  return config.provider === 'mock' ? new MockProvider(input, context) : new OpenAICompatibleProvider(config);
}
function retryable(error) { return error.status !== 429 && ['MODEL_OUTPUT_INVALID','MODEL_TIMEOUT','MODEL_UNAVAILABLE'].includes(error?.code); }
function feedback(error) {
  if (error?.details?.length) return error.details.slice(0, 5).map(x => `${x.field || 'output'}: ${x.reason || 'invalid'}`).join('; ');
  return String(error?.message || 'output invalid').slice(0, 300);
}

async function generate(kind, input, req, db, config, logger, contextLoader, promptTemplates) {
  if (input.source === 'institution' && config.provider !== 'mock' && !config.allowInstitution) throw new ApiError(403, 'INSTITUTION_DATA_NOT_AUTHORIZED', '机构数据尚未获准发送到外部模型');
  const sourceContext = contextLoader(input.source);
  const access = policy(db);
  const context = kind === 'report' ? filterReportContext(sourceContext, input) : access.topicContext(sourceContext);
  const targets = kind === 'report' ? [context.channels[0].platform] : input.platforms;
  access.check(kind, targets);
  if (kind === 'report') input = { ...input, platform: context.channels[0].platform };
  const provider = providerFor(config, input, context);
  let repair = '';
  const maxAttempts = 1 + (config.retries ?? 1);
  const retries = [];
  const promptVersion = promptTemplates?.version || PROMPT_VERSION;
  const trace = { request_id: req.requestId, action:'generation', kind, provider: config.provider, model: config.model,
    prompt_version: promptVersion, input_summary: safeSummary(input) };
  const started = performance.now();
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      if (attempt && policy(db).revision !== access.revision) throw new ApiError(409,'SETTINGS_CHANGED','平台配置已更新，请重新生成');
      const prompts = buildPrompt(kind, input, context, repair, promptTemplates);
      const called = await provider.generateStructured({ systemPrompt: prompts.system, userPrompt: prompts.user, schemaName: kind, requestId: requestId(req) });
      const parsed = parseJson(called.rawText);
      if (kind === 'report') {
        for (const field of ['account_id','platform','period_start','period_end']) {
          if (parsed[field] !== undefined && parsed[field] !== input[field]) throw outputError([{ field, reason:'request_mismatch' }]);
          parsed[field] = input[field];
        }
      }
      const stamped = { ...parsed,
        [kind + '_id']: `${kind === 'topic' ? 'TOPIC' : 'REPORT'}-GEN-${randomUUID()}`,
        review_status: 'pending', prompt_version: promptVersion, model_name: called.model, created_at: iso()
      };
      const valid = (kind === 'topic' ? TopicSchema : ReportSchema).parse(stamped);
      validateBusiness(kind, valid, context);
      const latest = policy(db);
      latest.check(kind, targets);
      if (kind === 'topic') {
        latest.check(kind, valid.recommended_platforms);
        if (latest.revision !== access.revision) throw new ApiError(409,'SETTINGS_CHANGED','平台配置已更新，请重新生成');
      }
      const result = save(db, kind, input, { ...valid, source: input.source, provider: called.provider,
        latency_ms: called.latencyMs, request_id: req.requestId, input_summary: trace.input_summary, retries,
        context_counts: { cases: context.cases.length, posts: kind === 'report' ? context.posts.length : 0, metrics: context.metrics.length } });
      writeLog(logger, { ...trace, validation_outcome:'passed', attempt: attempt+1, latency_ms: called.latencyMs, context_counts: result.context_counts });
      return result;
    } catch (error) {
      const normalized = normalize(error);
      const e = normalized.code === 'VALIDATION_ERROR' ? outputError(normalized.details) : normalized;
      const retry = attempt + 1 < maxAttempts && retryable(e);
      const reason = feedback(e);
      writeLog(logger, { ...trace, attempt: attempt+1, validation_outcome: retry ? 'retry' : 'failed',
        error_code: e.code, reason, elapsed_ms: Math.round(performance.now() - started) });
      if (retry) {
        retries.push({ code:e.code, reason });
        repair = e.code === 'MODEL_OUTPUT_INVALID' ? reason : '';
        continue;
      }
      throw e;
    }
  }
}

export function createApp({ db = openDatabase(), config = settings(), logger = console, contextLoader = source => loadContextForSource(source, db), enableLocalSettings = false, secretFile } = {}) {
  const app = express();
  initializePlatforms(db);
  const previews = new Map();
  let local = null;
  const currentConfig = () => local ? local.active() : config;
  const eventLogger = event => { writeLog(logger, event); local?.track(event); };
  const origins = process.env.CORS_ORIGIN?.split(',').map(x => x.trim()).filter(Boolean) || ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:5174', 'http://localhost:5174'];

  app.use((req, res, next) => {
    req.requestId = 'req_' + randomUUID().replaceAll('-', '');
    res.set({ 'X-Request-ID':req.requestId, 'Cache-Control':'no-store' });
    const start = performance.now();
    const trace = { request_id:req.requestId, method:req.method };
    eventLogger({ ...trace, action:'request' });
    res.on('finish', () => eventLogger({ ...trace, action:'response', status:res.statusCode,
      // Express route patterns omit query strings, unknown paths and user-provided IDs.
      route: Array.isArray(req.route?.path) ? req.route.path[req.path.startsWith('/api/v1/') ? 0 : 1] : req.route?.path ?? 'unmatched',
      error_code:res.locals.errorCode ?? null, duration_ms:Math.round(performance.now()-start) }));
    next();
  });
  app.use(cors({ origin: origins, credentials: false, exposedHeaders: ['X-Request-ID'] }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '2mb' }));
  app.use((req, res, next) => {
    if (req.method === 'POST' && (req.body == null || req.body === '')) return next(badRequest('请提供 JSON 或 CSV 请求体'));
    next();
  });
  local = enableLocalSettings ? localSettings({ app, db, defaults: config, success, secretFile }) : null;
  app.get('/api/v1/system/platform-permissions', (req,res) => {
    const {permissions,revision}=policy(db);
    return success(res,req,{permissions,revision});
  });
  app.get('/health', (req, res) => {
    const runtime = currentConfig();
    const data = { ok:true, provider:runtime.provider, configured:configured(runtime) };
    res.json({success:true, data, meta:{ request_id:req.requestId, timestamp:iso() }, ...data, request_id:req.requestId});
  });
  app.get(['/api/v1/system/status', '/api/system/status'], (req, res) => { const runtime = currentConfig(); return success(res, req, { ok: true, provider: runtime.provider, model: runtime.model, configured: configured(runtime), uptime_seconds: Math.round(process.uptime()) }); });
  app.get(['/api/v1/system/config', '/api/system/config'], (req, res) => success(res, req, publicConfig(currentConfig())));
  app.get(['/api/v1/contexts/:source', '/api/contexts/:source'], (req, res) => {
    if (!['demo','real','institution'].includes(req.params.source)) throw badRequest('source 必须是 demo、real 或 institution');
    return success(res, req, contextLoader(req.params.source));
  });

  const topicGenerate = asyncRoute(async (req, res) => { const input = TopicRequestSchema.parse(req.body || {}); const runtime = currentConfig(); return success(res, req, await generate('topic', input, req, db, runtime, eventLogger, contextLoader, local?.prompt('topic')), 201); });
  const topicList = (req, res) => success(res, req, list(db, 'topic', PaginationSchema.parse(req.query)));
  const reviewGeneration = kind => (req, res) => {
    const input = ReviewRequestSchema.parse(req.body || {});
    const result = review(db, kind, req.params.id, input, req.requestId);
    writeLog(logger, { action: input.action, kind, generation_id: req.params.id,
      generation_request_id: result.request_id ?? null, request_id: req.requestId,
      review_request_id: req.requestId, review_status: result.review_status });
    return success(res, req, result);
  };
  const topicReview = reviewGeneration('topic');
  app.post(['/api/v1/topics/generate', '/api/topics/generate'], topicGenerate);
  app.get(['/api/v1/topics/generations', '/api/topics/generations'], topicList);
  app.post(['/api/v1/topics/:id/review', '/api/topics/:id/review'], topicReview);

  const reportGenerate = asyncRoute(async (req, res) => { const input = ReportRequestSchema.parse(req.body || {}); const runtime = currentConfig(); return success(res, req, await generate('report', input, req, db, runtime, eventLogger, contextLoader, local?.prompt('report')), 201); });
  const reportList = (req, res) => success(res, req, list(db, 'report', PaginationSchema.parse(req.query)));
  const reportFind = (req, res) => success(res, req, find(db, 'report', req.params.id));
  const reportReview = reviewGeneration('report');
  app.post(['/api/v1/reports/generate', '/api/reports/generate'], reportGenerate);
  app.get(['/api/v1/reports', '/api/reports'], reportList);
  app.get(['/api/v1/reports/:id', '/api/reports/:id'], reportFind);
  app.post(['/api/v1/reports/:id/review', '/api/reports/:id/review'], reportReview);

  const expirePreviews = () => {
    for (const [token, data] of previews) if (data.expires <= Date.now()) previews.delete(token);
  };
  const payloadFor = (req, type) => {
    const rawText = typeof req.body === 'string' && req.is('text/*') ? req.body : '';
    const parsed = parseImportBody(type, rawText ? null : req.body, rawText);
    return parsed.rawRows;
  };
  const preview = asyncRoute(async (req, res) => {
    const type = req.params.type; const rawRows = payloadFor(req, type); const checked = validateImportRows(type, rawRows, db);
    policy(db).check('import',checked.validRows.flatMap(row => [row.platform,row.source]));
    const token = `prev_${randomUUID().replaceAll('-', '')}`; const digest = digestRows(type, rawRows);
    expirePreviews();
    if (previews.size >= 32) previews.delete(previews.keys().next().value);
    previews.set(token, { type, digest, rawRows, requestId:req.requestId, expires: Date.now() + 10 * 60 * 1000 });
    const expiry = setTimeout(() => previews.delete(token), 600000);
    expiry.unref();
    writeLog(logger, { request_id:req.requestId, action:'import_preview', type, total:checked.total, failed:checked.failed });
    return success(res, req, { preview_token: token, request_id:req.requestId, skipped:checked.skipped, type, total: checked.total, successful: checked.successful, failed: checked.failed, issues: checked.issues.slice(0,200), rows: checked.validRows.slice(0, 20) });
  });
  const commitImport = asyncRoute(async (req, res) => {
    const type = req.params.type; const token = req.body?.preview_token; const pending = previews.get(token);
    if (!pending || pending.expires < Date.now() || pending.type !== type) throw badRequest('请重新预览同类型文件，预览已失效或不存在');
    const rawRows = req.body?.rows ?? req.body?.data ?? pending.rawRows; if (digestRows(type, rawRows) !== pending.digest) throw badRequest('提交内容与预览内容不一致，请重新预览');
    const checked = validateImportRows(type, rawRows, db);
    policy(db).check('import',checked.validRows.flatMap(row => [row.platform,row.source]));
    if (checked.issues.length) throw invalidImport(checked.issues);
    const result = saveImport(db, { type, rows: checked.validRows, summary: { request_id:req.requestId, preview_request_id:pending.requestId, digest:pending.digest, successful: checked.successful, failed: checked.failed, skipped: checked.skipped, id_field: checked.id_field } });
    writeLog(logger, { action:'import_commit', ...result });
    previews.delete(token); return success(res, req, result, 201);
  });
  app.get('/api/v1/import/templates/:type', (req, res) => { if (!importTypes().includes(req.params.type)) throw badRequest('不支持的数据导入类型'); return success(res, req, { type: req.params.type, filename: `${req.params.type}.csv`, content_type: 'text/csv', content: templateCsv(req.params.type) }); });
  app.post('/api/v1/import/:type/preview', preview);
  app.post('/api/v1/import/:type', commitImport);
  app.get('/api/v1/imports', (req, res) => success(res, req, list(db, 'imports', PaginationSchema.parse(req.query))));
  app.get('/api/v1/imports/:id', (req, res) => success(res, req, findImport(db, req.params.id)));

  app.use((req, res, next) => next(missing()));
  app.use((err, req, res, next) => { if (res.headersSent) return next(err); return failure(res, req, err); });
  return app;
}
function invalidImport(details) { return new ApiError(422, 'VALIDATION_ERROR', '导入数据校验失败', details.slice(0, 50)); }

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const config = settings(); const app = createApp({ config });
  const port = Number(process.env.PORT || 5180);
  app.listen(port, '127.0.0.1', () => console.log(`Qizhi backend listening on http://127.0.0.1:${port} (${config.provider})`));
}
