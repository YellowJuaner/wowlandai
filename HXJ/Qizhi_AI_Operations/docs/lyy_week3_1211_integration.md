# 李彦颜 12.11 H04/H06 本地集成

日期：2026-12-11。原件位置：LYY/第三周交付/。微信目录交付共18文件，与同步的origin/main逐一SHA256一致，无需重复复制或覆盖。合并上游后保留当前平台与个人API修复。

## 已完成

- 原始H01九文件、H04/H06说明和topic_workflow七文件均保留原字节。
- 06 AI分析与选题的真实公开数据模式新增交接面板，展示3条候选、证据链接、风险/局限、必改项、前版本及交接说明。
- TOPIC_H2_002_v2只存交接快照待张红复核，未写正式Topic；原TOPIC_H2_002仍为rejected。H1/H3不覆盖既有状态，H3仍顺延。
- 生成脚本frontend/scripts/sync-lyy-week3.mjs可重建快照并记录18源文件哈希；条件权限按张红H02计算，不信任候选自己宣称的允许状态。
- 未调用模型、未发送真实案例、未新建简报/排期/捐赠链接，未修改冻结V0.3契约。已有个人API工作流保留。

## 接口差异与外部阻塞

|项目|实际发现|处理|
|---|---|---|
|H04在线可用性|没有可执行导出或workflow_id；交付声明offline_fixture、blocked_pending_authorization|接收设计与样例，不宣称扣子在线成功；仍缺机构/扣子授权与ID|
|候选字段|新样例为topic_title/evidence_case_ids/recommendation_reason、字符串limitations，并含topic_id/review_status/validation_result；现H01运行DTO为title/evidence_case_refs/reason、数组limitations，不允许模型写正式状态|保留原件，交接面板读取原格式；运行边界继续拒绝原始样例，待李彦颜确认转换/版本，不放宽已有校验|
|权限|H06文字称全部引用yes，但H2实际C007/C011/C014/C015均为conditional；request样例将它们设true|标出条件证据，真实模型入口不开放，待张红/机构确认脱敏范围|
|数据状态|信封demo但permitted_cases含public真实案例|只作为离线交接样例，不把demo标记当脱敏或外发许可|
|错误码|设计用MISSING_EVIDENCE/MODEL_UNAVAILABLE及INVALID_OUTPUT retryable=true，现H01为INSUFFICIENT_DATA/UPSTREAM_UNAVAILABLE且错误信封规则不同|登记H05反馈，禁止未经版本确认替换运行协议|
|复核|H2新版本待张红复核；第二账号未定，C009/C010书面确认未到|沿用已有H07边界；本次H06不自动批准或解除阻塞|

## 验证

前端27/27测试通过，TypeScript/Vite构建通过。新增测试复核18源文件哈希/原候选字段、离线来源、条件授权、原H2拒绝记录保留及不兼容样例拒绝。服务端现有25/25测试与语法构建复跑通过，不以交付方离线6/6代替本地验证。交接组件渲染验证通过：3候选、条件授权提示、无C009/C010链接。重启本地服务后，/api/health正常、个人API选题/报告配置保留，/topics页面HTTP200；未进行浏览器点击验收。本轮未进行新真实Coze调用或模型付费请求。