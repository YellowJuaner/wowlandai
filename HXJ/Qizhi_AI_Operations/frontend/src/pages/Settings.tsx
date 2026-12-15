import { useEffect, useMemo, useState } from 'react';
import { Header, Panel } from '../ui';
import {
  formatApiError,
  getLocalSettings,
  saveLocalModel,
  saveLocalPlatforms,
  saveLocalPrompt,
  testLocalModel,
  type LocalSettings,
  type ModelSettingsInput,
  type PromptVersion,
} from '../services/ai';

type PromptKind = 'topic' | 'report';
type PromptDraft = Pick<PromptVersion, 'revision' | 'system' | 'user'>;
type ModelDraft = ModelSettingsInput;

const promptLabels: Record<PromptKind, string> = { topic: 'AI 公益选题', report: 'AI 运营报告' };
const eventLabels: Record<string, string> = { topic: 'AI 公益选题', report: 'AI 运营报告', generation: '生成', model_test: '模型测试' };

function latestPrompt(settings: LocalSettings, kind: PromptKind) { return settings.prompts[kind][0]; }
function toPromptDraft(prompt: PromptVersion): PromptDraft { return { revision: prompt.revision, system: prompt.system, user: prompt.user }; }
function modelLabel(provider: LocalSettings['model']['provider']) { return provider === 'mock' ? 'Mock 模拟模型' : 'OpenAI 兼容模型'; }
function promptVersionLabel(prompt: PromptVersion) { return `${prompt.version}${prompt.created_at ? ` · ${new Date(prompt.created_at).toLocaleString('zh-CN')}` : ' · 内置默认'}`; }

