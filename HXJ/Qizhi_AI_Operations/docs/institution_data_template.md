# 机构数据模板和填写说明

使用 UTF-8 逗号分隔文件，保留英文表头。将 ID 列设为文本，避免前导零丢失。样例全部虚构，供隔离联调用。不要把样例提交到正式库。网页 `/import` 也能下载表头。请同时提供导出来源、统计口径、时区、授权范围、核验人和日期，这些说明另附，勿在 CSV 中增加列。

|提交次序|空模板|虚构样例|必填字段|可选字段|
|---|---|---|---|---|
|1 账号|[accounts](templates/accounts.csv)|[示例](examples/accounts.csv)|account_id 唯一账号号、account_name 账号名、platform 平台|organization 所属机构、status 状态|
|2 内容|[content](templates/content.csv)|[示例](examples/content.csv)|content_id 内容编号、account_id、platform、title 标题|publish_time 发布时间、content_type 形式、topic 主题、url 公开链接|
|3 指标|[metrics](templates/metrics.csv)|[示例](examples/metrics.csv)|metric_id 指标编号、content_id、account_id、platform、period_start 开始日、period_end 结束日|下表九项计数|
|独立案例|[cases](templates/cases.csv)|[示例](examples/cases.csv)|case_id 案例编号、title 标题、summary 脱敏摘要、category 分类、source 来源、source_url 来源链接、published_at 发布日、verified 核实标记|无|

|指标|填写口径|
|---|---|
|views|播放或浏览次数，在附注中写明平台口径|
|likes / comments / shares / favorites|点赞、评论、转发、收藏次数|
|followers_gained|新增粉丝数，当前不支持负的净变化|
|profile_visits|主页访问次数|
|donation_clicks / donation_conversions|月捐入口点击数和实际转化数，分别取自获授权的统计。互动量不能推导转化|

计数使用非负安全整数，未知留空或 JSON `null`，实测为零才写 0。时间范围按 `YYYY-MM-DD`，含首尾，发布时间还可用 ISO 日期时间，如 `2026-11-08T09:00:00+08:00`。链接用 HTTP 或 HTTPS。`verified` 接受 `true/false`、`1/0`、`是/否`、`yes/no`。不同类型的主键也不能重复，外键须沿用原 ID。不要导入密码、令牌、受助人身份或未经许可的个人与儿童资料。

## 四份关联样例

同一账号 `EX_A01` 的内容 `EX_C01` 对应 `EX_M01`。最后两列留空，表示未提供月捐数据。案例 `EX_K01` 独立且未核实。

### accounts.csv

```csv
account_id,account_name,platform,organization,status
EX_A01,示例志愿服务账号,示例平台,示例公益机构,active
```

### content.csv

```csv
content_id,account_id,platform,title,publish_time,content_type,topic,url
EX_C01,EX_A01,示例平台,示例社区志愿服务,2026-11-08T09:00:00+08:00,短视频,社区服务,https://example.org/demo/content
```

### metrics.csv

```csv
metric_id,content_id,account_id,platform,period_start,period_end,views,likes,comments,shares,favorites,followers_gained,profile_visits,donation_clicks,donation_conversions
EX_M01,EX_C01,EX_A01,示例平台,2026-11-01,2026-11-30,120,10,2,1,3,4,8,,
```

### cases.csv

```csv
case_id,title,summary,category,source,source_url,published_at,verified
EX_K01,示例社区招募,演示志愿者报名流程,社区服务,虚构教学样例,https://example.org/demo/case,2026-11-07,false
```
