# V1.0 API 契约（2026-12-02 冻结草案）

沿用现有 Node HTTP 服务、`/api` 代理、V0.2 ID 与六类实体；业务 API 使用 `/api/v1`。旧 V0.1/V0.2 JSON Schema 保留原样，V1.0 扩展字段在业务库独立保存。前端以 typed fetch 调用；服务端检查会话与写权限。开发脚本的本机免登录仅用于 `127.0.0.1`。

## 响应与错误

- 集合：`{items: [], total: number}`；单项：JSON 对象；错误：`{error: string, code?: string, details?: unknown}`。
- 日期和时间用 ISO 8601；默认展示时区 `Asia/Shanghai`。未知值为 `null`，不得替成 0。
- `source_type`: `public_snapshot | official_api | file_import | manual | mock`；`verification_status` 与平台授权状态独立。
- DEMO 与业务库隔离。15 账号、15 案例作为有来源的公开种子导入，重复启动不增行；原始快照不可写回。

## 资源

| 路由 | 方法 | 主要用途 |
|---|---|---|
| `/api/v1/bootstrap` | GET | 一次读取 channels, posts, cases, metrics, topics, plans；供现有页面增量切换 |
| `/api/v1/channels` | GET/POST | 业务账号列表/创建；公开记录可在业务库补充字段 |
| `/api/v1/channels/:id` | GET/PATCH | 账号详情/更新；保留 `channel_id` |
| `/api/v1/posts` | GET/POST | 作品列表/补录；可按 channel/date 过滤 |
| `/api/v1/metrics` | GET/POST | 长表指标查询/补录；不可混合口径聚合 |
| `/api/v1/cases` | GET | 案例与来源 |
| `/api/v1/cases/:id` | PATCH | 案例审核/补充，不修改原始快照 |
| `/api/v1/plans` | GET/POST | 运营计划查询/创建 |
| `/api/v1/plans/:id` | PATCH | 状态、反馈等更新 |
| `/api/v1/imports/preview` | POST | CSV/XLSX 预览、字段映射、校验与错误行；不写库 |
| `/api/v1/imports` | POST/GET | 提交经校验批次/查询导入记录；按文件内容和映射哈希幂等 |
| `/api/v1/donations` | GET/POST | 脱敏月捐汇总；不接受个人流水 |
| `/api/v1/donations/summary` | GET | 按项目/筹款平台/指标/单位/定义分组；仅可比两期人数给净变化/增长率 |
| `/api/v1/reports` | GET/POST | 确定性运营报告与历史 |
| `/api/v1/ai/config` | GET | 扣子工作流是否获准/配置；不返回令牌 |
| `/api/v1/ai/runs` | GET/POST | AI 任务类型、证据、状态与结果 |
| `/api/v1/ai/runs/:id` | GET/PATCH | 读取或审核 AI 结果 |
| `/api/v1/platforms` | GET | 四平台能力与授权状态；未授权不得显示已接入 |

指标用长表：`subject_type, subject_id, metric_key, value, unit, period_start, period_end, snapshot_at, aggregation_type, definition, source_type, source_ref, verification_status`。月捐汇总用 `period_start, period_end, project, fundraising_platform, metric_key, value, unit, definition, source_ref, attribution_status`。AI 结果用 `summary, evidence_ids, findings, limitations, recommendations, proposed_tasks, evaluation_metrics`。后端 Agent 可补充非破坏性的字段与错误码，跨角色改动由 Lead 协调。

AI 与报告都只读业务库证据；AI 不写计划，用户审核后由计划 API 创建。没有官方授权时平台路由只返回能力与待授权状态，不执行真实调用。

修改审计：GET /api/v1/{kind}/{id}/history 返回 {items}，每项含 changes（字段 before/after）和 created_at。业务 PATCH 与审计写入同一事务。报告、指标、月捐不可通用 PATCH，AI 仅允许受控审核状态修改。
