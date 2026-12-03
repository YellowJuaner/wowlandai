# 首周 Web 原型独立测试报告

测试日期：2026-11-30（Asia/Shanghai）｜对象：`frontend/`、V0.1 DEMO 契约与李彦颜 V0.2 `real_data`

## 结论

首周重点页面在本地浏览器中可加载，账号搜索空状态、表单 URL 校验及新增保存已实际操作通过。`npm run build` 与 `npm test`（6 项）通过。六页路由已在源码中配置；V0.2 真实公开数据模式完成 19 项浏览器联调，真实账号页只读，案例、选题、空状态与来源标签均验证通过。

## 第一轮：发现问题

| 编号 | 检查结果 | 处理 |
|---|---|---|
| R1 | 首页曾将 Metric.views 跨平台求和，可能形成无意义总量 | 已反馈开发者；改为“有播放值的记录”条数 |
| R2 | 顶栏路由名称曾只读取首次路径，页面切换后可能保留旧名称 | 已反馈开发者；改用 `useLocation()` |
| R3 | 账号详情曾只有历史内容条数，无历史记录入口或内容 | 已反馈开发者；详情现列出该账号关联的 Post |

## 第二轮：修复后复查

| 验证项 | 实际方法与结果 |
|---|---|
| 安装 | `npm install --no-audit --no-fund`，成功 |
| 生产构建 | `npm run build`，TypeScript 与 Vite 构建成功。Vite 对 React Router 包内 `use client` 指令有非阻塞提示 |
| DEMO 数据 | `npm test`，3 项通过：六集合 ID/来源标记、跨对象引用、未知指标保留 null |
| 首页 | Chrome 打开 `http://127.0.0.1:5173/`，可见 Channel、Post、Plan、Metric 样例及 DEMO 提示；修复后的播放记录只计条数 |
| 账号页 | Chrome 打开 `/accounts`，可见统一样例账号和筛选控件；输入不存在账号后显示空状态 |
| 表单校验 | 新增“测试平台/测试账号”，输入非法主页 URL 后出现错误提示，未保存 |
| 本地新增 | 将主页地址改为合法 `https://` 后保存，列表由 1 变 2；回到首页仍显示 2，符合浏览器本地覆盖层的预期 |
| 数据契约 | 前端 `types/contract.ts` 六类类型与 V0.1 数据字典字段一致；`services/data.ts` 独立加载六份样例与本地 Channel 覆盖层 |
| 四个基础页面 | Chrome 逐页打开 `/calendar`、`/cases`、`/topics`、`/analytics`，分别看到计划记录、案例列表、选题依据与局限、内容指标；未见运行时错误。它们仍属首周基础展示 |

截图：`screenshots/overview.png`、`screenshots/accounts.png`、`screenshots/accounts-empty.png`。账号截图包含仅在测试浏览器中新增的“测试账号”；它不是机构真实账号，也没有写入仓库样例 JSON。

## 第三轮：V0.2 真实数据联调（2026-11-30）

数据来源：首周交付包 `李彦颜_首轮交付物_V0.2/`；快照复制到 `frontend/src/mock/real/`，DEMO 保持不动。

| 验证项 | 实际方法与结果 |
|---|---|
| 数据源切换 | 侧边栏切到“真实公开数据 V0.2”，徽标、顶栏、侧栏版本同步变化；刷新后保持选择 |
| 概览 | 显示 15 公开账号、15 公开案例、3 条 AI 选题、0 条传播指标；Post / Plan / Metric 空状态有解释，不填 DEMO |
| 账号页 | 15 行；无“新增账号”和“编辑”；详情显示“公开信息”“首轮未导入 Post 记录” |
| 案例页 | 15 条；详情显示播放/阅读/点赞/评论/分享原始值、传播特征、参考价值和可点击原文链接 |
| AI 选题 | 3 个面板；显示 `review_status=pending`，证据 ID 能解析到案例标题与全文 |
| 传播分析 | 真实模式显示“未含 Metric 记录”，不生成图表、不计算月捐转化 |
| 切回 DEMO | 徽标、样例统计与账号新增/编辑恢复 |
| 运行时错误 | 无控制台错误；补齐 `favicon` 后无 404 |
| Node 测试 | 6 项通过：3 项 DEMO + 3 项 V0.2 真实快照（条数/来源、ID 与引用、来源链接与 null 口径） |
| 生产构建 | `npm run build` 通过 |

截图：`screenshots/real-overview.png`、`screenshots/real-accounts.png`、`screenshots/real-cases.png`、`screenshots/real-topics.png`、`screenshots/real-analytics.png`。浏览器 QA 由 Playwright 驱动本机 Edge，无头模式执行；19 项断言全部通过。

## 尚未完成或受限的验证

