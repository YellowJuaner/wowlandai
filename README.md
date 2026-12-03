# 齐志公益 AI 多平台账号运营管理工作台

V1.0 在原 V0.2 React/Vite 页面上增量开发。默认“业务数据”工作区读取独立 SQLite 业务库：幂等导入 V0.2 的 15 个公开账号、15 条公开案例和 3 条离线选题，提供账号编辑、CSV/XLSX 数据导入、计划、案例审核、作品指标、脱敏月捐汇总、AI 运行记录和运营报告。左侧可切到独立 DEMO 样例；DEMO 不进入业务库或报告。平台 API 和机构扣子工作流尚待授权，不能把公开快照或 mock 当作已同步真实后台数据。

机构选定的标志原图保存在 `frontend/public/assets/qizhi-logo.png`。界面主色取自标志中的蓝色，深灰用于侧栏，其余标志色作少量辅助点缀；具体色值见 `docs/ui_design.md`。

## 运行

环境：Node.js 24.14.1+（使用内置 `node:sqlite`）；本次验证使用 Node.js 24.14.1。

```powershell
cd wowlandai\frontend
npm ci
npm run dev
```

浏览器打开终端输出的本地地址，通常为 `http://127.0.0.1:5173/`。构建：`npm run build`；测试：`npm test`。业务库默认在 `%LOCALAPPDATA%\Qizhi_AI_Operations\business-v1.sqlite`，请备份该目录；原始 V0.2 JSON 不写回。仅清除 DEMO 本地新增账号时可清除浏览器该站点 localStorage。

### 工作台登录与找回密码

**开发阶段**：`npm run dev` 默认跳过登录，直接进入工作台；现在无需设置邮箱和密码。这个跳过仅由本机开发启动脚本显式启用，服务仍只监听 `127.0.0.1`。准备试点登录时，在 PowerShell 中先运行 `$env:QIZHI_DEV_AUTH_BYPASS='0'`，再运行 `npm run dev`；首次打开首页会要求创建管理员账号：输入由机构控制的邮箱和至少 12 位密码。之后须登录才能进入工作台；侧边栏底部可退出登录。账号密码的加盐哈希保存在本机 `%LOCALAPPDATA%\Qizhi_AI_Operations\admin.json`，不写入仓库；会话在服务重启或 8 小时后失效。目前只有一个本机管理员账号，没有成员管理或角色权限。

“忘记密码”采用邮箱验证码。需要机构先配置可发送邮件的 SMTP 账号：复制 `frontend/.env.example` 为 `frontend/.env.local`，填写 `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`，然后重启 `npm run dev`。密钥文件已被 Git 忽略；请在本机填写，不要发到聊天或提交到仓库。验证码 10 分钟有效。未配置 SMTP 时页面会明确提示找回服务不可用，不会假装发送成功。手机号短信找回尚未接入短信服务商。

该实现用于 `127.0.0.1` 本机试点。前端静态包里的 DEMO 和公开数据仍可从构建文件读取，因此不要把机构私有账号数据放入前端 JSON。服务器部署前需要 HTTPS、正式数据库、可持久的会话存储、权限管理、受认证保护的数据 API 与邮件服务。当前配置服务只监听本机，不能直接作为互联网服务公开。

### 本机大模型配置

`npm run dev` 同时启动 Vite（`127.0.0.1:5173`）和本机配置服务（`127.0.0.1:8787`）。在左侧打开“大模型配置”，填写 OpenAI 兼容接口的基础地址（例如以 `/v1` 结尾）、模型 ID 和 API Key，再点“保存配置”“测试连接”。测试只发送 `Reply with OK.`，不会发送账号或案例数据；测试请求可能产生少量费用。

密钥仅保存在本机服务进程内存，不写入浏览器存储和仓库；重启服务后需要重新填写。`GET /api/llm/config` 只返回服务地址、模型名与是否已配置，不返回密钥。模型配置 API 在启用登录时要求工作台登录；开发脚本跳过登录时仅供本机试用。当前功能只负责配置与测试，尚未把 AI 选题页改为在线模型调用。


## 数据与交接

- `docs/api-contract.md`、`docs/data-dictionary.md`：V1 业务 API、指标口径和数据库结构。
- `contracts/v1-templates/`：CSV 空白表头；导入中心也支持 XLSX。先预览校验，再提交。文件中不放个人捐赠流水或密钥。
- `docs/coze-integration.md`、`docs/platform-capability-matrix.md`：真实联调前置条件与官方依据。
- `docs/acceptance-matrix.md`、`docs/external-blockers.md`：已测功能与待机构提供的授权/数据。

- `contracts/`：从 V1.2 包复制的初始建议契约 V0.1；李彦颜 V0.2 修订版见首周交付包中的 `李彦颜_首轮交付物_V0.2/contracts/`，结构未变，新增 `real_data/`。
- `frontend/src/mock/`：DEMO 六份本地 JSON；`frontend/src/mock/real/`：V0.2 真实公开数据快照（含来源 README）。`src/services/data.ts` 是统一读取入口，按 `DataSource = 'demo' | 'real'` 取数。
- `docs/data_source_integration.md`：V0.2 的历史接入记录；当前业务 API 以 `docs/api-contract.md` 为准。
- `docs/product_architecture.md`、`docs/business_flow.mmd`：页面和业务流程。
- `docs/frontend_api_requirements.md`、`docs/contract_feedback.md`：后续接口对接所需确认项。
- `screenshots/`、`docs/test_report.md`：V0.2 历史页面验证记录；V1 测试见 `docs/test-report.md`。
- `docs/team_inputs/`：三位同学的第一周交付原件副本与索引；业务库启动时从 V0.2 JSON 只读迁入公开种子。

只有 DEMO 工作区的账号编辑保存在浏览器本地，标记 `demo`；业务数据工作区写入 SQLite。未知值显示“—/待导入”，不能视为 0；传播指标不能推导捐赠效果。

## 当前限制

目前业务库有公开种子账号与案例，但没有机构授权的真实 Post、Metric、Plan、月捐文件；没有平台 API 实际调用、扣子真实工作流或云端部署。月捐旧口述人数不入库；没有归因证据不计算转化。导入与业务功能需继续做真实文件回归和安全验收，当前开发版不能作为公网生产系统直接发布。原 V0.2 源快照与首周截图保留供追溯。

## GitHub 共建

阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [AGENTS.md](AGENTS.md)。每人使用独立分支，通过 Issue 明确任务和文件范围，通过 PR 审核后合并 main，禁止直接推送 main。

本公开快照复用现有项目结构和业务实现。机构授权材料、原始交接包、真实后台导出、业务数据库、密钥、本机缓存及历史截图未随本次上传；历史文档提及的这些路径可能只在机构本地工作区存在。公开账号/案例快照不代表官方 API 已授权或真实后台同步成功。运行方式见上文，开发免登录仅限本机。
