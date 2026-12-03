# V1.0 本机/测试部署说明（2026-12-02）

目前只验证 Windows 本机 `127.0.0.1`，**未在火山引擎服务器部署或验收**。需要 Node.js 24.14.1+（`node:sqlite`）和 npm。运行：

```powershell
cd D:\Projects\Qizhi_AI_Operations\frontend
npm ci
npm test
npm run build
npm run dev
```

浏览 `http://127.0.0.1:5173/`。业务库在 `%LOCALAPPDATA%\Qizhi_AI_Operations\business-v1.sqlite`，启动时创建表并幂等写入 15 个公开账号、15 个案例、3 个离线选题。设置 `QIZHI_DB_DIR` 可把数据库放入独立测试目录；`QIZHI_API_PORT` 可改本机服务端口，但 Vite 代理目标须同步调整。`.env.local` 只在本机使用，不能提交。

开发启动脚本默认 `QIZHI_DEV_AUTH_BYPASS=1`，适合本机开发。准备机构测试时在同一 PowerShell 终端先设置 `$env:QIZHI_DEV_AUTH_BYPASS='0'`，再启动；首次由管理员本人创建账号。邮箱找回还需 SMTP 配置。当前单管理员会话与静态包方案未经公网安全验收；**禁止直接暴露到公网或现有官网**。正式部署需 HTTPS、反向代理、权限/角色、持久会话、密钥服务、审计/限流和实际渗透测试，且须机构书面授权。

备份：在 `frontend` 执行 `npm run backup`，Node SQLite 在线备份写入同目录的 `backups/`，本机已验证命令可成功生成文件。恢复前停止服务，保留现库副本，校验备份文件并在隔离环境演练后替换；**恢复流程尚未自动化或演练，不得直接在机构生产库操作**。

扣子配置参见 `docs/coze-integration.md`。平台权限参见 `docs/platform-capability-matrix.md`。没有机构服务器许可、域名/HTTPS、数据/密钥交接前，云端部署状态保持 BLOCKED。
