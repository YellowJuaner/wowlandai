import express from 'express';
import { accessSync } from 'node:fs';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { settings } from './modelProvider.mjs';
import { createApp } from './server.mjs';
import { openDatabase } from './generationRecordService.mjs';

const settingsPreview = process.argv.includes('--settings-preview');
const dist = resolve(import.meta.dirname, settingsPreview ? '../../.edge-qa/settings-preview' : '../../frontend/dist');
const index = resolve(dist, 'index.html');
accessSync(index);
const api = createApp({
  enableLocalSettings: true,
  ...(settingsPreview ? {
    db: openDatabase(resolve(import.meta.dirname, '../../.edge-qa/settings-data/qizhi-preview.sqlite')),
    secretFile: resolve(import.meta.dirname, '../../.edge-qa/settings-data/preview.key'),
    config: settings({ AI_PROVIDER: 'mock' }),
  } : {}),
});
const web = express();
web.use((req, res, next) => /^\/(api(?:\/|$)|health$)/.test(req.path) ? api(req, res) : next());
web.use(express.static(dist, { index: false }));
web.get('/{*rest}', (req, res) => {
  if (req.path.startsWith('/assets/')) return res.sendStatus(404);
  res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist });
});
const host = '127.0.0.1';
const apiPort = Number(process.env.PORT || '5180');
const listeners = [];
try {
  const bindings = settingsPreview ? [[web, 5174]] : [[api, apiPort], [web, 5173]];
  for (const [app, port] of bindings) {
    const server = app.listen(port, host);
    listeners.push(server);
    await once(server, 'listening');
  }
  console.log(settingsPreview
    ? `齐志系统配置预览 http://${host}:5174/settings   按 Ctrl+C 停止`
    : `齐志公益工作台 http://${host}:5173/   健康检查 http://${host}:${apiPort}/health   按 Ctrl+C 停止`);
} catch (error) {
  for (const server of listeners) server.close();
  console.error(error.code === 'EADDRINUSE' ? `端口 ${error.port} 已占用，请检查是否已经启动。` : error.message);
  process.exitCode = 1;
}
