# AI 选题推荐工作流 topic-1.0

2026-12-10：用户明确授权黄小娟/Codex接手原李彦颜工作流实现；H01正式接口与V0.3契约保持原负责人版本不变。本实现与运营报告独立，不循环调用。

## 已实现

所选案例/账号 → 服务端权限过滤及案例重建 → H01信封 → 独立TOPIC提示词 → OpenAI兼容模型或扣子 → 引用/渠道/状态校验 → 候选保存 → 人工复核 → 新增pending/untested选题。

复用“模型设置”的直连配置，不重新保存密钥。六节点：Start、ValidateInput、BranchInputValid、LLM_TopicRecommend、ValidateOutput、End。共享网络/错误处理模块，独立提示词位于server/topic-workflow.mjs的TOPIC_SYSTEM_PROMPT，独立H01 TOPIC输出校验，不复用REPORT的业务提示词。

运行http://127.0.0.1:5174/topics，选择DEMO模式，勾选案例和账号，选择“已配置模型 · AI推荐”生成并保存候选。没有可用模型时可用明确标记的离线模板验证流程，不能算真实AI结果。扣子模式需另行配置已发布TOPIC工作流ID与调用权限，不会在扣子空间自动创建工作流。

复核必须填写依据。accepted新增随机唯一topic_id、review_status=pending、validation_result=untested；needs_changes/rejected只记候选复核，不写正式Topic。每个候选版本的决策不可覆盖，重新生成会保留原记录。未更改原H1/H2/H3，H2 rejected保持不变。正式Topic写入前经V0.3 Schema校验，目标受众及候选版本留在DTO，不新增共享字段。

## 权限与数据

当前仅允许服务端已存DEMO案例；请求中的案例摘要及许可声明不可信，实际模型输入只从服务端重建。真实分区、C009/C010、无效或重复ID均在调用前阻断；2026-12-11已接收张红H02：5条yes、6条conditional、4条no。当前接口仍仅允许DEMO；H02接收不自动开启真实外发，有条件案例需字段级去标识化及专门联调。无需报告摘要也能独立运行，首版report_summary=null，项目背景不接受任意外部原文。

topic_runs保存版本、输入/输出及执行轨迹；topic_decisions保存人工意见和对应新Topic编号，均进入本机SQLite、不进入公开Git。请求ID幂等，HTTP并发合并同一请求，失败不保存；空闲重试仍沿原ID，输入不同会拒绝。

## API

- POST /api/topics/generate：{space,request_id,mode:direct|coze|offline,case_ids:[],channel_ids:[]}。
- GET /api/topics/candidates?space=demo|real：已保存候选与复核记录。
- POST /api/topics/review：{space,request_id,candidate_ref,decision:accepted|needs_changes|rejected,note}。
- 原/api/topics/run保留H01/H04扣子适配兼容，不替代新页面的候选持久化入口。

## 本轮验证与限制

前端20项、服务端22项自动化测试通过，生产构建通过。新增测试覆盖引用错误、未配置、真实数据调用前拦截、候选与原选题隔离、幂等和人工采纳状态。

浏览器验证：选择DEMO案例/账号、离线候选生成保存、填写复核并采纳为待审、刷新后候选及新Topic均保留。

实际AI调用尝试失败：本机配置指向127.0.0.1:11434的qwen2.5:7b，但该端点不可达；未在PATH和默认安装目录发现Ollama。未更改已有配置，未自动安装或下载模型。失败未保存为AI结果。扣子TOPIC未配置。配置可用模型后才能完成真实AI调用验收；本轮不得称已完成线上AI验收或真实机构试点。
