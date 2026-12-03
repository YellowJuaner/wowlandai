# 扣子企业版对接

官方 [执行工作流 API](https://docs.coze.cn/developer_guides_workflow_run) 使用 `POST https://api.coze.cn/v1/workflow/run`，要求已发布 Workflow ID 与具备 `run` 权限的访问令牌。本仓库后端已实现 `operations`、`case_research`、`donation_growth`、`weekly_report` 四类 Provider 请求及结构校验；**截至 2026-12-02 未收到机构测试空间、令牌、工作流 ID，真实调用未验证**。

管理员在独立测试环境配置 `frontend/.env.local`：`QIZHI_COZE_APPROVED=1`、`QIZHI_COZE_TOKEN` 和四个 `QIZHI_COZE_WORKFLOW_*` ID；重启服务。`QIZHI_COZE_APPROVED` 只能在机构批准数据用途后设为 1。不要把凭证写入前端、Git、截图或聊天。

工作流应接受 `parameters.context_json`：类型、六类对象计数、最多 60 条指标事实、60 条脱敏月捐汇总事实及 30 条已审核且已核验案例元数据。每条事实只含 ID、原始数值/单位/时间/核验状态等必要字段；不传 `source_ref`、捐赠者个人信息或原始案例正文。总 `evidence_ids` 只来自这些实际输入事实。结束节点须返回 JSON 对象：`summary` 字符串，以及 `evidence_ids, findings, limitations, recommendations, proposed_tasks, evaluation_metrics` 六个数组。`findings`、`recommendations`、`proposed_tasks` 每项均为带 `evidence_ids` 数组的对象。数组最多 100 项、摘要最多 4000 字；所有引用 ID 都须存在于输入。当前后端对结构和证据 ID 校验；超时/上游错误时不存成功记录。模型不能发明数值、因果或内容到月捐转化率。详细提示词规范见 `docs/coze-workflows.md`。

接口：`GET /api/v1/ai/config` 只返回是否配置，不返回令牌；`POST /api/v1/ai/runs` 请求 `{type}` 走真实扣子，未配置返回 503；请求 `{type,mode:"mock"}` 走本地合同演示，结果永久标记 `provider=mock`，不可转正式计划。真实结果经人员审核后才能转草稿计划，不自动发布。

尚需机构完成：测试工作空间、四条已发布或可复用工作流、`run` 权限和额度、企业数据使用批准、脱敏测试输入、一次真实调用及失败重试复测。当前没有将配置文件直接导入扣子平台，也没有验证其企业版具体 UI 或插件发布流程。独立的扣子只读 OpenAPI 插件尚未提供专用令牌与部署地址，因此没有可发布的插件定义；现有工作流只使用服务端最小证据快照输入。
