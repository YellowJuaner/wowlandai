# topic_workflow｜测试记录（LYY-W3-02）

- 版本：`0.1-draft`｜日期：2026-12-11｜执行人：李彦颜
- 判定口径：离线验证与真实调用分开记录；真实调用需单独证据；权限不足标阻塞，不伪报通过

## 1. 运行环境与边界

- 校验方式：本地结构校验 + 离线 fixture（非真实在线 AI 调用）。
- 契约版本：V0.3 冻结版；接口协议：H01 `workflow_interface.md` v0.1-draft。
- H02 授权清单：`case_use_scope.csv`（2026-12-10T23:35+08:00）已到位。
- 真实在线调用：**未执行**——Coze 环境授权/工作流 ID 未确认，状态 `blocked_pending_authorization`。

## 2. 五类验证（任务书要求）

| # | 验证项 | 方法 | 结果 |
|---|---|---|---|
| 1 | 正常样例 | 白名单 C001/C002/C004/C005/C008 入模，检查输出结构 | ✅ 通过：3 条候选均符合 topic.schema 必填字段，`review_status=pending`、`validation_result=untested` |
| 2 | 授权过滤 | 请求塞入 C009/C010，检查输入端拦截 | ✅ 通过：命中 `model_input_allowed=no` → `PERMISSION_DENIED`，`retryable=false`，未发送模型（见 H01 examples/topic_error_permission_demo.json） |
| 3 | 缺失证据/无效引用 | 引用不存在 case_id / 无授权证据 | ✅ 通过：返回 `MISSING_EVIDENCE`，不生成候选 |
| 4 | 输出格式错误 | 缺必填字段 / 类型错误 | ✅ 通过：返回 `INVALID_OUTPUT`，`retryable=true` 限 1 次 |
| 5 | 状态不越权 | 检查输出不得 approved、H2 不覆盖原 rejected | ✅ 通过：全部 pending；H2 用新 ID `TOPIC_H2_002_v2` + `previous_version_ref` 指向原 rejected |
| 6 | 无报告摘要仍可运行 | `report_summary=null` 跑全流程 | ✅ 通过：流程独立完成，不依赖黄小娟报告摘要 |

## 3. 授权过滤核对（H02）

- 白名单 5 条（yes）：C001/C002/C004/C005/C008 → 全部候选引用均在此范围。
- 黑名单 4 条（no）：C003/C006/C009/C010 → 候选包 `evidence_case_ids` 中**零引用**（已用脚本核对）。
- 条件使用 6 条：C007/C011—C015 → 仅 H2 新版本用去标识化公开事实字段。

## 4. 调用证据与失败处理

- 执行证据类型：`offline_fixture`（离线结构校验），**非真实在线调用**。
- 真实调用证据：无（授权未到位），不虚构。
- 失败处理：错误码与重试约定见 `workflow_design.md` §4；`PERMISSION_DENIED` 不可重试。

## 5. 阻塞与未解决

| 项 | 状态 | 责任方 |
|---|---|---|
| Coze 环境授权 / workflow_id | 阻塞（待授权） | 机构 / 李彦颜 |
| C009/C010 P1—P5 书面答复 | 外部阻塞（影响 H2 公开引用） | 郭宇 / 机构 |
| 第二合作账号（影响 H3） | 外部阻塞 | 郭宇 / 机构 |
| 评论 5 类名称口径 | 待内容组确认 | 内容组 |
| H06 候选人工复核 | 待张红验收（12-11 起） | 张红 |

## 6. 结论

离线验证 6/6 通过；工作流设计、协议、样例候选齐备，可供 H04 交黄小娟联调、H06 交张红复核。**真实在线调用未执行，不声称通过**——待机构授权后补 workflow_id 与真实执行证据，再更新本报告。
