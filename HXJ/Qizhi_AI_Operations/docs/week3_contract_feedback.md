# H01/H04/H05 接口反馈（黄小娟 → 李彦颜，待人工发送/确认）

日期：2026-12-07。正式业务V0.3未修改。服务端按正式九类Schema校验。REPORT DTO使用第三周任务包0.1-draft；尚未取得最终协议签收。

请确认：报告起止日期与作品发布时间口径；24h/7d观测±1h是否作为正式接收规则；同作品同窗口多次导出以何种版本/修正策略处理（当前拒绝覆盖）；REPORT fact_id引用、模型无数字输出及错误语义；TOPIC实际工作流参数/响应和权限过滤接入包。

H05：week3_report_workflow/report_summary.json仅DEMO离线摘要，model_input_allowed=false，不是实际运营结论。无摘要时选题流程应独立运行。H2原rejected记录未覆盖，后续候选须新版本。

真实数据输入模型默认禁止，不以public/authorized替代模型传输许可。C009/C010拦截继续保留。等待张红清单后再实施可追溯权限映射。

## 2026-12-11 H04/H06实包联调反馈（待负责人确认，未代发消息）

已接收18文件并哈希复核，页面只读展示3候选，H2_v2不覆盖原rejected。包内无workflow_id/可执行导出，在线仍blocked_pending_authorization。新topic_response与H01现运行DTO字段、limitations类型及模型越权状态字段不兼容；MISSING_EVIDENCE/MODEL_UNAVAILABLE和INVALID_OUTPUT重试语义也需统一。H06全部白名单表述与H2四个conditional案例不符；请求信封demo包含public案例，不能据此外发。actual/expected详见lyy_week3_1211_integration.md。请李彦颜确认DTO转换或接口新版本，张红确认条件脱敏范围与H2新复核；个人API现有DEMO调用不受影响。
