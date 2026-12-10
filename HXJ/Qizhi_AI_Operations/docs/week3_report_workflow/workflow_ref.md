# 工作流发布与服务端配置说明（当前状态：未发布 / 未执行真实调用）

- `workflow_id`：**未提供**（外部阻塞 W3-B02）
- `workflow_version`：**未发布**
- `interface_version`：`0.1-draft`（已接收李彦颜 H01 初版，待联调定稿）
- 真实调用状态：**未执行**（严禁将离线摘要或 Mock 单元测试标记为真实调用成功）

---

## 1. 当前阻塞项

1. 尚未取得机构扣子空间访问权限及工作流创建/发布权限。
2. 尚未取得仅含 `runWorkflow` 权限的 PAT（`COZE_TOKEN`）及已发布的报告 `workflow_id`（`COZE_REPORT_WORKFLOW_ID`）。
3. 真实业务数据向外部模型传输的书面许可尚未取得（即便配置好密钥，服务端仍仅允许 `space=demo` 在线调试，真实分区保持 `403 PERMISSION_DENIED`）。

---

## 2. 取得机构空间权限后的搭建与发布步骤

1. **创建工作流**：登录机构批准的扣子空间，按 `workflow_design.md` 第 2 节依次搭建 `Start → Code_ValidateInput → Branch_InputValid → LLM_ReportExplain → Code_ValidateOutput → End`。
2. **空间内试运行（纯 DEMO）**：
   - 使用 `docs/week3_report_workflow/report_request.json` 作为 `Start.request_json` 测试正常 DEMO 路径；
   - 将 `data_status` 改为 `"public"` 测试权限拦截分支，确认直接输出 `PERMISSION_DENIED` 且未进入大模型节点；
   - 将 `facts` 置空测试 `INSUFFICIENT_DATA` 分支。
3. **发布工作流（关键）**：扣子 `/v1/workflow/run` 仅允许调用**已发布**版本；发布后记录工作流 ID 与版本号。
4. **申请最小权限凭证**：由机构资源管理员生成最小权限 PAT（仅勾选目标空间的 `runWorkflow` 权限），通过私密渠道交付，**禁止在聊天记录、前端代码、日志或 Git 中出现密钥**。
5. **写入本机安全配置**：复制 `server/config.example.txt` 为 `server/.env`（已在 `.gitignore` 中排除）：

```env
QIZHI_PORT=5180
COZE_TOKEN=<机构管理员提供的最小权限PAT>
COZE_REPORT_WORKFLOW_ID=<已发布的REPORT工作流ID>
# 李彦颜交付 H04 后再填写：
COZE_TOPIC_WORKFLOW_ID=
```

6. **重启服务端并做单次 DEMO 冒烟验证**：
   - 重启 5180 进程（`npm start` 或 `./start-local.ps1` 自动加载 `server/.env`）。
   - 访问 `GET http://127.0.0.1:5180/api/health`，确认返回 `"report_configured": true`。
   - 在前端切换至 **DEMO 样例** → 打开「运营报告」→ 选择「扣子运营报告」生成 1 次报告，核对页面展示、数据库持久化及刷新保留，并将脱敏证据写入 `test_report.md`（区分“离线模板”“Mock 测试”与“真实 DEMO 在线调用”）。
