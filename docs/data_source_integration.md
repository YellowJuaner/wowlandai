# 前端与 V0.2 真实数据联调说明

更新：2026-11-30｜契约：李彦颜 V0.2（预检版）｜范围：黄小娟首周 Web 原型

## 1. 联调目标

把李彦颜 V0.2 的 `contracts/real_data/` 与 `analysis_results.json` 接入现有六页原型，同时保留随包 DEMO 演示能力，做到：

- 同一套页面、同一个读取入口，可在 DEMO 与真实公开数据之间切换；
- 真实数据只读，不把 `public` 记录改成本地 `demo`；
- 真实数据缺失的 Post / Metric / Plan 用明确空状态表达，不拿 DEMO 数据冒充；
- 第二周接正式 API 时只改数据层，不改页面组件。

## 2. 数据源与文件

| 数据源 | 路径 | 内容 | 可写 |
|---|---|---|---|
| DEMO | `frontend/src/mock/*.json` | V0.1 六类对象 DEMO 样例 | 账号新增/编辑写 localStorage |
| 真实公开数据 | `frontend/src/mock/real/*.json` | 15 个账号、15 条案例、3 条离线 AI 选题；Post/Metric/Plan 为空数组 | 只读 |

真实快照来源：首周交付包 `李彦颜_首轮交付物_V0.2/`

- `contracts/real_data/channels.json` → `mock/real/channels.json`
- `contracts/real_data/cases.json` → `mock/real/cases.json`
- `analysis_results.json` → `mock/real/topics.json`
- `posts.json` / `metrics.json` / `plans.json`：空数组，未用 DEMO 填充

来源、条数与更新方法见 `frontend/src/mock/real/README.md`。

## 3. 前端实现

### 3.1 数据层

`frontend/src/services/data.ts` 导出：

```ts
export type DataSource = 'demo' | 'real';
export const DATA_SOURCE_META: Record<DataSource, {...}>;
export async function loadData(source?: DataSource): Promise<ContractData>;
```

- `loadData('demo')`：读取 DEMO 六份 JSON，并叠加浏览器本地账号编辑（key 仍为 `qizhi-demo-channels-v01`）。
- `loadData('real')`：直接返回 V0.2 真实快照，不叠加任何本地覆盖层。
- `DATA_SOURCE_META` 统一提供页面徽标、顶栏说明、侧栏版本和加载文案，避免各页面硬编码“DEMO”。

页面仍只依赖 `ContractData` 六类数组，没有为真实数据新增字段或分支数据结构。

### 3.2 交互与只读约束

- 侧边栏“数据源”分组提供 `DEMO 样例` / `真实公开数据 V0.2` 两个按钮，选择写入 `localStorage` 的 `qizhi-data-source-v02`，刷新后保持。
- 真实模式下：
  - 账号页隐藏“新增账号”和“编辑”，详情显示“公开信息”“首轮未导入 Post 记录”；
  - 案例详情展示原始指标、传播特征、参考价值和可点击原文链接；
  - AI 选题展示 `review_status=pending`、证据案例标题与局限；
  - 概览、日历、传播分析对缺失集合显示解释性空状态。
- DEMO 模式下原有账号新增/编辑、URL 校验、本地保存行为不变。

## 4. 第二周接正式 API

页面不需要改，只替换 `loadData()` 内部实现，例如：

```ts
const API = import.meta.env.VITE_API_BASE ?? '/api/v1';
export async function loadData(source: DataSource): Promise<ContractData> {
  if (source === 'demo') return demoSources();
  const [channels, posts, cases, metrics, topics, plans] = await Promise.all(
    ['channels', 'posts', 'cases', 'metrics', 'topics', 'plans'].map(async (name) => {
      const res = await fetch(`${API}/${name}`);
      if (!res.ok) throw new Error(`${name} 读取失败：${res.status}`);
      return res.json();
    }),
  );
  return { channels, posts, cases, metrics, topics, plans };
}
```

接入前需李彦颜确认接口分页、空值（`null`）和错误结构；真实写入需要权限与审核，不在首周范围。

## 5. 验证

```powershell
cd Qizhi_AI_Operations\frontend
npm test
npm run build
npm run dev
```

- `npm test`：6 项通过（3 项 DEMO + 3 项 V0.2 真实快照：条数/来源、ID 与引用、来源链接与 null 口径）。
- 浏览器联调 19 项通过，截图见 `screenshots/real-overview.png`、`real-accounts.png`、`real-cases.png`、`real-topics.png`；详细记录见 `docs/test_report.md` 的“V0.2 真实数据联调”一节。

## 6. 已知边界

- 真实快照没有 Post / Metric / Plan，因此无法演示“内容→传播→复盘”的完整链路；这是数据缺口，不是前端隐藏。
- V0.2 未提供 Channel `updated_at` / `source_note` 与 Topic 目标受众，页面继续显示“待确认”。
- 真实数据为 2026-11-30 快照，不是平台实时数据；互动数值会随平台变化。
- 浏览器本地编辑只属于 DEMO，不会写回真实快照或契约。
