# 真实公开数据快照（契约 V0.2）

来源：首周交付包 `李彦颜_首轮交付物_V0.2/`

| 文件 | 来源 | 条数 | 说明 |
|---|---|---|---|
| `channels.json` | `contracts/real_data/channels.json` | 15 | 郭宇账号台账，经李彦颜转换为契约 JSON；`data_status=public` |
| `cases.json` | `contracts/real_data/cases.json` | 15 | 张红公开抖音案例，`collected_at` 已转 ISO 8601 |
| `topics.json` | `analysis_results.json` | 3 | 离线最小 AI 验证输出，`review_status=pending` |
| `posts.json` / `metrics.json` / `plans.json` | 无 | 0 | 首轮未导入；空数组，未用 DEMO 数据填充 |

约束：

- 真实数据与 DEMO 分目录存放；页面切换数据源时不得混用。
- 真实数据只读：账号新增/编辑只在 DEMO 模式下可用，避免把 `public` 记录改成本地 `demo`。
- 本快照用于首周联调演示，不是平台 API 实时数据；指标口径与更新时间以李彦颜 `validation_notes.md` 为准。
- 如果 `real_data` 更新，重新复制本目录六份 JSON，并同步运行 `npm test` 中的真实数据校验；若条数变化，同时更新 `tests/data-sources.test.mjs` 的期望值。
