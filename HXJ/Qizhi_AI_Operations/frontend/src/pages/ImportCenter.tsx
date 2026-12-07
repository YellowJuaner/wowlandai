/**
 * A1 数据导入中心：上传运营人员从自家账号后台导出或抄录的 CSV，逐行校验后预览。
 * 首版只预览，不写入；入库方式待第 2 周后端 / 李彦颜确认。
 */
import { useState } from 'react';
import { Header, Panel, SourceBadge, Empty } from '../ui';
import type { PageProps } from '../ui';
import { IMPORT_SPECS, templateCsv, validateImport } from '../services/importer';
import type { ImportResult } from '../services/importer';
import { DEMO_EXT_POSTS } from '../services/extension';
import { useSource } from '../ui';
import { api } from '../services/api';

function download(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export default function ImportCenter({ data }: PageProps) {
  const { source } = useSource();
  const [specKey, setSpecKey] = useState(IMPORT_SPECS[0].key);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [readError, setReadError] = useState('');
  const [csvText, setCsvText] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const spec = IMPORT_SPECS.find(s => s.key === specKey)!;
  const refs = {
    posts: new Set([...data.posts.map(p => p.post_id), ...(source === 'demo' ? DEMO_EXT_POSTS.map(p => p.post_id) : [])]),
    channels: new Set(data.channels.map(c => c.channel_id)),
    topics: new Set(data.topics.map(t => t.topic_id)),
  };
  const onFile = async (file: File | undefined) => {
    setResult(null); setReadError(''); setSaved(''); setCsvText('');
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setReadError('文件超过 2 MB，请按周或按账号拆分后再导入。'); return; }
    setFileName(file.name);
    try { const text = await file.text(); setCsvText(text); setResult(validateImport(text, spec, refs)); } catch { setReadError('读取失败：请确认文件为 UTF-8 编码的 CSV。'); }
  };
  const errors = result?.issues.filter(i => i.level === 'error') ?? [];
  const warnings = result?.issues.filter(i => i.level === 'warning') ?? [];
  const shownCols = result ? result.header.filter(h => spec.columns.includes(h)) : [];

  return <>
    <Header title="数据导入" subtitle="运营人员从自家账号后台（如抖音创作者中心“数据中心”）导出或抄录数据，按模板整理成 CSV 后上传，逐行校验。" action={<><SourceBadge /></>} />
    <div className="notice">预览通过后可明确确认保存至本机 SQLite。DEMO 与真实数据分区保存；同一文件重复提交不新增，已有编号冲突拒绝覆盖。未知值请留空；不要提交个人信息或平台凭证。</div>
    <Panel title="1. 选择导入对象并下载模板">
      <div className="filters">
        <label>导入对象<select value={specKey} onChange={e => { setSpecKey(e.target.value); setResult(null); setFileName(''); }}>{IMPORT_SPECS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
        <button className="secondary" onClick={() => download(`${spec.key}_template.csv`, templateCsv(spec))}>下载空白模板</button>
      </div>
      <p className="muted">列：{spec.columns.map(c => spec.required.includes(c) ? `${c}*` : c).join('，')}（* 为必填）。正式契约 V0.3，来源：李彦颜_12.03交付/contracts；真实后台数据仍待机构导出。</p>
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
    {result && <Panel title="5. 确认保存">
      <label className="block-label">来源说明（填写脱敏文件编号、来源及统计周期，不填写个人信息）<input value={sourceNote} maxLength={200} onChange={e=>setSourceNote(e.target.value)} /></label>
      <p>保存分区：{source === 'demo' ? 'DEMO 演示' : '真实公开 / 获准数据'}。来源说明不代替机构授权。</p>
      <button disabled={saving || errors.length>0 || !result.records.length || !sourceNote.trim()} onClick={async()=>{
        setSaving(true);setReadError('');setSaved('');
        try { const batch = await api<{id:string;duplicate?:boolean}>('/import',{space:source,kind:spec.key,csv:csvText,source:sourceNote}); setSaved(`${batch.duplicate?'该文件已保存，未重复写入':'保存成功'}，批次 ${batch.id}。刷新页面读取最新数据。`); }
        catch(error){setReadError(error instanceof Error?error.message:'保存失败');}finally{setSaving(false);}
      }}>{saving?'正在保存…':'确认保存至本机数据库'}</button>
      {saved && <p role="status">{saved} <button className="link-button" onClick={()=>window.location.reload()}>刷新数据</button></p>}
    </Panel>}
  </>;
}
