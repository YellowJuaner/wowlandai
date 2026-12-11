import { useEffect, useState } from 'react';
import { Panel, useSource } from '../ui';
import type { ContractData } from '../types/contract';
import { api } from '../services/api';
interface Note {id:string;post_id:string;body:string;source_ref:string;created_at:string}
export default function OperationsNotes({data}:{data:ContractData}) {
  const {source}=useSource();const [notes,setNotes]=useState<Note[]>([]);
  const [post,setPost]=useState('');const [text,setText]=useState('');const [ref,setRef]=useState('');const [message,setMessage]=useState('');
  useEffect(()=>{let active=true;setNotes([]);setPost('');setMessage('');api<Note[]>(`/notes?space=${source}`).then(r=>{if(active)setNotes(r);}).catch(e=>{if(active)setMessage(e.message);});return()=>{active=false;};},[source]);
  return <Panel title="运营记录（服务端保存）"><p className="muted">记录事实核对、交接或复盘说明；不改变正式审核状态，不替代授权。仅填写脱敏说明和证据编号。</p>
    <label className="block-label">关联作品<select value={post} onChange={e=>setPost(e.target.value)}><option value="">请选择已保存作品</option>{data.posts.map(p=><option key={p.post_id} value={p.post_id}>{p.title}</option>)}</select></label>
    <label className="block-label">记录<textarea value={text} maxLength={2000} onChange={e=>setText(e.target.value)} /></label>
    <label className="block-label">来源或交接编号<input value={ref} maxLength={200} onChange={e=>setRef(e.target.value)} /></label>
    <button disabled={!post||!text.trim()||!ref.trim()} onClick={async()=>{setMessage('');try{const note=await api<Note>('/notes',{space:source,post_id:post,text,source_ref:ref});setNotes(r=>[note,...r]);setText('');setMessage('记录已保存。');}catch(e){setMessage(e instanceof Error?e.message:'保存失败');}}}>保存运营记录</button>
    {message&&<p role="status">{message}</p>}{notes.map(n=><div className="plan-review" key={n.id}><b>{n.post_id}</b><p>{n.body}</p><small>{n.created_at} · 来源：{n.source_ref}</small></div>)}
  </Panel>;
}
