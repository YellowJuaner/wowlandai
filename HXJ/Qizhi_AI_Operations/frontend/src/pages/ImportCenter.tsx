import { commitRows, previewRows, getTemplate, formatApiError, type ImportKind, type Preview, type Receipt } from '../services/ai';
import { formatIssueReason } from '../services/apiResponse';
import { useState } from 'react';
import { Header, Panel, SourceBadge, ProposalBadge, Empty } from '../ui';
import type { PageProps } from '../ui';
import { IMPORT_SPECS, templateCsv, validateImport } from '../services/importer';
import type { ImportResult } from '../services/importer';
import { DEMO_EXT_POSTS } from '../services/extension';
import { useSource } from '../ui';

function download(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export default function ImportCenter({ data, onImported }: PageProps & ImportProps) {
  const { source } = useSource();
  const [specKey, setSpecKey] = useState(IMPORT_SPECS[0].key);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [readError, setReadError] = useState('');
  const spec = IMPORT_SPECS.find(s => s.key === specKey)!;
  const refs = {
    posts: new Set([...data.posts.map(p => p.post_id), ...(source === 'demo' ? DEMO_EXT_POSTS.map(p => p.post_id) : [])]),
    channels: new Set(data.channels.map(c => c.channel_id)),
    topics: new Set(data.topics.map(t => t.topic_id)),
  };
  const onFile = async (file: File | undefined) => {
    setResult(null); setReadError('');
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setReadError('文件超过 2 MB，请按周或按账号拆分后再导入。'); return; }
    setFileName(file.name);
    try { setResult(validateImport(await file.text(), spec, refs)); } catch { setReadError('读取失败：请确认文件为 UTF-8 编码的 CSV。'); }
  };
  const errors = result?.issues.filter(i => i.level === 'error') ?? [];
  const warnings = result?.issues.filter(i => i.level === 'warning') ?? [];
  const shownCols = result ? result.header.filter(h => spec.columns.includes(h)) : [];
  return <>
    <Header title="数据导入" subtitle="运营人员从自家账号后台（如抖音创作者中心“数据中心”）导出或抄录数据，按模板整理成 CSV 后上传，逐行校验。" action={<><ProposalBadge /><SourceBadge /></>} />
    <div className="notice">只处理已获授权、已脱敏的数据。请勿上传密码、令牌或个人信息。未知值留空，不能用 0 代替。</div>
    <InstitutionImport onImported={onImported} />
    <h2>本机 CSV 校验</h2>
    <p className="muted">以下原有模板只在浏览器内预览，不会入库。正式导入请使用上方机构模板。</p>
    <Panel title="1. 选择导入对象并下载模板">
      <div className="filters">
        <label>导入对象<select value={specKey} onChange={e => { setSpecKey(e.target.value); setResult(null); setFileName(''); }}>{IMPORT_SPECS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
        <button className="secondary" onClick={() => download(`${spec.key}_template.csv`, templateCsv(spec))}>下载空白模板</button>
      </div>
      <p className="muted">列：{spec.columns.map(c => spec.required.includes(c) ? `${c}*` : c).join('，')}（* 为必填）。{spec.contract ? '该对象属于正式契约 V0.2。' : '该对象为契约建议，入库前需李彦颜确认字段。'}</p>
    </Panel>
    <Panel title="2. 上传 CSV 并校验">
      <label className="file-drop">选择 CSV 文件<input type="file" accept=".csv,text/csv" onChange={e => onFile(e.target.files?.[0])} /></label>
      {readError && <p className="form-error" role="alert">{readError}</p>}
      {result && <div className="import-summary">
        <b>{fileName}</b>
        <span>共 {result.records.length} 行</span>
        <span className="ok">可导入 {result.okRows} 行</span>
        <span className={result.errorRows ? 'bad' : ''}>有错误 {result.errorRows} 行</span>
        <span className={warnings.length ? 'warn' : ''}>提醒 {warnings.length} 条</span>
      </div>}
    </Panel>
    {result && <Panel title="3. 校验结果" extra={<button className="secondary" disabled={!result.issues.length} onClick={() => download(`${spec.key}_issues.csv`, `﻿行号,字段,级别,说明\r\n${result.issues.map(i => [i.row, i.field, i.level === 'error' ? '错误' : '提醒', `"${i.message.replace(/"/g, '""')}"`].join(',')).join('\r\n')}`)}>下载问题清单</button>}>
      {result.issues.length ? <div className="table-wrap"><table><thead><tr><th>行号</th><th>字段</th><th>级别</th><th>说明</th></tr></thead><tbody>
        {[...errors, ...warnings].slice(0, 200).map((i, k) => <tr key={k}><td>{i.row}</td><td>{i.field || '—'}</td><td><span className={i.level === 'error' ? 'level-tag level-below' : 'level-tag level-insufficient'}>{i.level === 'error' ? '错误' : '提醒'}</span></td><td>{i.message}</td></tr>)}
      </tbody></table></div> : <Empty text="全部通过校验。" />}
      {result.issues.length > 200 && <p className="muted">仅显示前 200 条，完整清单请下载。</p>}
    </Panel>}
    {result && result.records.length > 0 && <Panel title="4. 数据预览（前 20 行）">
      <div className="table-wrap"><table><thead><tr>{shownCols.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>
        {result.records.slice(0, 20).map((r, k) => <tr key={k}>{shownCols.map(c => <td key={c}>{r[c] === null || r[c] === undefined ? <span className="muted">空</span> : String(r[c])}</td>)}</tr>)}
      </tbody></table></div>
    </Panel>}
  </>;
}
type ImportProps = { onImported: () => Promise<void> };
const kinds = { accounts:'账号', content:'内容', metrics:'指标', cases:'案例' };
function InstitutionImport({onImported}: ImportProps) {
  const [kind, setKind] = useState<ImportKind>('accounts');
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const columns = Object.keys(preview?.rows[0] ?? {});
  const reset = (next?: File) => {
    setFile(next); setPreview(undefined); setReceipt(undefined); setError('');
  };
  async function run(action: 'template' | 'preview' | 'commit') {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (action === 'template') {
        const template = await getTemplate(kind);
        download(template.filename, template.content);
      } else if (action === 'preview' && file) {
        reset(file);
        if (file.size > 2*1024*1024) throw Error('文件超过 2 MB，请拆分后重试。');
        setPreview(await previewRows(kind, await file.text(), /\.json$/i.test(file.name)));
      } else if (action === 'commit' && preview && !preview.failed && preview.successful) {
        const result = await commitRows(kind, preview.preview_token);
        setReceipt(result); setPreview(undefined);
        try { await onImported(); }
        catch (e) { setError('已入库，刷新机构数据失败，请重新加载页面。' + formatApiError(e)); }
      }
    } catch (e) { setError(formatApiError(e)); }
    finally { setBusy(false); }
  }
  return <Panel title="机构数据导入" extra={<span className="small-tag">CSV / JSON · 2 MB</span>}>
    <p className="muted">账号、内容、指标依次导入，案例可单独导入。预览会将文件发送至后端，确认后写入机构库。切换至“机构授权数据”查看结果。</p>
    <div className="filters">
      <label>机构模板<select disabled={busy} value={kind} onChange={e=>{setKind(e.target.value as ImportKind); reset();}}>{Object.entries(kinds).map(([k,label])=><option key={k} value={k}>{label} · {k}</option>)}</select></label>
      <button className="secondary" disabled={busy} onClick={()=>run('template')}>下载机构模板</button>
      <label>选择 JSON/CSV 文件<input key={kind} disabled={busy} type="file" accept=".json,.csv" onChange={e=>reset(e.target.files?.[0])}/></label>
      <button className="secondary" disabled={busy || !file} onClick={()=>run('preview')}>预览并校验</button>
    </div>
    {busy && <p role="status">正在处理…</p>}
    {error && <p className="form-error trace-line" role="alert">{error}</p>}
    {preview && <>
      <div className="import-summary"><b>共 {preview.total} 行</b><span className="ok">可入库 {preview.successful} 行</span><span className={preview.failed ? 'bad' : ''}>失败 {preview.failed} 行</span><span>跳过 {preview.skipped} 行</span></div>
      <p className="muted trace-line">预览请求 ID {preview.request_id} · 10 分钟内有效</p>
      {!!preview.issues.length && <div className="table-wrap"><table><caption>校验问题（最多 200 条，含表头计行）</caption><thead><tr><th>行号</th><th>字段</th><th>原因</th></tr></thead><tbody>{preview.issues.map((issue,i)=><tr key={i}><td>{issue.row}</td><td>{issue.field}</td><td>{formatIssueReason(issue.reason)}</td></tr>)}</tbody></table></div>}
      {!!columns.length && <div className="table-wrap"><table><caption>有效数据预览（前 20 行）</caption><thead><tr>{columns.map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{preview.rows.map((row,i)=><tr key={i}>{columns.map(k=><td key={k}>{String(row[k] ?? '—')}</td>)}</tr>)}</tbody></table></div>}
      <div className="dialog-actions"><button className="primary" disabled={busy || preview.failed > 0 || !preview.successful} onClick={()=>run('commit')}>确认入库</button></div>
    </>}
    {receipt && <div role="status" className="trace-line"><b>已入库 {receipt.successful} 行 · 失败 {receipt.failed} 行 · 跳过 {receipt.skipped} 行</b>
      <p>批次 ID {receipt.import_id}</p><p>预览请求 ID {receipt.preview_request_id}</p><p>入库请求 ID {receipt.request_id}</p></div>}
  </Panel>;
}
