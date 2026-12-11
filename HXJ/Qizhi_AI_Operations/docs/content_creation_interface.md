# 内容创作组接口说明（brief-0.1，草案）

版本：brief-0.1｜日期：2026-12-01｜代码：`frontend/src/services/contentBridge.ts`｜状态：草案，待内容创作组与李彦颜共同确认

## 为什么要有这个接口

本工作台按 AGENTS.md 不生成宣传成品，文案、脚本、图片和视频由另一组负责。两边需要一个固定的交接格式。有了它，运营侧交出去的选题会带着证据和约束，创作组交回来的草稿也能直接进入发布前检查，不用靠聊天记录对齐。

交接分两步：

1. **出站 `ContentBrief`（创作简报）。** 运营人员在“发布与验证”页点“导出创作简报”，得到一个 JSON 文件，里面有已审核选题、计划、证据出处、局限、必须遵守的约束和官方月捐入口。
2. **入站 `ContentDraft`（草稿元数据）。** 创作组完成草稿后，按下面的格式交回一个 JSON 文件，只写草稿的元数据，素材本体放在创作组自己的网盘或飞书。运营人员上传后，工作台会校验格式，通过后计划自动进入“待审核”，创作组的自查项会预先勾上。

首版用文件交换。格式稳定后，再按文末的 REST 草案接后端。

## ContentBrief（运营 → 创作组）

| 字段 | 类型 | 说明 |
|---|---|---|
| `schema_version` | `"brief-0.1"` | 格式版本 |
| `brief_id` | string | `BRIEF_<plan_id>` |
| `plan_id`、`topic_id`、`channel_id` | string | 关联的计划、选题、账号 |
| `topic_title` | string | 选题标题 |
| `platform` | string \| null | 发布平台 |
| `scheduled_at` | string \| null | 计划发布日期，ISO 8601 |
| `suggested_format` | string \| null | 建议形式，例如“短视频，完整列出金额、物资、受益对象、执行进度” |
| `recommendation_reason` | string | 推荐依据 |
| `evidence[]` | `{case_id, title, source_url, summary}` | 证据案例的出处与摘要。**只供参考，不得复制原素材** |
| `limitations` | string | 选题局限，创作时不能夸大 |
| `validation_metrics[]` | string[] | 发布后要看的指标 |
| `constraints[]` | `{id, text}` | 必须满足的约束，与发布前检查清单一一对应 |
| `official_donation_entry` | string \| null | 该账号专属的官方月捐入口说明；为空表示待机构提供，**此时不得自行放捐赠链接** |
| `created_at` | string | 导出时间 |
| `data_status` | `public` / `authorized` / `demo` | 数据来源类别 |

当前的约束 ID：`minor_privacy`（未成年人信息授权或打码）、`facts_checked`（事实核对）、`official_donation`（官方月捐入口）、`source_cited`（注明来源）、`ai_label`（AI 内容标注）、`tags_series`（话题与合集，非必填）。

## ContentDraft（创作组 → 运营）

```json
{
  "schema_version": "brief-0.1",
  "draft_id": "DRAFT_20261203_01",
  "brief_id": "BRIEF_PLAN_DEMO_001",
  "plan_id": "PLAN_DEMO_001",
  "title": "草稿标题",
  "kind": "video",
  "asset_url": "https://（创作组网盘或飞书链接）",
  "caption": "发布文案草稿，可为 null",
  "hashtags": ["#公益", "#儿童成长"],
  "self_checked": ["minor_privacy", "facts_checked", "source_cited", "ai_label"],
  "ai_generated": true,
  "submitted_by_role": "内容创作组",
  "submitted_at": "2026-12-03",
  "data_status": "demo"
}
```

校验规则：`brief_id` 必须对应一份已导出的简报，`plan_id` 必须与简报一致。`kind` 只能取 `video`、`image_text`、`article`、`live_script` 之一。`asset_url` 只接受 http(s) 链接。`ai_generated` 必须是布尔值。`hashtags` 和 `self_checked` 必须是字符串数组。校验不通过时，页面逐条列出原因。

## 边界

工作台只保存草稿的元数据和链接，不保存素材本体，也不调用任何生成模型。创作组勾选的自查项，只用来预先勾上运营侧的检查清单，最终仍由运营侧的审核人确认。草稿中涉及未成年人的素材，按 `minor_privacy` 约束处理后再交回链接。

## REST 草案（第 3 周以后，未实现）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/v1/briefs?status=approved` | 创作组拉取待创作的简报 |
| POST | `/api/v1/drafts` | 创作组提交草稿元数据，请求体为 `ContentDraft` |
| GET | `/api/v1/drafts/{draft_id}/review` | 查询审核状态和退回意见 |

鉴权、限流和存储位置待后端方案确定后再定。字段变化时升级 `schema_version`，并在本文档记录。

## 待两组确认

1. `kind` 的取值是否够用，是否需要加入“直播口播”“长图”等类型。
2. 草稿被退回时，意见用什么字段回传，比如另加一个 `review_comments`。
3. 素材存放在哪里，链接的有效期多长。
4. 创作组是否需要拿到发布后的复盘数据，比如只读的复盘卡链接。

## 2026-12-11 页面内交接更新

默认流程改为：计划旁点击查看简报/提交草稿 → 页面查看证据、局限与约束 → 填写标题、形式、飞书/网盘链接、文案说明、话题、AI使用情况及创作组自查 → 提交后进入待审核。无需下载和回传JSON；文件导入导出保留在备用折叠区。内部仍使用brief-0.1 DTO，不修改正式V0.3契约。

已创建简报与已提交草稿按数据源隔离保存在当前浏览器localStorage，刷新后可选择简报继续使用。未提交的输入不承诺自动保存；无跨电脑协作或服务端持久化，不代表团队已收到通知。存储失败有提示，仍可下载备份。真实分区计划/审核未开放，保持原限制。

提交新稿或修订稿会清空审核人核对清单及原审核人，退回pending_review；创作组自查单独展示，不再自动充当审核完成。已排期/发布/取消计划禁止直接提交替换稿，需要先按原流程调整状态。JSON导入使用同一入口和检查。

验证：前端29/29测试、TypeScript/Vite构建通过；新增测试覆盖旧批准失效、审核清单重置、锁定状态拒绝及链接/关联校验。组件渲染检查通过，已有草稿字段可回填且无需文件选择；/workflow HTTP200。未执行浏览器点击端到端验收。
