# REPORT 工作流交付包

状态：已接收李彦颜H01初版，按0.1-draft完成服务端加固、可搭建6节点扣子蓝图、离线/Mock全量测试及浏览器端到端验证；仍待联调定稿。扣子空间工作流尚未创建/发布，真实调用未执行，不改正式V0.3业务对象。接收记录见 ../lyy_h01_integration.md，向李彦颜索要 H04 选题调用包的最小清单见 ../lyy_h04_checklist.md。

运行：见 ../week3_import_guide.md。报告调用由server/reports.mjs负责。实际工作流需机构管理员允许后按workflow_design.md创建、测试、发布并通过安全配置提供ID和token。交付 workflow_ref.md 保留未验证状态，不提供虚构ID。

接口依据（2026-12-07核查）：https://docs.coze.cn/developer_guides_workflow_run 。POST https://api.coze.cn/v1/workflow/run，已发布workflow_id、parameters及run权限；返回code=0后解析data JSON。实际机构若使用不同部署环境，应先确认适配方式，不将公网扣子接口直接等同机构企业资源。

请求示例与响应均为DEMO离线协议样例，不代表真实AI输出。报告中的数字由UI读取facts渲染，模型只返回引用及解释。服务端拒绝错误引用、模型数字、越权字段和部分因果断言；此校验不能替代人工事实审核。


**不依赖扣子的替代通道**：见 [direct_workflow.md](direct_workflow.md)（本机直连 OpenAI 兼容/Ollama，仅 DEMO，真实调用待配置 Key 后冒烟）。
