import { useEffect, useState, type ReactNode } from 'react';
import { Panel, useSource } from '../ui';
import type { DataSource } from '../services/data';
import { getSystemStatus, formatApiError, type Decision, type GeneratedTopic, type GeneratedReport, type Page } from '../services/ai';

type RecordItem = GeneratedTopic | GeneratedReport;
const mode = (provider?: string) => provider === 'mock' ? 'Mock 模拟' : provider === 'openai-compatible' ? '真实模型' : '历史模式未知';
const status = {pending: '待审核', approved: '已通过', rejected: '已驳回'};
const recordId = (item: RecordItem) => 'topic_id' in item ? item.topic_id : item.report_id;

export function GenerationHistory<T extends RecordItem>({ title, list, review, form, children }: {
  title: string;
  list: (source: DataSource, page: number) => Promise<Page<T>>;
  review: (id: string, action: Decision) => Promise<T>;
  form: (busy: boolean, run: (create: () => Promise<T>) => void) => ReactNode;
  children: (item: T) => ReactNode;
}) {
  const { source } = useSource();
  const [page, setPage] = useState(1);
  const [version, refresh] = useState(0);
  const [result, setResult] = useState<Page<T>>();
  const [model, setModel] = useState('正在读取模型配置…');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const busy = loading || !!saving;
  useEffect(() => {
    let active = true;
    getSystemStatus().then(s => {
      if (active) setModel(`${mode(s.provider)} · ${s.model || '未指定模型'}${s.configured ? '' : ' · 服务端尚未配置完成'}`);
    }).catch(e => { if (active) setModel(formatApiError(e)); });
    return () => { active = false; };
  }, [version]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    list(source, page).then(data => { if (active) setResult(data); })
      .catch(e => { if (active) setError(formatApiError(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [list, source, page, version]);
  async function run(create: () => Promise<T>, id = '') {
    if (busy) return;
    setSaving(id || 'create');
    setError('');
    try {
      const item = await create();
      if (id) {
        setResult(prev => prev && {...prev, items: prev.items.map(x => recordId(x) === id ? item : x)});
      } else {
        setResult(prev => ({page: 1, page_size: 10, total: (prev?.total || 0) + 1,
          items: [item, ...(prev?.page === 1 ? prev.items.slice(0, 9) : [])]}));
        setPage(1);
        refresh(v => v + 1);
      }
    } catch (e) { setError(formatApiError(e)); }
    finally { setSaving(''); }
  }
  return <>
    <Panel title={title} extra={<span className="small-tag">{model}</span>}>
      {form(busy, run)}
      {saving === 'create' && <p role="status">正在生成并校验，请稍候…</p>}
      {error && <p className="form-error trace-line" role="alert">{error}</p>}
      <div className="filters">
        <span className="muted">{loading ? '读取历史中…' : result ? `当前来源共 ${result.total} 条 · 第 ${result.page} 页` : '历史读取失败'}</span>
        <button className="secondary" disabled={busy} onClick={() => refresh(v => v + 1)}>刷新历史</button>
        {result && (result.total > result.page_size || page > 1) && <>
          <button className="secondary" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>上一页</button>
          <button className="secondary" disabled={busy || page * result.page_size >= result.total} onClick={() => setPage(page + 1)}>下一页</button>
        </>}
      </div>
    </Panel>
    {result?.items.map(item => {
      const id = recordId(item);
      const title = 'topic_title' in item ? item.topic_title : item.report_title;
      return <Panel key={id} title={`生成记录 · ${title}`} extra={<span className="small-tag">{status[item.review_status]}</span>}>
        <p className="muted trace-line">{new Date(item.created_at).toLocaleString('zh-CN')} · {mode(item.provider)} · {item.model_name} · Prompt {item.prompt_version}{item.latency_ms != null && ` · ${item.latency_ms} ms`}</p>
        {children(item)}
        <p className="muted trace-line">生成请求 ID {item.request_id || '历史记录未提供'}</p>
        {item.reviewed_at && <p className="muted trace-line">审核时间 {new Date(item.reviewed_at).toLocaleString('zh-CN')} · 审核请求 ID {item.review_request_id || '未提供'}</p>}
        {item.review_status === 'pending' && <div className="dialog-actions">
          <button className="secondary" disabled={busy} onClick={() => run(() => review(id, 'reject'), id)}>驳回</button>
          <button className="primary" disabled={busy} onClick={() => run(() => review(id, 'approve'), id)}>审核通过</button>
        </div>}
      </Panel>;
    })}
  </>;
}
