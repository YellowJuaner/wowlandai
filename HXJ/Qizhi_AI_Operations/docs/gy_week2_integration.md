# 郭宇第二周交付接入记录

2026-12-05：将 `GY/郭宇12.4交付/channels.csv` 的 15 个账号同步至前端公开数据快照。账号 ID 保持不变，缺失值转为 null，全部保持 public。来源路径及 SHA256 保存在 `frontend/src/mock/real/channels-source.json`。

复现：在 frontend 目录执行 `node scripts/sync-gy-channels.mjs`（Node 22.18+），然后 `npm test`、`npm run build`。在页面选择“真实公开数据”，进入“03 账号管理”。DEMO 账号及本地编辑数据独立保留。

核查结果：8 个账号活跃度待核，9 个账号缺主页链接。公开存在性核查不代表已取得后台权限。抖音为推荐主试点，B 站为备选，均未标为已授权或已连接 API。

## 未导入业务数据的资料

- field_mapping.md 按 V0.1 框架编写，实际导出列、累计口径与 V0.3 时间窗仍须契约负责人确认，不自动转换为 24h/7d 指标。
- authorization_confirmation.md：机构对接人、导出人、数据范围确认及时间仍待回填。
- monthly_giving.md：专属入口、按周导出及人数金额汇总仍待机构/公益平台确认，不创建月捐归因记录。
- annual_milestones.md：历史活动仅供参考，未来节点未确认，不创建正式日历排期。
- feature_comparison.csv：保留为研究成果，不据此承诺本系统平台能力。

## 外部阻塞

郭宇协调机构补齐：9 个主页分享链接；5 类后台截图与首批原始导出；授权确认；月捐入口及汇总能力答复；未来公益节点确认。原始材料不提交公开仓库，不接收密码、验证码、Cookie。

源文档存在 B 站主页“已提供/待提供”的不同表述，当前以 channels.csv 中已提供的链接为准。原始交付不修改。
