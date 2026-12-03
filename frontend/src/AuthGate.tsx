import { createContext, useContext, useEffect, useState } from 'react';

type User = { email: string; development?: boolean };
type Status = { initialized: boolean; user: User | null };
type Mode = 'login' | 'setup' | 'forgot' | 'reset';
const AuthContext = createContext<{ user: User; logout: () => Promise<void> } | null>(null);

async function authRequest<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`/api/auth/${path}`, { method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
  return data as T;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('登录状态不可用');
  return value;
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    authRequest<Status>('status').then(value => { setStatus(value); setMode(value.initialized ? 'login' : 'setup'); })
      .catch(() => setError('本机服务未启动，请运行 npm run dev。'));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'forgot') {
        const result = await authRequest<{ message: string }>('reset/request', { email });
        setMessage(result.message); setMode('reset');
      } else if (mode === 'reset') {
        const user = await authRequest<{ email: string }>('reset/confirm', { email, code, password });
        setStatus({ initialized: true, user }); setPassword(''); setCode('');
      } else {
        const user = await authRequest<{ email: string }>(mode, { email, password });
        setStatus({ initialized: true, user }); setPassword('');
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : '操作失败'); }
    finally { setBusy(false); }
  }

  async function logout() {
    try { await authRequest('logout', {}); }
    finally { setStatus({ initialized: true, user: null }); setMode('login'); setEmail(''); setPassword(''); }
  }

  if (status?.user) return <AuthContext.Provider value={{ user: status.user, logout }}>{children}</AuthContext.Provider>;

  const title = mode === 'setup' ? '创建管理员账号' : mode === 'forgot' ? '找回密码' : mode === 'reset' ? '设置新密码' : '登录工作台';
  return <div className="auth-page"><div className="auth-card"><img src="/assets/qizhi-logo.png" alt="齐志社工中心" /><h1>{title}</h1>
    {status || mode !== 'login' ? <form onSubmit={submit} className="model-form">
      <label>邮箱<input type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="username" /></label>
      {mode === 'reset' && <label>邮箱验证码<input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value)} required /></label>}
      {(mode === 'login' || mode === 'setup' || mode === 'reset') && <label>{mode === 'reset' ? '新密码' : '密码'}<input type="password" minLength={mode === 'login' ? undefined : 12} value={password} onChange={event => setPassword(event.target.value)} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
      {mode === 'setup' && <p className="muted">首次使用，请设置至少 12 位密码。</p>}
      {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message}</p>}
      <button type="submit" className="primary" disabled={busy}>{busy ? '处理中…' : mode === 'forgot' ? '发送验证码' : mode === 'reset' ? '重置密码' : mode === 'setup' ? '创建并进入' : '登录'}</button>
    </form> : <p className="form-error" role="alert">{error || '正在连接本机服务…'}</p>}
    {status?.initialized && <button type="button" className="link-button auth-link" onClick={() => { setMode(mode === 'login' ? 'forgot' : 'login'); setError(''); setMessage(''); }}>{mode === 'login' ? '忘记密码？' : '返回登录'}</button>}
  </div></div>;
}
