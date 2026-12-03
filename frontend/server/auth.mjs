import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const dataDir = process.env.QIZHI_AUTH_DATA_DIR || resolve(process.env.LOCALAPPDATA || homedir(), 'Qizhi_AI_Operations');
const dataFile = resolve(dataDir, 'admin.json');
const sessions = new Map();
let admin = null;
let reset = null;
let failedLogins = 0;
let lockedUntil = 0;

try { admin = JSON.parse(await readFile(dataFile, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

async function persist() {
  await mkdir(dataDir, { recursive: true });
  const temp = `${dataFile}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(admin), { mode: 0o600 });
  await rename(temp, dataFile);
}

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = await scrypt(password, salt, 64);
  return `${salt}:${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [salt, digest] = String(stored).split(':');
  if (!salt || !digest || digest.length !== 128) return false;
  const hash = await scrypt(password, salt, 64);
  return timingSafeEqual(hash, Buffer.from(digest, 'hex'));
}

function cookieToken(request) {
  const match = /(?:^|;\s*)qizhi_session=([^;]+)/.exec(request.headers.cookie ?? '');
  return match?.[1] ?? '';
}

export function currentUser(request) {
  if (process.env.QIZHI_DEV_AUTH_BYPASS === '1') return { email: '开发模式', development: true };
  const token = cookieToken(request);
  const expires = sessions.get(token);
  if (!admin || !expires || expires <= Date.now()) { sessions.delete(token); return null; }
  return { email: admin.email };
}

function setSession(response) {
  const token = randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + 8 * 60 * 60 * 1000);
  response.setHeader('Set-Cookie', `qizhi_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
}

function clearSession(request, response) {
  sessions.delete(cookieToken(request));
  response.setHeader('Set-Cookie', 'qizhi_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
}

function validEmail(value) { return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254; }
function validPassword(value) { return typeof value === 'string' && value.length >= 12 && value.length <= 128; }
function codeHash(code) { return createHash('sha256').update(code).digest('hex'); }

export async function handleAuth(request, response, pathname, json, readJson) {
  if (pathname === '/api/auth/status' && request.method === 'GET') {
    json(response, 200, { initialized: Boolean(admin), user: currentUser(request) }); return true;
  }
  if (pathname === '/api/auth/setup' && request.method === 'POST') {
    if (admin || existsSync(dataFile)) { json(response, 409, { error: '管理员已创建' }); return true; }
    const input = await readJson(request);
    if (!validEmail(input.email) || !validPassword(input.password)) { json(response, 400, { error: '请输入有效邮箱和至少 12 位密码' }); return true; }
    admin = { email: input.email.trim().toLowerCase(), passwordHash: await hashPassword(input.password) };
    await persist(); setSession(response); json(response, 200, { email: admin.email }); return true;
  }
  if (pathname === '/api/auth/login' && request.method === 'POST') {
    if (Date.now() < lockedUntil) { json(response, 429, { error: '尝试次数过多，请稍后重试' }); return true; }
    const input = await readJson(request);
    const valid = admin && String(input.email ?? '').trim().toLowerCase() === admin.email && await verifyPassword(input.password ?? '', admin.passwordHash);
    if (!valid) {
      failedLogins += 1;
      if (failedLogins >= 5) { lockedUntil = Date.now() + 5 * 60_000; failedLogins = 0; }
      json(response, 401, { error: '账号或密码错误' }); return true;
    }
    failedLogins = 0; setSession(response); json(response, 200, { email: admin.email }); return true;
  }
  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    clearSession(request, response); json(response, 200, { ok: true }); return true;
  }
  if (pathname === '/api/auth/reset/request' && request.method === 'POST') {
    const input = await readJson(request);
    if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) { json(response, 503, { error: '邮箱找回服务尚未配置，请联系管理员' }); return true; }
    if (reset?.nextSend && reset.nextSend > Date.now()) { json(response, 429, { error: '请稍后再发送验证码' }); return true; }
    if (admin && String(input.email ?? '').trim().toLowerCase() === admin.email) {
      const { default: nodemailer } = await import('nodemailer');
      const code = String(randomBytes(4).readUInt32BE() % 1_000_000).padStart(6, '0');
      const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 465), secure: process.env.SMTP_SECURE !== 'false', auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, requireTLS: process.env.SMTP_SECURE === 'false' });
      await transport.sendMail({ from: process.env.SMTP_FROM, to: admin.email, subject: '齐志工作台密码重置验证码', text: `验证码：${code}\n10 分钟内有效。若不是你本人操作，请忽略此邮件。` });
      reset = { hash: codeHash(code), expires: Date.now() + 10 * 60_000, attempts: 0, nextSend: Date.now() + 60_000 };
    }
    json(response, 200, { message: '如果邮箱与管理员账号一致，验证码已发送' }); return true;
  }
  if (pathname === '/api/auth/reset/confirm' && request.method === 'POST') {
    const input = await readJson(request);
    if (!admin || !reset || reset.expires <= Date.now() || reset.attempts >= 5 || String(input.email ?? '').trim().toLowerCase() !== admin.email || !/^\d{6}$/.test(String(input.code ?? '')) || codeHash(String(input.code)) !== reset.hash) {
      if (reset) reset.attempts += 1;
      json(response, 400, { error: '验证码无效或已过期' }); return true;
    }
    if (!validPassword(input.password)) { json(response, 400, { error: '新密码至少 12 位' }); return true; }
    admin.passwordHash = await hashPassword(input.password);
    await persist(); reset = null; sessions.clear(); setSession(response);
    json(response, 200, { email: admin.email }); return true;
  }
  return false;
}
