# 产品功能架构｜首周 Web 原型

版本：首周预检版（2026-11-30）｜对应建议数据契约：V0.2（李彦颜 2026-11-30 预检版，结构未变）

> V0.2 更新：真实公开数据已接入前端数据源开关，见 `data_source_integration.md`。李彦颜对本文“本轮最需回复的四项”的回复见首周交付包 `李彦颜_首轮交付物_V0.2/contracts/CHANGELOG.md` 末尾；本轮不新增 Channel `updated_at/source_note` 与 Topic 目标受众字段。

## 目标与边界

工作台服务齐志公益少量运营人员，集中查看账号、内容计划、案例、选题依据和传播记录。第一周交付可运行的桌面端 Web 原型，重点验证账号管理与运营总览。其余页面提供清晰的路由、基本数据布局和后续接入位置。所有随包样例均为 **DEMO**，不代表机构实际运营效果。

产品分为三条业务线：① 账号与运营计划；② 公益案例与有依据的选题；③ 传播指标与渠道复盘。三线通过 Channel、Post、Case、Topic、Plan、Metric 六类对象关联，结构以 `contracts/` 为准。前端仅提交字段建议，不修改契约。

## 页面架构

| 页面 | 对应核心需求 | 用户主要操作 | 输入对象 | 显示或输出 | 优先级 | 首轮实现程度 |
|---|---|---|---|---|---|---|
| 运营总览 | 多平台管理；传播复盘 | 查看账号数、近期发布、待办、同口径指标及数据时间 | Channel、Post、Plan、Metric | 摘要、近期列表、状态提示 | P0 | 重点页面，读取统一样例；基础交互与导航 |
| 账号管理 | 多平台管理 | 搜索、平台筛选、新增、编辑、查看详情与关联内容入口 | Channel、Post | 账号台账与详情；首周改动仅为本地演示态 | P0 | 重点页面，完成基础交互 |
| 运营日历 | 多平台管理 | 浏览计划日期、平台、主题、角色和状态 | Plan，关联 Channel、Topic、Post | 计划列表或日历布局 | P0 业务能力；首周页面 P1 深度 | 基础页面和 DEMO 展示；不自动发布 |
| 公益案例库 | 内容研究与选题 | 浏览案例、查看出处与详情 | Case | 案例列表、事实字段和参考价值 | P0 业务能力；首周页面 P1 深度 | 基础布局；真实案例由张红提供 |
| AI 分析与选题 | 内容研究与选题 | 浏览建议、证据案例、理由、验证指标与局限 | Topic，关联 Case | 建议详情和审核状态 | P0 业务能力；首周页面 P1 深度 | 展示统一 DEMO JSON；不接 AI 服务 |
| 传播效果分析 | 传播复盘 | 查看内容数据、平台口径、采集日期 | Metric，关联 Post、Channel | 同平台可比指标与来源说明 | P0 业务能力；首周页面 P1 深度 | 基础图表或列表；不计算捐赠转化 |

## 核心流程

1. 运营人员维护账号台账（Channel），计划内容（Plan），人工审核并在外部平台发布；发布后补录内容（Post）。
2. 张红提供可追溯的公开公益案例（Case）；李彦颜的后续分析模块产生带 `evidence_case_ids` 的建议（Topic）。运营人员审核建议，选用后可关联到计划（Plan）。
3. 运营人员导入或录入获准的传播统计（Metric），按 `post_id → channel_id` 回看来源与渠道表现，再调整后续计划。指标按平台和原始口径展示，未知值为空，不把播放、阅读、互动推断成新增月捐。

详见 [business_flow.mmd](business_flow.mmd)。

## 页面字段需求（交李彦颜确认）

以下是**前端使用需求和契约修改建议**，不是已批准的新字段。V0.1 的现有字段仍以 `contracts/data_dictionary.csv` 和 Schema 为准；黄小娟不会自行修改契约。请先确认字段语义及样例，再决定是否改 Schema、CSV 模板和 JSON 样例。

### 首周页面直接使用的 V0.1 字段

| 页面 | 对象与现有字段 | 前端用途及关联 | 缺失值处理 |
|---|---|---|---|
| 运营总览 | Channel `channel_id, platform, account_name, activity_status, data_status`；Post `post_id, channel_id, title, publish_time, topic, data_status`；Plan `plan_id, channel_id, plan_title, scheduled_at, owner_role, status, data_status`；Metric `metric_id, post_id, collected_at, views, reads, likes, comments, shares, data_status` | 账号数、近期内容、待处理计划、逐条原始指标；以 `channel_id`、`post_id` 关联 | 无记录显示空状态；未知数值保持 `null`，不填 0；没有统一更新时间就明确显示待补 |
| 账号管理 | Channel `channel_id, platform, account_name, profile_url, content_type, activity_status, available_metrics, pilot_suggestion, data_status`；Post `post_id, channel_id, title, publish_time, topic` | 搜索、筛选、详情、历史内容；新增／编辑是本地 DEMO | 未填可选字段显示“暂无数据”；无关联 Post 显示空列表 |
| 运营日历 | Plan `plan_id, channel_id, topic_id, plan_title, scheduled_at, owner_role, status, post_id, data_status`；关联 Channel `account_name, platform`、Topic `topic_title` | 展示计划日期、平台账号、选题、负责角色与发布状态 | 日期、负责人或选题未知时显示待补，不臆造具体人名 |
| 公益案例库 | Case `case_id, organization, platform, title, source_url, publish_time, collected_at, topic, content_type, summary, views, reads, likes, comments, shares, features, reference_value, data_status` | 案例列表、详情、原始来源与参考价值 | 无真实来源链接的 DEMO 不提供“打开原文”动作；真实案例应有来源及采集日期 |
| AI 分析与选题 | Topic `topic_id, topic_title, evidence_case_ids, recommendation_reason, recommended_platforms, suggested_format, validation_metrics, limitations, review_status, data_status`；关联 Case `case_id, title, source_url` | 展示建议、证据、审核状态与局限；`evidence_case_ids` 需能关联到现有案例 | 无证据或局限时不可当作可采纳建议；当前仅展示 DEMO |
| 传播效果分析 | Metric `metric_id, post_id, collected_at, views, reads, likes, comments, shares, source_note, data_status`；关联 Post `post_id, channel_id`、Channel `channel_id, platform` | 按内容、平台与采集时间查看原始指标 | 未知指标为 `null`；不跨平台合计播放／阅读，不由互动推断月捐 |

