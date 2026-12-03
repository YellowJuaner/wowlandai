import { useEffect, useState } from 'react';

type PublicConfig = { configured: boolean; baseUrl: string; model: string };
const empty: PublicConfig = { configured: false, baseUrl: '', model: '' };

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/llm/${path}`, { ...options, headers: { 'content-type': 'application/json', ...options?.headers } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? `HTTP ${response.status}`);
  return body as T;
}

export default function ModelSettings() {
  const [saved, setSaved] = useState<PublicConfig>(empty);
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api<PublicConfig>('config').then(value => { setSaved(value); setBaseUrl(value.baseUrl); setModel(value.model); })
      .catch(() => setError('本机配置服务未启动。请在 frontend 目录运行 npm run dev。'))
      .finally(() => setLoading(false));
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const value = await api<PublicConfig>('config', { method: 'POST', body: JSON.stringify({ baseUrl, model, apiKey }) });
      setSaved(value); setApiKey(''); setMessage('配置已保存到本机服务内存；重启服务后需重新配置。');
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败'); }
    finally { setBusy(false); }
  }

  async function test() {
    setBusy(true); setError(''); setMessage('');
    try {
      const value = await api<{ ok: true; model: string }>('test', { method: 'POST' });
      setMessage(`连接成功，响应模型：${value.model}。`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : '连接测试失败'); }
    finally { setBusy(false); }
  }

  async function clear() {
    setBusy(true); setError(''); setMessage('');
    try { await api('config', { method: 'DELETE' }); setSaved(empty); setBaseUrl(''); setModel(''); setApiKey(''); setMessage('本机模型配置已清除。'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '清除失败'); }
    finally { setBusy(false); }
  }

  return <>
    <div className="page-head"><div><div className="eyebrow">设置</div><h1>设置</h1><p>填写 OpenAI 兼容接口参数。</p></div></div>
    <section className="panel model-settings"><div className="panel-head"><h2>大模型连接参数</h2><span className="small-tag">{loading ? '读取中' : saved.configured ? '已配置' : '未配置'}</span></div>
      <form onSubmit={save} className="model-form">
        <label>接口基础地址<input type="url" required value={baseUrl} onChange={event => setBaseUrl(event.target.value)} placeholder="https://api.example.com/v1" autoComplete="url" /></label>
        <label>模型名称<input required value={model} onChange={event => setModel(event.target.value)} placeholder="例如：模型提供商给出的 model ID" /></label>
        <label>API Key<input type="password" required={!saved.configured} value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder={saved.configured ? '已配置；留空则沿用当前密钥' : '输入 API Key'} autoComplete="off" /></label>
        <p className="muted">密钥仅保存在本机进程。测试连接会发送一条短请求，可能产生少量费用。</p>
        <div className="dialog-actions"><button type="button" className="secondary" disabled={busy || !saved.configured} onClick={clear}>清除配置</button><button type="button" className="secondary" disabled={busy || !saved.configured} onClick={test}>测试连接</button><button className="primary" disabled={busy || loading} type="submit">保存配置</button></div>
      </form>
      {message && <p className="form-success" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
    <p className="muted">当前只测试连接；AI 选题页仍使用离线数据。</p>
  </>;
}

