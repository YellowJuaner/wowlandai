# 齐志公益 AI 多平台账号运营管理工作台

## 在 Windows 打开

1. 使用 Node.js 24 和 npm。若收到压缩包，先完整解压到新目录。双击根目录的 **启动齐志工作台.cmd**。首次缺少依赖时脚本会联网安装，缺少 `frontend/dist/index.html` 时会构建前端。
2. 保持窗口打开。出现工作台地址后，点击下表链接或复制到这台电脑的浏览器。若提示端口占用，先检查已有服务。按 `Ctrl+C` 停止。
3. 默认使用离线 Mock，无需密钥。先选择「DEMO 样例」，在选题页点「生成选题」。在报告页选「DEMO 账号」，起止日期都填 `2026-11-26`，点「生成报告」。核对引用与局限，再选择「审核通过」或「驳回」。生成和审核会保存，审核后不能重复提交。

|入口|默认地址|用途|
|---|---|---|
|Web 工作台|[首页](http://127.0.0.1:5173/)|切换数据源和浏览原有页面|
|AI 公益选题|[选题页](http://127.0.0.1:5173/topics)|选择平台、输入要求、查看依据与审核历史|
|AI 辅助运营报告|[分析页](http://127.0.0.1:5173/analytics)|按账号和日期生成、审核报告|
|机构导入|[导入页](http://127.0.0.1:5173/import)|下载模板、预览校验、确认入库|
|系统配置|[本机配置页](http://127.0.0.1:5173/settings)|模型连接测试、两类提示词版本、平台地址与调用记录|
|运维|[健康检查](http://127.0.0.1:5180/health) · [安全配置](http://127.0.0.1:5173/api/v1/system/config)|核对服务状态、模型名和 Prompt 版本|

`127.0.0.1` 仅限本机。工作台与后端共享同一服务实例。启动脚本使用已有生产构建，修改前端后请重新执行 `npm run build`，刷新页面。修改后端或 `.env` 后重启服务。

## 本机系统配置

使用 Node.js 24。首次从源码运行时，在本项目目录双击 `启动齐志工作台.cmd`，或依次运行 `npm ci`、`npm --prefix frontend ci`、`npm run build` 和 `node backend/src/local.mjs`。进入侧栏「系统配置」，先用 Mock 测试连接，再分别查看公益选题和运营报告的提示词。恢复历史内容会保留此前的版本。平台地址仅供保存，未接入账号授权或自动发布。

配置接口只在本机启动器中启用，并限制本机同源访问。单独运行 `npm run backend` 或通过反向代理访问时，配置接口不可用。保存的模型凭据加密存放在本机数据库中，主密钥位于运行账户的 `~/.qizhi/workbench.key`。更换机器前应分别安全备份，均不得提交到仓库。界面仅显示密钥是否已保存。

## 选择数据源和模型

- DEMO 是虚构数据。真实公开数据 V0.2 是本地只读快照，缺少自有账号指标时，报告会提示数据不足。机构授权数据来自本机 SQLite 的确认批次。原有浏览器本地编辑不自动写入机构库。
- 导入前先核实授权并脱敏。按账号、内容、指标的顺序导入，案例可单独导入。未知量留空。完成后选择「机构授权数据」。参阅[机构模板与四份关联样例](docs/institution_data_template.md)。
- `source=real` 仅表示选择公开快照。后端默认读取 `AI_PROVIDER`，本机启动器优先使用已保存的模型配置。要启用外部模型，按[连通性验证](docs/ai_smoke_test.md)配置和检查。当前没有抖音、微信、B 站或月捐后台直连，也不会自动发布内容。

## 开发与复验

在项目根目录运行。开发模式和双击启动共用端口，请先停止已运行的实例。`npm ci` 会重装相应依赖目录。

```powershell
npm ci
npm --prefix frontend ci
npm test
npm run build
npm run ai:smoke-mock
npm run ai:smoke-test
```

如需热更新，在一个终端运行 `npm run backend`，另一个终端运行 `npm --prefix frontend run dev`。开发前端默认请求 `http://127.0.0.1:5180`，生产默认同源。构建变量 `VITE_API_BASE` 只能填写公开服务地址，不要放密钥。浏览器验收另需可用的 Playwright 和 Chromium 或 Edge，见[验收报告](docs/phase2_acceptance_report.md)。

## 服务器部署边界

运行需要 Node.js 24、根目录 `package.json` 和锁文件、`backend/src`、`backend/prompts`、`frontend/src/mock`、`frontend/dist`。只上传 `dist` 会缺少 AI、审核及导入服务。将解压目录放在 Web 根目录之外，执行 `npm ci --omit=dev`，以专用低权限账号从项目根目录运行 `npm run backend`，由主机进程管理器托管。持久化并限制访问 `backend/data/`，数据库为 `qizhi.sqlite`。更新前先停服备份数据库和配置，保留原持久目录。勿上传本机 `.env` 或业务库。

以下是同机 Nginx **已有受限站点**的配置片段，假设项目位于 `/srv/qizhi`。前端只暴露 `dist`。默认一次重试时，代理等待时间需覆盖两次模型调用。调整超时或重试数时同步调整网关。保留原站点并在重载前检查配置。

```nginx
root /srv/qizhi/frontend/dist;
index index.html;
client_max_body_size 3m;
location /api/ {
    proxy_pass http://127.0.0.1:5180;
    proxy_read_timeout 135s;
}
location = /health { proxy_pass http://127.0.0.1:5180; }
location /assets/ { try_files $uri =404; }
location / { try_files $uri $uri/ /index.html; }
```

目前没有正式登录、角色权限或机构隔离。仅供受控环境验证。上线前需配置访问控制、HTTPS、备份与日志轮转，并核对审核人身份与机构数据授权。不要向公网直接开放服务端口。服务器部署和公网验收尚未执行。

## 查阅文档

[第二阶段验收报告](docs/phase2_acceptance_report.md) · [API v1](docs/api_protocol_v1.md) · [调用示例](docs/api_usage.md) · [错误与日志](docs/error_codes.md) · [模型协议](docs/model_provider_protocol.md) · [提示词工程](docs/prompt_engineering.md) · [选题](docs/ai_topic_generation.md) · [报告](docs/ai_report_generation.md) · [导入协议](docs/data_import_protocol.md)

保留 `contracts/` 首轮建议契约 V0.1。前后端 API v1 和导入格式单独版本化，未变更原契约。
