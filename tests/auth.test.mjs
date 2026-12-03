import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

async function freePort() {
  const server = createServer();
  await new Promise(resolveReady => server.listen(0, '127.0.0.1', resolveReady));
  const port = server.address().port;
  await new Promise(resolveClosed => server.close(resolveClosed));
  return port;
}

test('local admin setup, login, logout and protected settings', async () => {
  const frontend = resolve(import.meta.dirname, '../frontend');
  const dataDir = await mkdtemp(resolve(tmpdir(), 'qizhi-auth-test-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server/llm.mjs'], { cwd: frontend, env: { ...process.env, QIZHI_DEV_AUTH_BYPASS: '0', QIZHI_API_PORT: String(port), QIZHI_AUTH_DATA_DIR: dataDir, SMTP_HOST: '', SMTP_FROM: '' }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  const call = (path, method = 'GET', body, cookie) => fetch(`${base}${path}`, { method, headers: { origin: 'http://127.0.0.1:5173', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try { const response = await call('/api/auth/status'); ready = response.ok; if (ready) break; } catch { await new Promise(resolveWait => setTimeout(resolveWait, 50)); }
    }
    assert.equal(ready, true);
    assert.deepEqual(await (await call('/api/auth/status')).json(), { initialized: false, user: null });
    const setup = await call('/api/auth/setup', 'POST', { email: 'admin@example.test', password: 'correct-horse-42' });
    assert.equal(setup.status, 200);
    const cookie = setup.headers.get('set-cookie').split(';')[0];
    assert.equal((await (await call('/api/auth/status', 'GET', null, cookie)).json()).user.email, 'admin@example.test');
    assert.equal((await call('/api/llm/config')).status, 401);
    assert.equal((await call('/api/v1/bootstrap')).status, 401);
    assert.equal((await call('/api/v1/plans', 'POST', { title: 'unauthorized' })).status, 401);
    assert.equal((await call('/api/llm/config', 'GET', null, cookie)).status, 200);
    assert.equal((await call('/api/auth/logout', 'POST', {}, cookie)).status, 200);
    assert.equal((await call('/api/llm/config', 'GET', null, cookie)).status, 401);
    assert.equal((await call('/api/auth/login', 'POST', { email: 'admin@example.test', password: 'wrong-password' })).status, 401);
    assert.equal((await call('/api/auth/login', 'POST', { email: 'admin@example.test', password: 'correct-horse-42' })).status, 200);
    assert.equal((await call('/api/auth/reset/request', 'POST', { email: 'admin@example.test' })).status, 503);
  } finally {
    child.kill();
    await new Promise(resolveExit => child.once('exit', resolveExit));
    await unlink(resolve(dataDir, 'admin.json')).catch(() => {});
    await rmdir(dataDir).catch(() => {});
  }
});

test('explicit local development bypass opens workbench without creating an admin', async () => {
  const frontend = resolve(import.meta.dirname, '../frontend');
  const dataDir = await mkdtemp(resolve(tmpdir(), 'qizhi-dev-test-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server/llm.mjs'], { cwd: frontend, env: { ...process.env, QIZHI_DEV_AUTH_BYPASS: '1', QIZHI_API_PORT: String(port), QIZHI_AUTH_DATA_DIR: dataDir }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  try {
    let response;
    for (let i = 0; i < 40; i++) {
      try { response = await fetch(`${base}/api/auth/status`); break; }
      catch { await new Promise(resolveWait => setTimeout(resolveWait, 50)); }
    }
    assert.equal(response?.status, 200);
    assert.deepEqual(await response.json(), { initialized: false, user: { email: '开发模式', development: true } });
    assert.equal((await fetch(`${base}/api/llm/config`)).status, 200);
  } finally {
    child.kill();
    await new Promise(resolveExit => child.once('exit', resolveExit));
    await rmdir(dataDir).catch(() => {});
  }
});
