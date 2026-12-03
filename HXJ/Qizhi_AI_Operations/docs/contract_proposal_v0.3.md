# 契约修订建议 V0.3（交李彦颜决定）

提出：黄小娟（前端）｜日期：2026-12-01｜状态：**建议，未生效**｜前端实现：`frontend/src/types/extension.ts`

按 AGENTS.md，`contracts/` 只能由李彦颜修订。下面这些字段已经在前端扩展层里用 DEMO 样例跑通，用来给第 2 周的数据看板、发布审核和数据导入做原型验证。请决定哪些进入正式契约，以及字段名、取值和是否必填。确认后，前端会把对应类型从 `extension.ts` 迁到 `contract.ts`，并按正式模板改导入校验。

## 一、扩展现有对象

| 对象 | 建议 | 理由 | 前端位置 |
|---|---|---|---|
| Plan | `status` 扩展为 `draft / pending_review / approved / scheduled / published / cancelled`；新增 `checklist`（字符串数组）、`reviewer_role` | A6：审核前必须完成检查清单；把“已审核”和“已排期”分开 | 发布与验证 |
| Topic | 新增 `validation_result`（`untested / supported / not_supported / inconclusive`）、`validation_post_ids`、`validation_note` | A9：复盘结论回写选题假设 | 发布与验证 |
| Post | 新增可空字段 `review_note`、`series` | A2 复盘结论；A11 合集和系列 | 数据看板 |
| Case | 新增可空字段 `account_type`（`官方 / 官方项目 / 第三方个人 / 第三方媒体 / 第三方企业 / 其他认证`） | 案例库现在靠解析 `features` 文字来筛选，换一种写法就会失效 | 公益案例库 |

## 二、新增对象

| 对象 | 字段 | 理由 |
|---|---|---|
| PostWindowMetric | `window_metric_id, post_id, window(24h/7d), collected_at, views, completion_rate, avg_watch_seconds, likes, comments, shares, saves, followers_gained, profile_visits, traffic_source, non_follower_ratio, import_batch_id, data_status` | A2 和 A3：固定观察窗口，保证同账号作品可比。`saves` 可以把张红目前写在 `features` 里的收藏数结构化 |
| ChannelSnapshot | `snapshot_id, channel_id, period_start, period_end, followers, followers_net, posts_count, views_total, profile_visits, collected_at, data_status` | A5：账号周看板。`collected_at` 也能回答账号缺“更新时间”的问题 |
| DonationSource | `donation_record_id, channel_id, period_start, period_end, entry_point, new_monthly_donors, source_system, data_status` | 渠道月捐转化。只接受月捐管理工具按渠道专属官方入口统计的新增人数；不含任何捐赠人个人信息 |

## 三、约定

1. 所有比例字段取值 0–1。导入时允许写成 `35%`，校验时会转换。
2. `traffic_source` 是 JSON 对象，表示各来源的占比，比如 `{"推荐":0.62,"关注":0.18}`。各项加起来应接近 1。
3. 观察窗口只取 `24h` 和 `7d` 两个值。`collected_at` 记录实际采集日期。
4. 计数类字段未知时留空。导入时如果遇到 0，会提醒确认它是平台显示的 0，而不是未知值。
5. 月捐记录要求“一个渠道对应一个专属入口”。没有专属入口的渠道，不记录、不计算。

## 四、需要你决定的问题

1. 上面的字段是全部进入 V0.3，还是先只收 Plan 审核状态和 PostWindowMetric 两项。
2. `traffic_source` 用 JSON 字段，还是拆成固定的 5 列，比如 `traffic_recommend`。拆开后 CSV 更好填。
3. 抖音和 B站后台实际能导出哪些字段，要等郭宇拿到试点账号的截图后再对一次。
4. DonationSource 是否放进契约，还是由机构月捐工具单独导出、只在看板里读取。
