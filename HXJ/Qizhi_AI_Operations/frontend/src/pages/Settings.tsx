import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Header, Panel } from '../ui';
import { api } from '../services/api';

interface LlmSettingsView {
  source: 'ui_local' | 'env' | 'none';
  configured: boolean;
  is_local_endpoint: boolean;
  llm_base_url: string;
  llm_model: string;
  llm_json_mode: boolean;
  llm_timeout_ms: number;
  has_api_key: boolean;
  api_key_masked: string | null;
  coze_report_configured: boolean;
  coze_topic_configured: boolean;
}

interface TestResult {
  ok: boolean;
  status: number;
  partial?: boolean;
  message: string;
}

interface ProviderPreset {
  id: string;
  name: string;
  badge: string;
  baseUrl: string;
  model: string;
  needsKey: boolean;
  guide: string[];
}

const PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    badge: '推荐入门',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    needsKey: true,
    guide: [
      '打开 DeepSeek 开放平台（platform.deepseek.com）→ 左侧「API keys」→ 创建并复制密钥（通常以 sk- 开头）。',
      '接口地址已自动填为 https://api.deepseek.com/v1，模型名 deepseek-chat，支持严格 JSON 输出。',
      '将密钥粘贴到下方 API Key 输入框，点击「保存设置」后再点「测试接口连通」。',
    ],
  },
  {
    id: 'qwen',
    name: '通义千问（DashScope）',
    badge: '阿里云百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    needsKey: true,
    guide: [
      '登录阿里云百炼控制台 →「密钥管理」→ 创建并复制 API-KEY。',
      '请保持 OpenAI 兼容模式地址 https://dashscope.aliyuncs.com/compatible-mode/v1，推荐模型 qwen-plus 或 qwen-turbo。',
      '如遇部分百炼模型不兼容 JSON 模式，可在下方「高级参数」取消勾选严格 JSON 模式。',
    ],
  },
  {
    id: 'doubao',
    name: '火山方舟（豆包）',
    badge: '需填接入点 ID',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'ep-请替换为你的推理接入点ID',
    needsKey: true,
    guide: [
      '在火山方舟控制台 →「在线推理」创建推理接入点，复制以 ep- 开头的接入点 ID 填入「模型名称」（不能直接填中文模型名）。',
      '在「API Key 管理」创建密钥并填入下方 API Key。',
      '火山方舟通常不开放 /models 列表接口，测试连通若提示端点可达属正常现象，直接前往「运营报告」用 DEMO 试运行即可。',
    ],
  },
  {
    id: 'zhipu',
    name: '智谱清言（GLM）',
    badge: '响应快',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    needsKey: true,
    guide: [
      '登录智谱开放平台（open.bigmodel.cn）→「API 密钥」→ 复制完整密钥。',
      '推荐先用 glm-4-flash 进行 DEMO 调试，响应快且成本低。',
      '保存后可先点「测试接口连通」，再到「运营报告」页面生成 DEMO 报告。',
    ],
  },
  {
    id: 'ollama',
    name: '本机 Ollama',
    badge: '零费用 / 不出本机',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b',
    needsKey: false,
    guide: [
      '先在本机安装并启动 Ollama，然后在终端拉取轻量模型（例如：ollama pull qwen2.5:7b 或 qwen2.5:3b）。',
      '本机地址 http://127.0.0.1:11434/v1 无需填写 API Key，数据完全保留在本机。',
      '如果本机推理较慢，可在下方「高级参数」将超时时间调高至 90000 毫秒。',
    ],
  },
];

const SOURCE_LABEL: Record<LlmSettingsView['source'], string> = {
  ui_local: '界面本机配置（.local/llm-settings.json）',
  env: '环境变量（server/.env）',
  none: '未配置',
};

