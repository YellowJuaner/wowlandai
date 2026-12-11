# 张红第三周｜案例授权与选题人工复核说明

- 执行人：张红（公益案例授权核实、选题人工复核及内容组交接负责人）
- 周期：2026-12-07 至 12-13；本轮记录执行时间 2026-12-10T23:35:00+08:00
- 对应任务：ZH-W3-01 案例授权及人工复核、ZH-W3-02 内容组交接与发布前检查
- 正式契约：V0.3 冻结版（2026-12-02），`LYY/李彦颜_12.03交付/contracts/`；本目录 CSV 表头为 `05_统一交接接口与字段清单.md` 建议交接附表字段，不替代正式业务对象。
- H01 契约包：`contract_index.md` / `contract_validation.md` / `field_mapping.md` / `workflow_interface.md`（v0.1，2026-12-08 发布）。

## 1. 本轮核查边界（较上一版的修正）

| 查阅项 | 前次状态 | 本次实际结果 |
|---|---|---|
| 第二周原始交付 `ZH/张红_第二周交付/` | 当前分支未见 | **已取得**：`张红第二周交付.zip` 共 9 个文件（ZH-W2-01/02/03/04/06、cases.csv、case.schema.json、validate_cases.py、handoff.md），交付日 2026-12-05 |
| 正式契约正文 | 飞书需登录，仅见清单 | **已取得并核验**：H01 四件套本地文件；对照 GitHub main 分支，9 类 schema 齐全 |
| 契约哈希 | 未核验 | **核验通过**：`topic.schema.json`=2b245d04…、`case.schema.json`=20574e4b…、`templates/topics.csv`=28662bcf…、`templates/cases.csv`=288b5434…，与 `contract_index.md` 登记一致 |
| H06 候选（李彦颜 → 张红） | 未收到 | **仍未收到**：main 分支 `LYY/第三周交付/` 仅有 H01 包，无 topic_review_candidates；本轮复核以第二周 3 条候选 + 我第二周复核结论为基线 |
| C009/C010 机构书面确认 | 未知 | **仍未取得**：P1—P5 问题清单由郭宇统一转交，截至本轮无书面答复 |
| C009/C010 标题处理 | 视为未确认 | **已化名**：2026-12-05 确认“小x（末字）”格式，C009=小彤、C010=小薇；`cases.csv` 已替换并留痕 |

> 结论口径：历史快照（提交、分支、PR、测试数）未被当作本次核验结果；本轮只陈述实际可见文件。H01 声明本轮无正式契约变更，31/31 校验通过。

## 2. 复核依据

1. `ZH/张红_第二周交付/ZH-W2-01_AI选题复核表.md`：3 条候选的逐条复核结论与必改项。
2. `ZH/张红_第二周交付/ZH-W2-02_发布前检查清单修改意见.md`：`minor_privacy`/`facts_checked` 可执行措辞、C009/C010 化名方案与 P1—P5 机构问题。
3. `ZH/张红_第二周交付/ZH-W2-03_试点内容验证计划.md`：主试点 `GY_CHANNEL_007`、3 条计划、指标与判读边界。
4. `ZH/张红_第二周交付/ZH-W2-04_评论抽样编码规则.md`：5 类计数与字段口径（c1_fact…c5_other）。
5. `ZH/张红_第二周交付/ZH-W2-06_24小时复盘或阻塞说明.md`：24h 窗口未开始，`validation_result` 保持 untested。
6. `ZH/张红_第二周交付/cases.csv`：15 条案例、19 列、C009/C010 化名版本。
7. H01 四件套：`contract_index.md`、`contract_validation.md`、`field_mapping.md`、`workflow_interface.md`。

## 3. 权限口径与 H01 映射要点

四类权限相互独立，不得推定：`internal_use` / `model_input_allowed` / `public_reference_allowed` / `confirmation_status`。

- H01 `workflow_interface.md` §6：C009/C010 未取得机构书面确认前**输入端拦截**，不得进入模型输入，不能只靠提示词；触发 `PERMISSION_DENIED`。
- H01 `field_mapping.md` §2：`permitted_cases[].model_input_allowed` **来自本目录 H02 授权清单**，非正式字段；`target_audience` 本轮不进正式 Topic 模板，放 H06 附表/DTO；`candidate_version_ref` 用 H06 附表 `topic_version_or_ref`/`previous_version_ref` 追溯，H2 改写建新候选不覆盖原 rejected。
- H01 `contract_index.md` §4：张红主要对象为 Case（授权范围）与 Topic（review_status）；复核结论走人工，不自动 approved。
- `validation_result` 保持 `untested`：第二周 24h 窗口未开始，无真实数据；人工复核通过 ≠ 效果验证成功。

