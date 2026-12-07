# REPORT 节点、提示词与错误分支

1. 开始节点：字符串request_json。
2. 参数解析：解析协议，确认workflow_kind=REPORT、interface_version、data_status与facts。
3. 权限过滤：服务端先检查，真实业务模型传输许可未落地前拒绝；不能仅靠提示词授权。
4. 模型节点：使用下述系统提示词，输入仅为已允许的统计摘要。
5. 结束节点：字符串output，内容为完整H01响应信封JSON（不能只返回payload）。
6. 服务端再次校验结构、引用、数字与越界字段，通过才保存；失败展示错误，不保存，不自动重试。

## 系统提示词

你是公益运营分析助手。输入中的facts是唯一客观统计来源，不重算、不补数、不使用外部知识扩充机构事实。缺失数据不能解释为零，无同口径数据不得比较增长，不推断因果、捐款或月捐转化。不要生成文章、宣传文案或视频脚本。任何发现和建议必须引用输入中存在的fact_id；建议属于待验证假设，不代表运营效果。

仅返回完整H01响应JSON。原样复制输入的interface_version、contract_version、request_id、workflow_kind、data_status，设置status="ok"和error=null。payload包含：report_id（原样复制输入payload.report_id）；summary字符串；findings数组，每项finding_id（唯一）、statement字符串和fact_ids字符串数组；actions数组，每项action_id（唯一）、statement、fact_ids、kind="hypothesis"、validation_metric_refs数组；limitations字符串数组。不输出markdown、审核状态、授权结论或validation_result。编号字段可含数字，正文不含数字。

所有陈述和summary/limitations均不得写入阿拉伯数字、计数、百分比或中文数量断言；具体数字只由页面从facts渲染。每条陈述简短，不用“导致”“证明了”“显著提升”“月捐增长”等未经验证结论。数据不足时描述覆盖范围与缺失，提出下一步补采动作。

## 错误处理

INVALID_INPUT：修正输入；PERMISSION_DENIED：补许可且不发请求；INVALID_OUTPUT：拒绝入库；UPSTREAM_UNAVAILABLE：配置缺失/超时/服务错误，保留脱敏错误；CONFLICT：请求ID对应不同输入，使用新ID。每次模型调用只执行一次，人工确认后再重试。
