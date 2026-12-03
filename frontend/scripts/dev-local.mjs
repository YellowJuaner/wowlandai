import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const devEnv = { ...process.env, QIZHI_DEV_AUTH_BYPASS: process.env.QIZHI_DEV_AUTH_BYPASS ?? '1' };
const children = [
  spawn(process.execPath, [resolve(root, 'server/llm.mjs')], { cwd: root, env: devEnv, stdio: 'inherit' }),
  spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1'], { cwd: root, stdio: 'inherit' }),
];
for (const child of children) child.on('exit', code => { if (code && code !== 0) process.exitCode = code; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { for (const child of children) child.kill(signal); });
