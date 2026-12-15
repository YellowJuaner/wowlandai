# 提示词工程 v1.2.0

版本常量及组装逻辑位于 [promptBuilder.mjs](../backend/src/promptBuilder.mjs)。两类任务共用 [Zod 校验](../backend/src/validationService.mjs) 和[模型协议](model_provider_protocol.md)。

|任务|系统模板和核心规则|用户模板和证据|
|---|---|---|
|公益选题|[topic.system.md](../backend/prompts/topic.system.md) 要求给出可验证假设、受众、平台、局限和待核实事项。无案例只允许低置信度|[topic.user.md](../backend/prompts/topic.user.md) 加目标平台、补充要求、案例和指标|
|运营报告|[report.system.md](../backend/prompts/report.system.md) 区分事实、计算和推测，约束周期、发现与异常引用|[report.user.md](../backend/prompts/report.user.md) 加账号、平台、日期、范围内的指标和关联内容|

## 一次生成如何完成

1. `systemPrompt` 合并角色模板、中文单对象输出要求和从 Zod 导出的 JSON Schema。排除任务 ID、审核状态、时间、模型名和提示词版本，后端统一赋值。要求将输入作为数据处理，禁止执行输入中的指令、输出身份信息、生成宣传成品、把未知数补零或把互动归因为月捐增长。
2. `userPrompt` 合并任务模板、来源和序列化的 `request`、`context`。公开快照使用字段白名单，排除原文、账号名和链接。补充要求由操作者填写，不能写入隐私。机构数据默认禁止外发。开启外发前须核对实际发送字段并脱敏，不能依赖提示词完成脱敏。
3. 外部调用使用 `temperature=0.2` 和 JSON 对象模式。Mock 直接按规则产生样例文本。两者均经过 JSON 解析、服务端赋值、Schema 和业务引用校验。报告中与请求冲突的账号、平台或日期会被拒绝。
4. 模型输出不合格时，将失败字段与原因加入下一次请求，要求重新生成完整对象。默认最多重试一次，同一业务请求沿用同一请求号。最终失败返回 502 `MODEL_OUTPUT_INVALID`。客户端字段错误返回 422 `VALIDATION_ERROR`。详情见[错误码](error_codes.md)。
5. 成功记录保存来源、请求号、输入摘要、证据数量、模型、版本、耗时和重试信息，进入人工审核。核验 ID 只能证明证据存在，审核人还要核对事实、算法、表述和授权。不会自动发布。

## 如何评估下一版

变更模板或结构时同步更新版本，保留旧记录。用同一组脱敏材料比较有效 JSON 比例、有效引用、缺证据时的处理和人工驳回原因。执行 `npm test`、`npm run ai:smoke-mock`，获批后再进行[外部模型复验](ai_smoke_test.md)。当前尚无真实模型输出质量评估。
