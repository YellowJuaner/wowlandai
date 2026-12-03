/** 页面共用的上下文与小组件。App.tsx 和 src/pages/* 共同使用。 */
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { DATA_SOURCE_META } from './services/data';
import type { DataSource } from './services/data';
import type { ContractData } from './types/contract';
import type { ExtensionData, PlanReview, TopicValidation } from './types/extension';
import { EMPTY_EXTENSION } from './types/extension';

export const SourceContext = createContext<{ source: DataSource; setSource: (source: DataSource) => void }>({
  source: 'demo',
  setSource: () => undefined,
});
export const useSource = () => useContext(SourceContext);

export interface ExtensionContextValue {
  ext: ExtensionData;
  updatePlanReview: (review: PlanReview) => void;
  updateTopicValidation: (validation: TopicValidation) => void;
}
export const ExtensionContext = createContext<ExtensionContextValue>({ ext: EMPTY_EXTENSION, updatePlanReview: () => undefined, updateTopicValidation: () => undefined });
export const useExtension = () => useContext(ExtensionContext);

export type PageProps = { data: ContractData };

export const blank = (value: string | number | null | undefined) => value === null || value === undefined || value === '' ? '暂无数据' : String(value);
export const date = (value: string | null | undefined) => value ? value.slice(0, 10) : '暂无日期';

export function SourceBadge() {
  const { source } = useSource();
  return <span className={source === 'real' ? 'source-chip' : 'demo-chip'}>{DATA_SOURCE_META[source].badge}</span>;
}

/** 扩展层（契约建议）功能的统一标识。 */
export function ProposalBadge() {
  return <span className="proposal-chip" title="字段为前端契约建议，待李彦颜确认后迁入 contracts/">契约建议 · 待确认</span>;
}

export function Header({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return <div className="page-head"><div><div className="eyebrow">齐志公益 · 运营工作台</div><h1>{title}</h1><p>{subtitle}</p></div><div className="head-action">{action}</div></div>;
}

export function Panel({ title, children, extra }: { title: string; children: ReactNode; extra?: ReactNode }) {
  return <section className="panel"><div className="panel-head"><h2>{title}</h2>{extra}</div>{children}</section>;
}

export function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}

export function Stat({ label, value, note }: { label: string; value: number | string; note: string }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>;
}

/** 真实数据模式下扩展功能的统一空状态。 */
export function PendingContract({ what }: { what: string }) {
  return <Empty text={`真实数据模式暂无${what}：该对象为契约建议，待李彦颜确认字段、机构授权试点账号数据并通过“数据导入”入库后显示。切换到 DEMO 样例可查看效果。`} />;
}
