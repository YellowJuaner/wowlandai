import { useEffect, useMemo, useState } from 'react';
import { Header, Panel } from '../ui';
import {
  formatApiError, getLocalSettings, saveLocalModel, saveLocalPlatforms, saveLocalPrompt, testLocalModel,
  type LocalSettings, type ModelProvider, type ModelSettingsInput, type PlatformKey, type PlatformSettings, type PromptVersion,
} from '../services/ai';

type PromptKind = 'topic' | 'report';
type PromptDraft = Pick<PromptVersion, 'revision' | 'system' | 'user'>;
type ModelDraft = ModelSettingsInput;
type PlatformEntry = { key: PlatformKey; name: string; group: '自有阵地' | '外部平台' };
const promptLabels: Record<PromptKind, string> = { topic: 'AI 公益选题', report: 'AI 运营报告' };
const eventLabels: Record<string, string> = { topic: 'AI 公益选题', report: 'AI 运营报告', generation: '生成', model_test: '模型测试' };
const platformRegistry: PlatformEntry[] = [
  { key: 'website', name: '官方网站', group: '自有阵地' }, { key: 'app', name: '手机 APP', group: '自有阵地' },
  { key: 'wechatMini', name: '微信小程序', group: '外部平台' }, { key: 'wechatService', name: '微信公众号（服务号）', group: '外部平台' },
  { key: 'wechatSubscription', name: '微信公众号（订阅号）', group: '外部平台' }, { key: 'wechatVideo', name: '微信视频号', group: '外部平台' },
  { key: 'douyin', name: '抖音', group: '外部平台' }, { key: 'bilibili', name: '哔哩哔哩', group: '外部平台' },
  { key: 'xiaohongshu', name: '小红书', group: '外部平台' }, { key: 'weibo', name: '微博', group: '外部平台' },
  { key: 'baidu', name: '百度', group: '外部平台' }, { key: 'nanfang', name: '南方+', group: '外部平台' },
  { key: 'toutiao', name: '今日头条', group: '外部平台' }, { key: 'netease', name: '网易号', group: '外部平台' },
  { key: 'sohu', name: '搜狐号', group: '外部平台' },
];
const modelPresets: { id: string; label: string; provider: ModelProvider; base: string; model: string; guide: string; url?: string }[] = [
  { id: 'mock', label: 'Mock 演示', provider: 'mock', base: '', model: 'mock-model', guide: '本地演示和验收使用，不需要 API Key。' },
  { id: 'deepseek', label: 'DeepSeek', provider: 'deepseek', base: 'https://api.deepseek.com/v1', model: 'deepseek-chat', guide: '在官方控制台创建 API Key，再粘贴到下方。', url: 'https://platform.deepseek.com/api_keys' },
  { id: 'qwen', label: '通义千问', provider: 'qwen', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', guide: '使用百炼兼容接口和模型名称。', url: 'https://dashscope.console.aliyun.com/apiKey' },
  { id: 'doubao', label: '豆包（火山方舟）', provider: 'doubao', base: 'https://ark.cn-beijing.volces.com/api/v3', model: '', guide: '模型名称使用方舟控制台中的 Endpoint ID。', url: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey' },
  { id: 'zhipu', label: '智谱 GLM', provider: 'zhipu', base: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', guide: '在开放平台创建 API Key。', url: 'https://open.bigmodel.cn/usercenter/apikeys' },
  { id: 'kimi', label: 'Kimi', provider: 'kimi', base: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k', guide: '在开放平台创建 API Key。', url: 'https://platform.moonshot.cn/console/api-keys' },
  { id: 'siliconflow', label: '硅基流动', provider: 'siliconflow', base: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V3', guide: '选择模型后复制 API Key。', url: 'https://cloud.siliconflow.cn/account/ak' },
  { id: 'custom', label: '自定义 OpenAI 兼容', provider: 'custom', base: '', model: '', guide: '填写供应商提供的 HTTPS 基础地址和模型名称。' },
];
const platformKeys = platformRegistry.map(item => item.key);
function emptyPlatforms(): PlatformSettings {
  return {
    revision: 0,
    endpoints: Object.fromEntries(platformKeys.map(key => [key, ''])) as Record<PlatformKey, string>,
    permissions: Object.fromEntries(platformKeys.map(key => [key, { import: true, topic: true, report: true }])) as PlatformSettings['permissions'],
  };
}
function latestPrompt(settings: LocalSettings, kind: PromptKind) { return settings.prompts[kind][0]; }
function toPromptDraft(prompt: PromptVersion): PromptDraft { return { revision: prompt.revision, system: prompt.system, user: prompt.user }; }
function modelLabel(provider: ModelProvider) { return modelPresets.find(item => item.provider === provider)?.label || '自定义模型'; }
function promptVersionLabel(prompt: PromptVersion) { return prompt.version + (prompt.created_at ? ' · ' + new Date(prompt.created_at).toLocaleString('zh-CN') : ' · 内置默认'); }

export default function Settings() {
  const [settings, setSettings] = useState<LocalSettings>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [model, setModel] = useState<ModelDraft>({ revision: 0, provider: 'mock', base: '', model: '', key: '' });
  const [promptKind, setPromptKind] = useState<PromptKind>('topic');
  const [promptDrafts, setPromptDrafts] = useState<Record<PromptKind, PromptDraft>>({ topic: { revision: 0, system: '', user: '' }, report: { revision: 0, system: '', user: '' } });
  const [platforms, setPlatforms] = useState<PlatformSettings>(emptyPlatforms());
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
    try { const result = await action(); setSettings(result); setMessage('保存成功'); }
    catch (e) { setError(formatApiError(e)); }
    finally { setBusy(''); }
  };
  const saveModel = () => submit('model', async () => { const next = await saveLocalModel(model); setModel(current => ({ ...current, revision: next.model.revision, key: '' })); return next; });
  const testModel = async () => {
    setBusy('test'); setError(''); setMessage(''); setTestResult('');
    try { const result = await testLocalModel(model); setTestResult((result.mock ? '模拟测试通过' : '模型连接通过') + ' · ' + result.model + ' · ' + result.latency + ' ms'); setSettings(await getLocalSettings()); }
    catch (e) { setError(formatApiError(e)); }
    finally { setBusy(''); }
  };
  const applyPreset = (preset: typeof modelPresets[number]) => { setTestResult(''); setModel(current => ({ ...current, provider: preset.provider, base: preset.base, model: preset.model, key: '' })); };
  const restoreMock = () => submit('mock', async () => { const next = await saveLocalModel({ revision: model.revision, provider: 'mock', base: '', model: '', key: '', clear: false }); setModel({ revision: next.model.revision, provider: 'mock', base: '', model: next.model.model, key: '' }); setTestResult(''); return next; });
  const savePrompt = () => submit('prompt', async () => { const next = await saveLocalPrompt({ revision: prompt.revision, kind: promptKind, system: prompt.system, user: prompt.user }); setPromptDrafts(current => ({ ...current, [promptKind]: toPromptDraft(latestPrompt(next, promptKind)) })); return next; });
  const savePlatforms = () => submit('platforms', async () => { const next = await saveLocalPlatforms(platforms); setPlatforms(next.platforms); return next; });
  const selectHistory = (version: string) => { setHistoryChoice(version); const selected = promptHistory.find(item => item.version === version); if (selected && settings) setPromptDrafts(current => ({ ...current, [promptKind]: { revision: latestPrompt(settings, promptKind).revision, system: selected.system, user: selected.user } })); };
  const refreshEvents = async () => { setBusy('events'); setError(''); try { setSettings(await getLocalSettings()); } catch (e) { setError(formatApiError(e)); } finally { setBusy(''); } };
  const updateEndpoint = (key: PlatformKey, value: string) => setPlatforms(current => ({ ...current, endpoints: { ...current.endpoints, [key]: value } }));
  const updatePermission = (key: PlatformKey, field: 'import' | 'topic' | 'report', value: boolean) => setPlatforms(current => ({ ...current, permissions: { ...current.permissions, [key]: { ...current.permissions[key], [field]: value } } }));
  const configuredEndpoints = platformRegistry.filter(item => Boolean(platforms.endpoints[item.key])).length;
  const enabledPermissions = platformRegistry.reduce((sum, item) => sum + (platforms.permissions[item.key]?.topic ? 1 : 0) + (platforms.permissions[item.key]?.report ? 1 : 0) + (platforms.permissions[item.key]?.import ? 1 : 0), 0);
  const activePreset = modelPresets.find(item => item.provider === model.provider);

  if (loading) return <div className="loading">正在读取系统配置…</div>;
  if (error && !settings) return <><Header title="系统配置" subtitle="配置接口只允许本机访问。" /><div className="error" role="alert">{error}</div><button className="secondary" onClick={() => void read()}>重新读取</button></>;
  if (!settings) return null;
  return <>
    <Header title="系统配置" subtitle="管理本机模型连接、提示词版本、15个平台地址和调用记录。" action={<button className="secondary" onClick={() => void read()} disabled={!!busy}>刷新配置</button>} />
    {error && <div className="error" role="alert">{error}</div>}{message && <div className="success" role="status">{message}</div>}
    <Panel title="运行状态"><div className="settings-status-grid"><div><span>当前模型</span><strong>{settings.runtime.model || '未指定'}</strong></div><div><span>运行模式</span><strong>{modelLabel(settings.model.provider)}</strong></div><div><span>数据库</span><strong>{settings.runtime.database ? '正常' : '不可用'}</strong></div><div><span>机构数据授权</span><strong>{settings.runtime.allowInstitution ? '已允许' : '未允许'}</strong></div></div><p className="muted">配置接口仅接受本机回环请求，API Key 只在服务器本机加密保存，不会回显、写入浏览器存储或前端构建包。</p></Panel>
    <Panel title="大模型配置" extra={<span className="small-tag">{settings.model.hasKey ? '已保存 API Key' : '未保存 API Key'}</span>}><p className="muted">选择供应商后会自动填写常用接口地址和模型示例。地址与模型以供应商当前文档为准。</p><div className="model-presets">{modelPresets.map(preset => <button type="button" key={preset.id} className={'model-preset' + (activePreset?.id === preset.id ? ' active' : '')} onClick={() => applyPreset(preset)}><strong>{preset.label}</strong><span>{preset.provider === 'mock' ? '本地演示' : 'OpenAI 兼容'}</span></button>)}</div>{activePreset && <p className="settings-guide">配置引导：{activePreset.guide}{activePreset.url && <> <a href={activePreset.url} target="_blank" rel="noreferrer">打开控制台</a></>}</p>}<div className="settings-form-grid"><label>供应商<select value={model.provider} onChange={e => { const preset = modelPresets.find(item => item.provider === e.target.value); if (preset) applyPreset(preset); }}><option value="mock">Mock 演示</option>{modelPresets.filter(item => item.provider !== 'mock').map(item => <option key={item.provider} value={item.provider}>{item.label}</option>)}</select></label><label>模型名称<input value={model.model} placeholder="例如 qwen-plus" onChange={e => { setTestResult(''); setModel({ ...model, model: e.target.value }); }} /></label><label className="settings-wide">HTTPS 基础地址<input value={model.base} placeholder="https://api.example.com/v1" onChange={e => { setTestResult(''); setModel({ ...model, base: e.target.value }); }} /></label><label className="settings-wide">API Key<input type="password" value={model.key} placeholder={settings.model.hasKey ? '已保存，留空表示沿用' : '仅在本机输入'} onChange={e => { setTestResult(''); setModel({ ...model, key: e.target.value }); }} autoComplete="off" /></label></div><div className="dialog-actions"><button className="secondary" disabled={!!busy} onClick={() => void testModel()}>{busy === 'test' ? '测试中…' : '测试连接'}</button><button className="primary" disabled={!!busy} onClick={() => void saveModel()}>{busy === 'model' ? '保存中…' : '保存模型配置'}</button><button className="secondary" disabled={!!busy} onClick={() => void restoreMock()}>恢复 Mock</button></div>{testResult && <p className="settings-result" role="status">{testResult}</p>}{settings.model.locked && <p className="form-error">当前密钥无法解密。请重新输入 API Key 后保存，旧密钥不会被回显。</p>}<div className="guide-steps"><span><b>1</b> 选择供应商</span><span><b>2</b> 创建并粘贴 API Key</span><span><b>3</b> 测试连接后保存</span></div></Panel>
    <Panel title="提示词工程" extra={<span className="small-tag">后端自动追加 Schema、业务数据和安全约束</span>}><div className="settings-tabs" role="tablist" aria-label="提示词类型">{(Object.keys(promptLabels) as PromptKind[]).map(kind => <button key={kind} role="tab" aria-selected={promptKind === kind} className={promptKind === kind ? 'active' : ''} onClick={() => { setPromptKind(kind); setHistoryChoice(''); }}>{promptLabels[kind]}</button>)}</div><div className="settings-form-grid"><label className="settings-wide">System Prompt<textarea rows={8} value={prompt.system} onChange={e => updatePrompt('system', e.target.value)} /></label><label className="settings-wide">User Prompt 模板<textarea rows={8} value={prompt.user} onChange={e => updatePrompt('user', e.target.value)} /></label></div><div className="settings-history-row"><label>历史版本<select value={historyChoice} onChange={e => selectHistory(e.target.value)}><option value="">选择历史版本</option>{promptHistory.map(item => <option key={item.version} value={item.version}>{promptVersionLabel(item)}</option>)}</select></label><span className="muted">当前版本 {latestPrompt(settings, promptKind).version}</span></div><div className="dialog-actions"><button className="primary" disabled={!!busy} onClick={() => void savePrompt()}>保存{promptLabels[promptKind]}提示词</button></div><p className="muted">提示词保存后会进入版本历史。生成时会经过结构化 JSON 解析、Schema 校验、业务引用校验和人工审核。</p></Panel>
    <Panel title="平台地址与权限" extra={<span className="small-tag">已配置 {configuredEndpoints}/15 · 已启用权限 {enabledPermissions}/45</span>}><p className="muted">每个平台单独保存 HTTPS 地址，并分别控制数据导入、公益选题和运营报告权限。地址字段不保存平台凭据。</p><div className="platform-settings-grid">{platformRegistry.map(item => <div className="platform-card" key={item.key}><div className="platform-card-head"><strong>{item.name}</strong><span>{item.group}</span></div><input aria-label={item.name + '接口地址'} value={platforms.endpoints[item.key] || ''} placeholder="https://" onChange={e => updateEndpoint(item.key, e.target.value)} /><div className="permission-list"><label><input type="checkbox" checked={platforms.permissions[item.key]?.import ?? true} onChange={e => updatePermission(item.key, 'import', e.target.checked)} />导入</label><label><input type="checkbox" checked={platforms.permissions[item.key]?.topic ?? true} onChange={e => updatePermission(item.key, 'topic', e.target.checked)} />选题</label><label><input type="checkbox" checked={platforms.permissions[item.key]?.report ?? true} onChange={e => updatePermission(item.key, 'report', e.target.checked)} />报告</label></div></div>)}</div><div className="dialog-actions"><button className="primary" disabled={!!busy} onClick={() => void savePlatforms()}>保存平台地址与权限</button></div><p className="muted">权限会在后端生成和导入接口再次校验，前端设置只负责展示和提交。</p></Panel>
    <Panel title="模型调用记录" extra={<span className="settings-event-tools"><span className="small-tag">最近 {settings.events.length} 条</span><button className="secondary" disabled={!!busy} onClick={() => void refreshEvents()}>{busy === 'events' ? '刷新中…' : '刷新记录'}</button></span>}>{settings.events.length === 0 ? <div className="empty">暂无调用记录。点击“测试连接”或完成一次 AI 生成后会显示。</div> : <div className="settings-events">{settings.events.map((event, index) => <div className="settings-event-row" key={event.created_at + (event.request_id || index)}><div className="settings-event-head"><strong>{eventLabels[event.kind] || event.kind}</strong><span>{new Date(event.created_at).toLocaleString('zh-CN')}</span></div><div className="muted">模型 {event.model || '未指定'} · 结果 {event.outcome}{event.elapsed_ms == null ? '' : ' · ' + event.elapsed_ms + ' ms'}{event.error_code ? ' · ' + event.error_code : ''}</div></div>)}</div>}</Panel>
  </>;
}
