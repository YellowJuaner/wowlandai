# 第三周运行与使用说明

需 Node 24.14+。首次安装分别在 server 和 frontend 执行 `npm ci`。在平台根目录运行 `./start-local.ps1`，后台启动本机5180 API和5174前端。脚本保留已有端口进程，不会自动杀其他服务；若旧Vite未加载代理，确认进程路径后重启该服务。

手动运行：server目录 `npm start`；frontend目录 `npm run dev -- --port 5174 --strictPort`。只启动前端不足以读取数据库。

1. 打开 http://127.0.0.1:5174/import，先选择DEMO或真实分区。
2. 选择正式对象、下载CSV模板，整理后上传预览。
3. 检查错误与提醒，填写脱敏来源说明，明确点击确认保存。
4. 成功后刷新，账号、作品、计划等从服务端读取。重复文件不会新增；已有编号拒绝覆盖。真实数据不得标为demo，反之亦然。
5. 在“运营报告”选择起止日期生成离线摘要，保存后刷新仍可读取，可导出JSON。离线摘要明确未调用AI；保存不等于人工批准。

账号页面原有DEMO本地编辑仍为浏览器覆盖层，不替代CSV服务端导入。跨浏览器共享数据用导入中心，不用旧账号编辑按钮。

## 备份与恢复

server目录运行 `node backup.mjs ../.local/qizhi.backup`，备份和数据库不进Git。恢复前停止5180服务，保留当前数据库及同名WAL/SHM到一个新的私密归档目录；将完整备份复制为配置的数据库路径，再启动并核查批次与记录。不要在运行中直接替换数据库，也不要仅复制活动中的主数据库忽略WAL。

## API

GET /api/health、/api/ready；GET /api/data?space=demo|real；GET /api/batches?space=...；GET/POST /api/reports；POST /api/import。所有写入JSON；导入body={space,kind,csv,source}。POST /api/topics/run当前明确503，等待李彦颜调用包，不伪造候选。

## 扣子配置

server/config.example.txt 给出环境变量名；由机构通过安全方式在server/.env配置。`npm start`自动读取.env；一键脚本须使用同样环境配置。无token或已发布工作流ID时报告返回明确阻塞；真实业务数据暂不外发。

关闭：确认对应命令行路径后停止5180/5174的本项目进程。不要按端口盲目终止其他项目。
