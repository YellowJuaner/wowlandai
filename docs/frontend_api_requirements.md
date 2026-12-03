# 前端数据接入说明（首轮）

## 当前接入

- 契约来源：`contracts/` 的 V0.1 建议接口与李彦颜 V0.2 修订（结构未变，新增 `real_data/`）。前端的 `src/types/contract.ts` 仅是相同字段的 TypeScript 映射。
- `frontend/src/mock/*.json` 是 `contracts/examples/*.json` 的 DEMO 快照；`frontend/src/mock/real/*.json` 是 V0.2 `real_data/` 与 `analysis_results.json` 的真实公开快照。`src/services/data.ts` 集中导入并提供 `loadData(source)`。页面不直接读取各个 JSON。
- `loadData(source: 'demo' | 'real'): Promise<ContractData>` 返回 `channels`、`posts`、`cases`、`metrics`、`topics`、`plans` 六个数组。真实模式只读，不叠加浏览器本地账号编辑；首周没有正式 API，也没有机构授权后台数据。
- 账号新增和编辑由 `saveChannels()` 存到当前浏览器的 localStorage。再次刷新仍可看到，但其他设备不可见，也不会写回 `contracts/`。不应当作正式业务记录。
- 必填字段会做轻量检查；正式导入需要按 JSON Schema 及跨表引用完整校验。未知数字保持 `null`，界面应显示“暂无数据”。

## 接入约定

| 对象 | 关联 | 前端用途 |
|---|---|---|
| Channel | `channel_id` | 账号列表、平台筛选、状态 |
| Post | `channel_id -> Channel.channel_id` | 历史内容、近期发布 |
| Case | `case_id` | 案例列表与选题依据 |
| Metric | `post_id -> Post.post_id` | 传播统计；同平台同口径比较 |
| Topic | `evidence_case_ids -> Case.case_id` | AI 选题建议与证据 |
| Plan | `channel_id`、可选 `topic_id`、`post_id` | 运营日历与人工发布状态 |

未来接口可按契约 README 建议的 `/api/v1/channels` 等资源设计。前端保留 `loadData()` 作为唯一入口，后续可替换其内部实现。账号写入需补正式 API 和权限后再替换 localStorage。

## V0.2 真实数据接入（2026-11-30）

| 项 | 实现 |
|---|---|
| 快照位置 | `frontend/src/mock/real/`：`channels.json` 15 条、`cases.json` 15 条、`topics.json` 3 条；`posts/metrics/plans.json` 为空数组 |
| 数据来源 | 首周交付包 `李彦颜_首轮交付物_V0.2/contracts/real_data/` 与根目录 `analysis_results.json` |
| 读取入口 | `loadData('real')`；`DATA_SOURCE_META.real` 提供界面标签 |
| 写入 | 不支持；真实模式隐藏账号新增/编辑，不叠加 localStorage |
| 数据状态 | 全部 `public`；Topic `review_status=pending`，须人工复核 |
| 缺失集合 | Post / Metric / Plan 用解释性空状态，禁止用 DEMO 数据补齐 |

第二周若改为正式 API，建议按 `/api/v1/{resource}` 返回与 `ContractData` 同构的数组；前端只替换 `loadData()` 内部实现。

## 验证与交接

1. 李彦颜确认契约版本后，比较 `contracts/examples` 与 `frontend/src/mock`，更新快照并测试构建。
2. 新数据先运行 `contracts/validate_examples.py` 相同规则的 Schema 与引用校验，再接前端。
3. 张红案例与郭宇账号资料各自标注来源、采集时间、`data_status`，不得将 DEMO 数值与真实数据混在同一统计结论中。
4. `Metric.views`、`reads`、`likes` 等按原平台口径展示，不推算月捐转化。