### 需要李彦颜决定的字段或口径

| 优先级 | 对象 / 字段需求 | 当前 V0.1 情况 | 前端使用场景与影响 | 请确认的决定；未确认前处理 |
|---|---|---|---|---|
| P0 | Channel 账号台账的**来源说明和采集／更新时间** | 只有 `data_status` 类别，缺具体来源及逐账号时间 | 账号详情要求展示“数据来源及更新时间”；没有字段无法核对数据新旧 | 是否增可空 `source_note`、`updated_at`，或提供导入批次元信息？暂只显示 DEMO 来源类别和“更新时间待确认” |
| P0 | Channel `activity_status` 的取值与含义 | 可空自由文本 | 状态筛选及统一标签；“未知”“暂停更新”不能混为一类 | 确认允许值、中文显示名及 `null` 含义；确认前按原值展示和筛选 |
| P0 | Post、Plan、Metric 的关联与时间语义 | 已有 `channel_id`、`post_id`、`scheduled_at`、`publish_time`、`collected_at` | 首页近期内容、待办及传播记录需要可靠排序和跨表关联 | 确认外键必须指向现存记录；时间是否允许仅日期、时区如何表示；没有实际发布时间不视为已发布 |
| P0 | Topic `evidence_case_ids`、`limitations` 与 AI 输出 | V0.1 已有，案例 ID 数组为必填 | 前端必须展示选题证据和局限，不能只给标题 | 确认 AI 结果仍输出 V0.1 Topic 数组、案例 ID 均可解析；若无可靠证据，如何表示“不建议生成” |
| P1 | Topic **目标受众** | 无对应字段 | 需求提纲要求预留目标受众展示 | 是否增可空 `target_audience`，以及使用自由文本还是受众枚举？当前显示“待确认” |
| P1 | Post **人工审核状态**与 Plan `status` 的边界 | Plan 有 `draft/scheduled/published/cancelled`；Post 无审核字段 | 区分“计划已排期”“内容已审核”“已在外部平台发布” | 审核状态应归 Post、Plan 还是独立审核记录？确认前不把 Plan 状态当审核结果 |
| P1 | Channel **负责人／授权状态** | 无对应字段 | 后续台账维护与平台接入判断 | 等郭宇账号样例和机构权限要求到位再决定；首周不新增个人资料字段 |
| P1 | **月捐来源归因** | 六对象均无可靠捐赠归因字段 | 传播复盘未来可能需要区分实际新增月捐与普通互动 | 先确认机构是否有合法且可关联的来源数据；没有则不设计转化率字段或计算逻辑 |

**本轮最需回复的四项：**① Channel 来源／更新时间如何提供；② `activity_status` 取值；③ Topic 实际输出是否沿用 V0.1、证据 ID 如何校验；④ 时间与外键关联规则。其余可在张红、郭宇资料交接后进入下一轮。若决定修改契约，请李彦颜同步更新 Schema、CSV 模板、示例及 CHANGELOG，并告知版本号；前端据此更新适配层。

## 设计与数据决定

- 首页与账号页优先让工作人员快速看到“哪些账号、近期做了什么、下一步是什么”，减少跨平台查找。
- `data_status=demo` 在界面明显标注；`public` 与 `authorized` 数据的授权边界由机构与接口负责人确认。
- 本地新增、编辑仅验证界面流程，不声称写入正式后台；刷新后是否保留由实现文档明确说明。
- 账号数量可计数，但 `activity_status=null` 必须显示“未记录”；阅读量、播放量未知不能填 0。
- 数据更新时间来自各条记录的 `collected_at` 或 `publish_time`；没有统一采集时间时显示“暂无统一更新时间”，不能伪造时间戳。
- 当前 V0.1 的 Channel 不含 `updated_at`，Plan 不含具体人员姓名，Topic 不含独立 `target_audience` 字段。界面可以显示“待确认”，不要临时修改正式字段。

## 与团队的交接

| 对象 | 本组需要 | 本组交付 |
|---|---|---|
| 李彦颜 | 确认 V0.1 字段、样例、AI Topic 输出；明确数据状态与关联规则 | 页面字段需求与接口反馈，前端适配层 |
| 张红 | 可追溯案例及研究结论 | 案例库和选题依据的展示位置 |
| 郭宇 | 获准账号台账与功能取舍建议 | 账号管理原型与可实现性反馈 |
| 机构使用者 | 首版流程反馈、验收任务与数据权限 | 可启动演示、运行说明与已知限制 |

## 待确认

1. 李彦颜最终契约版本与实际 AI 输出是否沿用 V0.1 Topic Schema。
2. 账号详情所需的更新时间、账号状态枚举与真实来源字段。
3. “目标受众”是 Topic 的正式字段、独立研究注释，还是首周暂不展示。
4. 机构实际使用者、获准账号数据、各平台指标口径和第 2 周试点渠道。