export default function Settings() {
  const [view, setView] = useState<LlmSettingsView | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string>('deepseek');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [jsonMode, setJsonMode] = useState(true);
  const [timeoutMs, setTimeoutMs] = useState('45000');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  const syncForm = (data: LlmSettingsView) => {
    setView(data);
    setBaseUrl(data.llm_base_url);
    setModel(data.llm_model);
    setJsonMode(data.llm_json_mode);
    setTimeoutMs(String(data.llm_timeout_ms));
    setApiKey('');
    setClearKey(false);
  };

  useEffect(() => {
    let active = true;
    api<LlmSettingsView>('/settings/llm')
      .then(data => { if (active) syncForm(data); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : '读取配置失败'); });
    return () => { active = false; };
  }, []);

  const applyPreset = (preset: ProviderPreset) => {
    setSelectedPreset(preset.id);
    setBaseUrl(preset.baseUrl);
    setModel(preset.model);
    setClearKey(!preset.needsKey);
    if (!preset.needsKey) setApiKey('');
    setError('');
    setStatus(`已填充「${preset.name}」推荐地址与模型名，请按上方引导核对后点击「保存设置」。`);
    setTestResult(null);
  };

  const activePreset = PRESETS.find(p => p.id === selectedPreset) ?? PRESETS[0];
  const isLocalInput = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(baseUrl.trim());

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setStatus(''); setTestResult(null);
    try {
      const parsedTimeout = Number.parseInt(timeoutMs, 10);
      const next = await api<LlmSettingsView>('/settings/llm', {
        llm_base_url: baseUrl.trim(),
        llm_model: model.trim(),
        llm_api_key: apiKey.trim() || undefined,
        clear_api_key: clearKey,
        llm_json_mode: jsonMode,
        llm_timeout_ms: Number.isFinite(parsedTimeout) ? parsedTimeout : 45000,
      });
      syncForm(next);
      setStatus('已保存至本机服务端私有配置并即时生效（无需重启服务）。');
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setTesting(true); setError(''); setTestResult(null);
    try {
      const result = await api<TestResult>('/settings/llm/test', {});
      setTestResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : '连通测试失败');
    } finally {
      setTesting(false);
    }
  };

  const handleReset = async () => {
    setBusy(true); setError(''); setStatus(''); setTestResult(null);
    try {
      const next = await api<LlmSettingsView>('/settings/llm/reset', {});
      syncForm(next);
      setStatus('已清除界面保存的配置（如存在 server/.env 则自动回退至环境变量配置）。');
    } catch (e) {
      setError(e instanceof Error ? e.message : '清除失败');
    } finally {
      setBusy(false);
    }
  };

  return <>
    <Header
      title="模型设置"
      subtitle="在界面中配置 OpenAI 兼容大模型或本机 Ollama 接口，保存于本机服务端私有目录并即时生效。"
      action={<NavLink to="/reports" className="secondary button-link">前往运营报告 →</NavLink>}
    />
    <div className="notice">
      安全边界：API Key 仅写入本机服务端私有文件（<code>.local/llm-settings.json</code>，已排除 Git），<b>不存入浏览器 localStorage、不回传明文、不进代码仓库</b>。保存后即时生效，无需重启服务；在未取得机构书面许可前，外部模型仅限 <b>DEMO 样例</b> 分区调试。
    </div>
    <div className="flow-strip" aria-label="设置引导步骤">
      <span><b>1</b>选择服务商预设</span>
      <span><b>2</b>填写 API Key（Ollama 可留空）</span>
      <span><b>3</b>保存并测试连通</span>
      <span><b>4</b>前往「运营报告」用 DEMO 试运行</span>
    </div>

    <Panel title="1. 快速选择常见服务商预设与获取指引" extra={<span className="muted">点击预设自动填充地址与模型</span>}>
      <div className="preset-grid">
        {PRESETS.map(p => (
          <button
            key={p.id}
            type="button"
            className={`preset-card${selectedPreset === p.id ? ' active' : ''}`}
            onClick={() => applyPreset(p)}
          >
            <b>{p.name}</b>
            <span className="small-tag">{p.badge}</span>
            <small>{p.model}</small>
          </button>
        ))}
      </div>
      <div className="guide-box" aria-label="当前服务商设置指引">
        <b>{activePreset.name} 设置引导：</b>
        <ol>
          {activePreset.guide.map((line, i) => <li key={i}>{line}</li>)}
        </ol>
      </div>
    </Panel>

    <Panel
      title="2. 大模型调用接口配置（服务端本机保存）"
      extra={<>
        <span className="small-tag">{view?.configured ? `已就绪 · ${view.llm_model}` : '未配置'}</span>{' '}
        <span className="small-tag">来源：{view ? SOURCE_LABEL[view.source] : '读取中…'}</span>
      </>}
    >
      <form onSubmit={handleSave}>
        <div className="form-grid">
          <label>
            接口基础地址（Base URL）*
            <input
              value={baseUrl}
              onChange={e => setBaseUrl(e.target.value)}
              placeholder="例如：https://api.deepseek.com/v1"
            />
            <small className="muted">云端须为 https://（自动拼接 /chat/completions）；本机 Ollama 填 http://127.0.0.1:11434/v1。</small>
          </label>
          <label>
            模型名称（Model）*
            <input
              value={model}
              onChange={e => setModel(e.target.value)}
              placeholder="例如：deepseek-chat / qwen-plus / qwen2.5:7b"
            />
            <small className="muted">火山方舟请填写 ep- 开头的推理接入点 ID。</small>
          </label>
          <label>
            API Key（仅写入本机服务端{isLocalInput ? ' · 本机可留空' : ' *'}）
            <input
              type="password"
              autoComplete="off"
              value={apiKey}
              disabled={clearKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder={view?.has_api_key ? `当前已保存：${view.api_key_masked}（留空则保留原密钥）` : (isLocalInput ? '本机 Ollama 可留空' : '粘贴你的测试 API Key')}
            />
            <small className="muted">
              {view?.has_api_key
                ? `服务端已安全保存密钥（${view.api_key_masked}），不会回传明文；不修改密钥时留空即可。`
                : '请仅使用个人或团队获准的测试密钥，切勿在聊天或 Git 中分享。'}
            </small>
          </label>
          <div className="settings-inline-check">
            {view?.has_api_key && (
              <label className="check">
                <input type="checkbox" checked={clearKey} onChange={e => { setClearKey(e.target.checked); if (e.target.checked) setApiKey(''); }} />
                保存时清除服务端已存 API Key
              </label>
            )}
          </div>
        </div>

        <details className="settings-advanced">
          <summary>高级参数（JSON 严格模式与超时时间）</summary>
          <div className="form-grid">
            <label className="check">
              <input type="checkbox" checked={jsonMode} onChange={e => setJsonMode(e.target.checked)} />
              启用 JSON 严格输出模式（<code>response_format: json_object</code>，默认开启；遇模型不兼容时可关闭）
            </label>
            <label>
              请求超时时间（毫秒，5000–120000）
              <input
                type="number"
                min={5000}
                max={120000}
                step={1000}
                value={timeoutMs}
                onChange={e => setTimeoutMs(e.target.value)}
              />
            </label>
          </div>
        </details>

        <div className="settings-actions">
          <button type="submit" className="primary" disabled={busy}>{busy ? '正在保存…' : '保存设置'}</button>
          <button type="button" className="secondary" disabled={testing || !view?.configured} onClick={handleTest}>{testing ? '正在检测…' : '测试接口连通'}</button>
          <button type="button" className="secondary" disabled={busy || view?.source !== 'ui_local'} onClick={handleReset}>清除界面配置</button>
          <NavLink to="/reports" className="text-link">前往运营报告试运行 →</NavLink>
        </div>
      </form>

      {error && <p className="error" role="alert">{error}</p>}
      {status && <p className="notice" role="status">{status}</p>}
      {testResult && (
        <p className={testResult.ok ? 'notice' : 'error'} role={testResult.ok ? 'status' : 'alert'}>
          {testResult.ok ? '连通检查通过：' : '连通检查未通过：'}{testResult.message}
        </p>
      )}
    </Panel>

    <Panel title="3. 选题与分析调用通道">
      <p>个人 API 同时用于 AI 选题和运营报告：{view?.configured ? '已配置，可在 DEMO 模式实测' : '请先保存配置'}。扣子是可选通道；未配置扣子不影响个人 API 调用。</p>
      <div className="detail-grid">
        <div>
          <span>扣子 REPORT 通道（server/.env）</span>
          <b>{view?.coze_report_configured ? '已配置' : '未配置（待机构扣子空间与运行权限）'}</b>
        </div>
        <div>
          <span>扣子 TOPIC 选题通道（可选）</span>
          <b>{view?.coze_topic_configured ? '已配置' : '未配置；使用个人 API 无需配置扣子'}</b>
        </div>
      </div>
      <ul className="guide-faq">
        <li><b>提示 401/403 鉴权失败</b>：请核对 API Key 是否复制完整、账号是否已实名/有余额，以及接口地址是否与该密钥所属平台一致。</li>
        <li><b>生成报告提示 INVALID_OUTPUT</b>：说明 API 已响应，但内容未通过证据或格式校验。系统最多请求模型纠正一次，仍不合格则不保存；这不是密钥连接失败。</li>
        <li><b>为什么「真实公开数据」分区禁用直连模型</b>：根据项目安全边界，未获机构书面外发许可前，真实数据禁止发送至外部模型；DEMO 分区可直接体验完整 6 节点工作流。</li>
        <li><b>后续机构开放扣子权限后怎么办</b>：在 <code>server/.env</code> 填入 <code>COZE_TOKEN</code> 和 <code>COZE_REPORT_WORKFLOW_ID</code> 重启服务端即可与直连工作流并存切换。</li>
      </ul>
    </Panel>
  </>;
}