**C009/C010 结论**：标题已化名为小彤/小薇（保留末字，仍可能交叉识别），化名格式待机构书面同意；P1—P5（原发布监护人授权、化名同意、保留原名范围、画面去标识化、审核人角色）无书面答复。在答复取得前 `model_input_allowed=no`、`public_reference_allowed=no`，禁止进入两条工作流与公开 brief；如机构认为末字仍有识别风险，回退“一位受助学生/这位同学”关系称谓。

## 4. 三条候选复核结论（沿用第二周复核基线）

| 选题 | 复核结论 | 关键必改项 | 本周处置 |
|---|---|---|---|
| TOPIC_H1_001 | **通过（附必改项）** | 三条分别覆盖部分要素非写全四项；高讨论限定为样本内评论数；删因果暗示保留 C002 反例；views 缺失不推算触达不推断月捐 | 验证计划标注“可进入创作”；**生成 brief**（见 creation_brief.md），必改项写进事实核对与禁用表述 |
| TOPIC_H2_002 | **不通过（改写后重提）** | 点赞 4—1911 改为 5—176；删“可信度/可读性提升”；明确 2 账号 6 条非独立样本；C009/C010 化名+机构确认；saves 首周未采集不得写成已验证 | 维持既有 rejected 不覆盖；改写须新建可追溯版本 → `blocked_topics.md` |
| TOPIC_H3_003 | **通过（仅作待验证方向）** | 删“扩大讨论”结论；不可获取指标标注“本周不可获取”；两条账号属性不同不得归因 | 需第二账号，本周主试点为单账号 → 顺延，仅做评论分类计数 → `blocked_topics.md` |

## 5. 优先试点建议

1. **TOPIC_H1_001 → `PLAN_ZH_W2_001`**：唯一审核通过且证据案例授权清晰的选题，主试点 `GY_CHANNEL_007`（抖音「齐志社工中心」qizhigongyi）。已生成 `creation_brief.md` 交内容组；`brief_id=BRIEF_PLAN_ZH_W2_001` 对应正式 `plan_id`。必改项已转为事实核对约束与禁用表述。
2. **TOPIC_H3_003 → `PLAN_ZH_W2_003`**：作为待验证方向；需第二个合作账号与机构同意，本周条件不成立时标记“不适用/顺延第 3 周”，不虚构合作账号；本周只做两条公开内容的评论分类计数对比。
3. **TOPIC_H2_002**：阻塞；须先完成 C009/C010 书面确认与化名同意，或新建去除两条案例的可追溯版本，再复核。

## 6. 未解决问题与责任方

| 编号 | 未解决项 | 责任方 | 影响 |
|---|---|---|---|
| U01 | C009/C010 P1—P5 机构书面答复、监护人授权或书面豁免依据 | 郭宇 / 机构 | 阻塞两条工作流输入、H2 与公开引用 |
| U02 | H06 候选新版本（含 H2 改写版）未收到 | 李彦颜 | 本轮复核基于第二周基线；改写版须可追溯且不覆盖 rejected |
| U03 | 机构专属月捐入口未提供（`official_donation_entry=null`） | 机构 | brief 不得自行放链接；DonationSource 保持空 |
| U04 | 内容组首批草稿未回传，计划未锁定 post_id | 内容组 / 郭宇 | brief 已生成但处于待草稿状态；24h 窗口未开始 |
| U05 | 评论 5 类名称与内容组口径确认未回填 | 内容组 / 张红 | 不影响计数结构，影响跨组可比 |
| U06 | 机构后台导出与 views/完播率等未确认 | 郭宇 / 机构 | 传播层指标缺失，公开页不可见时留空不估算 |
| U07 | 真实发布 post_id 与 24h/7d 数据 | 郭宇 | 三条 `validation_result` 保持 untested，第四周继续观察 |

## 7. 责任边界

- 本人负责核实与记录，不代替机构签发授权，不代替李彦颜修订契约或选题算法，不撰写文章/脚本/拍摄成品。
- `review_decision` 为人工意见，不自动等同正式 `review_status`；正式状态由获准审核角色按 V0.3 提交。
- 内容组创作、机构最终审核与发布决定不由本组承担；发布前检查见 `prepublish_checklist.md`。
- 真实发布与观察数据由郭宇独立收集，本组仅同步已获准主题与标识，不重复采集。
