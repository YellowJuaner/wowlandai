# 本机直连 AI 工作流（不依赖扣子）

实现：`server/report-workflow.mjs`；调用入口：`POST /api/reports`，`mode="direct"`。与扣子通道并存，协议仍为 H01 `0.1-draft`。

## 6 个节点（与 workflow_design.md 的扣子蓝图一一对应）

Start → ValidateInput（信封/数据状态/facts） → BranchInputValid → LLM_ReportExplain（OpenAI 兼容 Chat Completions） → ValidateOutput（信封关联、fact 引用、无数字、越权字段、因果断言） → End。每次执行的节点轨迹保存在报告的 `workflow_trace`，页面可展开查看。

## 2 分钟配置（支持「模型设置」UI 或 `server/.env`，均不进 Git）

- **方式 A（推荐，界面引导配置）**：打开侧边栏「11 模型设置」（`/settings`），一键选择 DeepSeek / 通义千问 / 火山豆包 / 智谱 GLM / 本机 Ollama 预设，按引导填入 API Key（本机 Ollama 可留空），点击「保存设置」后**即时生效、无需重启**，并可点击「测试接口连通」验证端点与鉴权（`/models` 探针，零额度消耗）。配置仅保存在本机服务端 `.local/llm-settings.json`（已排除 Git），绝不存入浏览器 `localStorage` 且永不回传明文 Key。
- **方式 B（环境变量）**：复制 `server/config.example.txt` 为 `server/.env`，填写 `LLM_BASE_URL`、`LLM_MODEL`、`LLM_API_KEY`（本机 Ollama 可不填 Key），重启 5180 服务生效。

## 安全边界

- 仅 DEMO 分区可调用；真实分区 `403 PERMISSION_DENIED`，在机构书面许可模型传输前不会外发真实数据。
- 云端地址必须 https 且需 Key，拒绝内网/元数据地址；本机回环地址允许 http。
- API Key 仅服务端读取，不进前端、日志、报告记录与健康检查响应。
- 校验失败或上游异常一律不入库、不自动重试；`h05_summary.model_input_allowed` 仍为 false。

## 状态声明

- 自动化：Mock 上游测试通过（见 test_report.md）。
- **真实模型调用：未执行**（尚未配置任何 Key/Ollama，本轮没有发送任何数据到外部模型）。配置后的首次冒烟结果需另行记录，不得与离线模板、Mock、扣子混称。
- 扣子通道：机构空间仍未获权限，未发布，未伪造连通。
