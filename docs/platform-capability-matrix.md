# 四平台官方能力核查（2026-12-02）

本表记录公开官方文档，不表示齐志账号已授权、已同步或真实调用通过。当前四平台真实调用均为 BLOCKED；先使用经机构授权的后台导出文件导入。

| 平台/核心台账 | 官方依据 | 已确认的公开能力与前置条件 | 齐志授权/调用状态 | 安全替代 |
|---|---|---|---|---|
| 微信服务号 004、订阅号 005 | [微信公众平台](https://mp.weixin.qq.com/)、[公众号开发文档入口](https://developers.weixin.qq.com/doc/offiaccount/) | 两账号需分别确认主体、认证、AppID/AppSecret、接口权限和 IP 白名单。此轮官方子页面未能可靠读取，**具体统计接口及两种账号可用字段待管理员后台核实**。 | 未收到凭证/权限清单；未调用 | 分账号导出图文与阅读数据 |
| 抖音 007 | [抖音权限表](https://open.douyin.com/platform/resource/docs/accession-guide/type-and-permission/)、[视频数据接口](https://open.douyin.com/platform/resource/docs/openapi/video-management/douyin/search-video/video-data) | `video.data` 与相关数据权限默认关闭，需管理中心申请和账号用户授权；视频数据接口要求 token 与 open_id。需核对应用主体、回调、配额。 | 未收到应用/账号授权；未调用 | 后台视频清单与原始指标导出 |
| B站 008 | [开放平台文档](https://open.bilibili.com/doc/)、[授权权限查询](https://open.bilibili.com/doc/4/08f935c5-29f1-e646-85a3-0b11c2830558) | 官方说明有授权后的用户/稿件数据；开发者身份审核、创建应用及 UP 主授权是前置条件；部分接口需申请 scope 与签名。具体数据字段须按获准接口核实。 | 未收到应用/UP 主授权；未调用 | 创作中心稿件和数据导出 |
| 小红书 009 | [开放 scope](https://openaccount.xiaohongshu.com/docs/scope)、[快速接入](https://openaccount.xiaohongshu.com/docs/quick-start) | 当前官方文档仅开放 `basic_info`；`read_notes`、`user_profile` 等标为规划中。不能把 OAuth 登录等同笔记运营数据接口。 | 无笔记数据 API 可验证；未调用 | 创作后台获准导出或人工录入 |

接入状态必须分为：官方文档有能力、机构符合资格、应用获批、账号授权、真实调用通过、真实数据入库。公开主页/台账不满足后五项。禁止使用登录 Cookie、非官方接口或绕过限制抓取。平台状态 API 在未获授权前只提供 `unavailable/pending`，不显示“已接入”。