- 已收到李彦颜 V0.2 真实公开数据（15 账号、15 案例、3 条离线 AI 选题）；仍无机构授权后台数据、Post / Metric / Plan 与可靠的月捐归因，不能验证真实运营表现。
- Windows 的默认 `python` 指向 Microsoft Store 占位程序，系统无 `py` 启动器；本次改用 E 盘 Anaconda Python 运行了 V0.1 与 V0.2 的 Schema/引用校验。Node 测试继续覆盖 ID、引用与 null 口径，但不替代 Schema 全量校验。
- 真实数据模式已验证账号、案例、选题与空状态；运营日历与传播分析因缺 Post / Metric，无法验证“内容→传播→复盘”的完整链路。
- 未执行月捐归因或跨平台总量评估；DEMO 与真实快照均不能作为业务效果证据。

## 复测建议

收到李彦颜确认的契约版本后，先运行 Schema 和引用校验，再以张红案例、郭宇账号样例复查列表与详情；浏览器逐页核查四个基础页面以及窄屏布局。

## 2026-12-01 网页改进验证

改动：选题证据可点击跳转到案例详情（`/cases?case=C002`，详情页反向显示“被以下选题引用”）；案例库按机构、发布账号属性筛选，按发布时间排序，评论数排序仅在选定单一机构后启用；账号页增加台账核实条（已核实 6 / 待核实 9 / 缺主页链接 9）与“只看需补齐”；运营日历增加月视图并预置 5 个公益节点；logo 与 favicon 改用 `BASE_URL`，支持子路径部署；新增 `src/vite-env.d.ts`。

结果：`npm test` 6/6 通过；`npm run build` 通过；`vite build --base /qizhi/` 产物中 logo 路径为 `/qizhi/assets/...`。无头 Chromium 浏览器自动检查 15 项通过，控制台无错误（证据链接 11 个、跳转与返回、机构内评论排序 C001 居首、第三方个人筛选 3 条、未知案例 ID 提示、2027 年 9 月显示中华慈善日与 99 公益日、DEMO 计划出现在 12 月 2 日、DEMO 新增按钮保留）。截图：`screenshots/real-accounts-verify.png`、`real-topics-evidence.png`、`real-cases-filter.png`、`real-calendar-sep.png`、`demo-calendar.png`。

## 2026-12-01 第二周原型：数据看板、发布与验证、数据导入

改动：新增 3 个页面（数据看板、发布与验证、数据导入），侧边栏共 9 个页面。扩展层类型 `src/types/extension.ts` 为契约建议，DEMO 样例在 `src/mock/ext/`（12 条作品 × 2 个观察窗口、4 周账号快照、4 周渠道月捐记录、计划审核、选题验证），全部标为 `demo`。真实数据模式下这些集合为空。新增服务 `analytics.ts`、`importer.ts`、`workflow.ts`、`contentBridge.ts`、`extension.ts`，共用组件抽到 `src/ui.tsx`，新增内容创作组接口说明 `docs/content_creation_interface.md` 和契约建议 `docs/contract_proposal_v0.3.md`。`contracts/` 未改动。

单元测试：`npm test` 15/15 通过，其中原有 6 项，新增 9 项（`tests/extension.test.mjs`）。新增测试覆盖：扩展样例全部为 DEMO 且外键有效，24 小时数值不超过 7 天；中位数跳过 null；基线只在同账号内比较，样本不足时提示，null 不当作 0；周快照变化值在缺数据时为 null；月捐转化在分子或分母未知、或周期不匹配时不计算；CSV 解析能处理 BOM、引号和 CRLF；导入校验能识别必填缺失、外键不存在、ID 重复、取值不在枚举内、日期格式、“1.7万”缩写、比例越界和 0 值提醒；未完成必填检查项时不能审核通过，不能跳过审核，已发布为终态；创作简报带证据和 6 条约束，草稿校验能拒绝 plan_id 不一致、未知 brief_id、非 http 链接和类型错误。

构建：`tsc -b` 与 `vite build` 通过。

浏览器：无头 Chromium 对构建产物检查 32 项，全部通过，控制台无错误。检查内容包括：9 个导航项及高亮正确；数据看板周概况的粉丝数和净增值，主页访问缺数据时显示提示；12 条复盘行和基线标签；复盘卡显示结论和流量来源；月捐转化为 3 / 4120 × 1000 = 0.73，未知人数显示“暂无数据”；24 小时窗口切换；必填项未完成时“审核通过”不可点，全部勾选后可点；导出简报内容正确；错误草稿被拒绝并列出原因，正确草稿被接收；结论为“初步支持”但依据少于 3 条时有提醒；刷新后审核状态和验证结论保留；导入 2 行时 1 行通过、1 行报错，并列出 5 类错误；真实数据模式下三个新页面显示“待契约确认”，原有页面不受影响，DEMO 扩展数据没有混入，导入不接受 DEMO 作品 ID。

截图在验证环境中生成，没有放入 `screenshots/` 目录（该目录已按要求移除）。如需截图，请在本地运行后重新截取。