export default function Settings() {
  const [settings, setSettings] = useState<LocalSettings>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [model, setModel] = useState<ModelDraft>({ revision: 0, provider: 'mock', base: '', model: '', key: '' });
  const [promptKind, setPromptKind] = useState<PromptKind>('topic');
  const [promptDrafts, setPromptDrafts] = useState<Record<PromptKind, PromptDraft>>({
    topic: { revision: 0, system: '', user: '' },
    report: { revision: 0, system: '', user: '' },
  });
  const [platforms, setPlatforms] = useState({ revision: 0, endpoints: { douyin: '', wechat: '', bilibili: '' } });
  const [historyChoice, setHistoryChoice] = useState('');
  const [busy, setBusy] = useState('');
  const [testResult, setTestResult] = useState('');

  const read = async () => {
    setLoading(true); setError('');
    try {
      const next = await getLocalSettings();
      setSettings(next);
      setModel({ revision: next.model.revision, provider: next.model.provider, base: next.model.base, model: next.model.model, key: '' });
      setPromptDrafts({ topic: toPromptDraft(latestPrompt(next, 'topic')), report: toPromptDraft(latestPrompt(next, 'report')) });
      setPlatforms(next.platforms); setHistoryChoice('');
    } catch (e) { setError(formatApiError(e)); }
    finally { setLoading(false); }
  };

  useEffect(() => { void read(); }, []);
  const promptHistory = useMemo(() => settings?.prompts[promptKind] ?? [], [settings, promptKind]);
  const prompt = promptDrafts[promptKind];
  const updatePrompt = (field: 'system' | 'user', value: string) => setPromptDrafts(current => ({ ...current, [promptKind]: { ...current[promptKind], [field]: value } }));
  const submit = async (name: string, action: () => Promise<LocalSettings>) => {
    setBusy(name); setError(''); setMessage('');
    try {
      const result = await action();
      setSettings(result);
      setMessage('保存成功');
    } catch (e) { setError(formatApiError(e)); }
    finally { setBusy(''); }
  };

  const saveModel = () => submit('model', async () => {
    const next = await saveLocalModel(model); setSettings(next);
    setModel(current => ({ ...current, revision: next.model.revision, key: '' })); return next;
  });
  const testModel = async () => {
    setBusy('test'); setError(''); setMessage(''); setTestResult('');
    try {
      const result = await testLocalModel(model);
      setTestResult(`${result.mock ? '模拟测试通过' : '模型连接通过'} · ${result.model} · ${result.latency} ms`);
      setSettings(await getLocalSettings());
    }
    catch (e) { setError(formatApiError(e)); }
    finally { setBusy(''); }
  };
  const restoreMock = () => submit('mock', async () => {
    const next = await saveLocalModel({ revision: model.revision, provider: 'mock', base: '', model: '', key: '', clear: false });
    setSettings(next); setModel({ revision: next.model.revision, provider: 'mock', base: '', model: next.model.model, key: '' }); setTestResult(''); return next;
  });
  const savePrompt = () => submit('prompt', async () => {
    const next = await saveLocalPrompt({ revision: prompt.revision, kind: promptKind, system: prompt.system, user: prompt.user });
    setPromptDrafts(current => ({ ...current, [promptKind]: toPromptDraft(latestPrompt(next, promptKind)) }));
    return next;
  });
  const savePlatforms = () => submit('platforms', async () => {
    const next = await saveLocalPlatforms(platforms); setSettings(next); setPlatforms(next.platforms); return next;
  });
  const selectHistory = (version: string) => {
    setHistoryChoice(version); const selected = promptHistory.find(item => item.version === version);
    if (selected && settings) setPromptDrafts(current => ({ ...current, [promptKind]: { revision: latestPrompt(settings, promptKind).revision, system: selected.system, user: selected.user } }));
  };
  const refreshEvents = async () => {
    setBusy('events'); setError('');
    try { setSettings(await getLocalSettings()); }
    catch (e) { setError(formatApiError(e)); }
    finally { setBusy(''); }
  };

  if (loading) return <div className="loading">正在读取系统配置…</div>;
  if (error && !settings) return <><Header title="系统配置" subtitle="配置接口只允许本机访问。" /><div className="error" role="alert">{error}</div><button className="secondary" onClick={() => void read()}>重新读取</button></>;
  if (!settings) return null;

  return <>
    <Header title="系统配置" subtitle="管理本机模型连接、提示词版本、平台地址和调用记录。" action={<button className="secondary" onClick={() => void read()} disabled={!!busy}>刷新配置</button>} />
    {error && <div className="error" role="alert">{error}</div>}
    {message && <div className="success" role="status">{message}</div>}
    <Panel title="运行状态">
      <div className="settings-status-grid">
        <div><span>当前模型</span><strong>{settings.runtime.model || '未指定'}</strong></div>
        <div><span>运行模式</span><strong>{modelLabel(settings.model.provider)}</strong></div>
        <div><span>数据库</span><strong>{settings.runtime.database ? '正常' : '不可用'}</strong></div>
        <div><span>机构数据授权</span><strong>{settings.runtime.allowInstitution ? '已允许' : '未允许'}</strong></div>
      </div>
      <p className="muted">配置接口仅接受本机回环请求，API Key 只在服务器本机加密保存，不会回显、写入浏览器存储或前端构建包。</p>
    </Panel>
    <Panel title="模型服务" extra={<span className="small-tag">{settings.model.hasKey ? '已保存 API Key' : '未保存 API Key'}</span>}>
      <div className="settings-form-grid">
        <label>运行模式<select value={model.provider} onChange={e => { setTestResult(''); setModel({ ...model, provider: e.target.value as ModelDraft['provider'] }); }}><option value="mock">Mock 模拟</option><option value="openai-compatible">OpenAI 兼容接口</option></select></label>
        <label>模型名称<input value={model.model} placeholder="例如 qwen-plus" onChange={e => { setTestResult(''); setModel({ ...model, model: e.target.value }); }} /></label>
        <label className="settings-wide">Base URL<input value={model.base} placeholder="https://api.example.com/v1" onChange={e => { setTestResult(''); setModel({ ...model, base: e.target.value }); }} /></label>
        <label className="settings-wide">API Key<input type="password" value={model.key} placeholder={settings.model.hasKey ? '已保存，留空表示沿用' : '仅在本机输入'} onChange={e => { setTestResult(''); setModel({ ...model, key: e.target.value }); }} autoComplete="off" /></label>
      </div>
      <div className="dialog-actions">
        <button className="secondary" disabled={!!busy} onClick={() => void testModel()}>{busy === 'test' ? '测试中…' : '测试连接'}</button>
        <button className="primary" disabled={!!busy} onClick={() => void saveModel()}>{busy === 'model' ? '保存中…' : '保存模型配置'}</button>
        <button className="secondary" disabled={!!busy} onClick={() => void restoreMock()}>恢复 Mock</button>
      </div>
      {testResult && <p className="settings-result" role="status">{testResult}</p>}
      {settings.model.locked && <p className="form-error">当前密钥无法解密。请重新输入 API Key 后保存，旧密钥不会被回显。</p>}
      <p className="muted">Mock 测试只验证本地模拟链路。切换 Base URL 后必须重新输入 API Key。当前系统不会因为填写平台地址而获得平台授权。</p>
    </Panel>
    <Panel title="提示词工程" extra={<span className="small-tag">后端自动追加 Schema、业务数据和安全约束</span>}>
      <div className="settings-tabs" role="tablist" aria-label="提示词类型">
        {(Object.keys(promptLabels) as PromptKind[]).map(kind => <button key={kind} role="tab" aria-selected={promptKind === kind} className={promptKind === kind ? 'active' : ''} onClick={() => { setPromptKind(kind); setHistoryChoice(''); }}>{promptLabels[kind]}</button>)}
      </div>
      <div className="settings-form-grid">
        <label className="settings-wide">System Prompt<textarea rows={8} value={prompt.system} onChange={e => updatePrompt('system', e.target.value)} /></label>
        <label className="settings-wide">User Prompt 模板<textarea rows={8} value={prompt.user} onChange={e => updatePrompt('user', e.target.value)} /></label>
      </div>
      <div className="settings-history-row">
        <label>历史版本<select value={historyChoice} onChange={e => selectHistory(e.target.value)}><option value="">选择历史版本</option>{promptHistory.map(item => <option key={item.version} value={item.version}>{promptVersionLabel(item)}</option>)}</select></label>
        <span className="muted">当前版本 {latestPrompt(settings, promptKind).version}</span>
      </div>
      <div className="dialog-actions"><button className="primary" disabled={!!busy} onClick={() => void savePrompt()}>{busy === 'prompt' ? '保存中…' : `保存${promptLabels[promptKind]}提示词`}</button></div>
      <p className="muted">提示词保存后会进入版本历史。真正生成时仍会经过结构化 JSON 解析、Schema 校验、业务引用校验和人工审核。</p>
    </Panel>
    <Panel title="平台接口地址">
      <div className="settings-form-grid">
        <label>抖音接口地址<input value={platforms.endpoints.douyin} placeholder="https://..." onChange={e => setPlatforms({ ...platforms, endpoints: { ...platforms.endpoints, douyin: e.target.value } })} /></label>
        <label>微信公众号接口地址<input value={platforms.endpoints.wechat} placeholder="https://..." onChange={e => setPlatforms({ ...platforms, endpoints: { ...platforms.endpoints, wechat: e.target.value } })} /></label>
        <label>哔哩哔哩接口地址<input value={platforms.endpoints.bilibili} placeholder="https://..." onChange={e => setPlatforms({ ...platforms, endpoints: { ...platforms.endpoints, bilibili: e.target.value } })} /></label>
      </div>
      <div className="dialog-actions"><button className="primary" disabled={!!busy} onClick={() => void savePlatforms()}>{busy === 'platforms' ? '保存中…' : '保存平台地址'}</button></div>
      <p className="muted">这里只保存不含凭据的 HTTPS 地址。平台登录、授权和自动发布仍需单独实现并经过人工确认。</p>
    </Panel>
    <Panel title="模型调用记录" extra={<span className="settings-event-tools"><span className="small-tag">最近 {settings.events.length} 条</span><button className="secondary" disabled={!!busy} onClick={() => void refreshEvents()}>{busy === 'events' ? '刷新中…' : '刷新记录'}</button></span>}>
      {settings.events.length === 0 ? <div className="empty">暂无调用记录。点击“测试连接”或完成一次 AI 生成后会显示。</div> : <div className="settings-events">{settings.events.map((event, index) => <div className="settings-event-row" key={`${event.created_at}-${event.request_id || index}`}><div className="settings-event-head"><strong>{eventLabels[event.kind] || event.kind}</strong><span>{new Date(event.created_at).toLocaleString('zh-CN')}</span></div><div className="muted">模型 {event.model || '未指定'} · 结果 {event.outcome}{event.elapsed_ms == null ? '' : ` · ${event.elapsed_ms} ms`}{event.error_code ? ` · ${event.error_code}` : ''}</div></div>)}</div>}
    </Panel>
  </>;
}
