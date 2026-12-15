# 机构数据导入协议 v1

入口 `/import`，选择机构导入区域。先导入账号，再导入内容，最后导入指标。案例可以独立导入。每次先预览，核对申请授权、字段、来源和错误行后再确认。原有本地 CSV 分析功能保留，只有确认导入才会写入机构库。字段见[可下载模板和关联样例](institution_data_template.md)。

## 请求流程

1. `GET /api/v1/import/templates/:type` 返回 200，`data` 包含 `type,filename,content_type,content`。`content` 是 CSV 表头，响应本身为 JSON。`:type` 为 `accounts`、`content`、`metrics`、`cases`。
2. `POST /api/v1/import/:type/preview` 接受 UTF-8 `text/csv` 原文或 `application/json` 数组，也接受 `{"rows":[...]}`、`{"data":[...]}`。单次不超过 2 MB。请直接传文件内容，勿使用 multipart。示例请求如下。

```http
POST /api/v1/import/accounts/preview HTTP/1.1
Content-Type: application/json

[{"account_id":"EX_A01","account_name":"示例志愿服务账号","platform":"示例平台"}]
```

3. 预览 HTTP 200 仅表示完成检查。`data` 包含 `type,preview_token,request_id,total,successful,failed,skipped,rows,issues`。`rows` 最多前 20 条有效数据，`issues` 最多前 200 个问题。`failed` 统计错误行数。CSV 与 JSON 的首条记录均记为第 2 行，按数据记录序号计算。以下为行级错误片段。

```json
{"row":2,"field":"account_id","reason":"duplicate_or_existing_id"}
```

4. 仅在 `failed=0` 且核实预览无误时，向同类型路径提交令牌。令牌仅在当前服务进程内有效，最长 10 分钟，最多保留 32 份，重启、淘汰或成功使用后失效。请勿把令牌放在 URL 中。

```http
POST /api/v1/import/accounts HTTP/1.1
Content-Type: application/json

{"preview_token":"prev_示例占位符"}
```

5. 服务器比对类型与原始行的 SHA-256 摘要，并重验唯一性和归属。若附上 `rows` 或 `data`，内容和顺序须与预览一致。事务写入 `import_batches` 与 `institution_rows`，不更新同名 ID。任一行失败都不入库。确认成功返回 201，下方为 `data` 示例，追踪值已缩写。

```json
{"import_id":"IMP-...","type":"accounts","request_id":"req_commit","preview_request_id":"req_preview","digest":"...","successful":1,"failed":0,"skipped":0,"id_field":"account_id","row_count":1,"created_at":"2026-12-14T00:00:00.000Z"}
```

6. `GET /api/v1/imports?page=1&page_size=20` 返回 200 和批次分页。`GET /api/v1/imports/:id` 返回 200 和回执及 `rows:[{"row":2,"data":{...}}]`，包含规范化后数据。源文件由机构另行留存。当前不跳过错误行，`skipped` 固定为 0。预览和失败操作通过日志追踪，成功批次可查库。请求超时后先查批次再决定是否重试。

## 错误和保护

- 400 表示请求损坏、令牌无效或内容变更。413 表示超过 2 MB。422 表示 CSV 解析、表头、空文件或确认时校验失败，确认最多返回 50 条问题。找不到批次返回 404。详见[错误码](error_codes.md)与[完整样例](examples/api-responses.json)。
- 机构四类主键共享唯一空间。内容和指标须引用已入库的账号，指标还须引用相同平台、相同账号的内容。平台文字须一致。拒绝未知列、重复主键、无效日期和非法数值。请勿自行填补缺失值。
- 导入按 `institution` 与 `demo`、`real` 分源使用。`account_id` 映射为 `channel_id`，`content_id` 映射为 `post_id`，`favorites` 映射为 `saves`，`period_end` 同时作为 `collected_at`。来源标签不证明授权，`verified=false` 也会入库，引用前需人工核实。
- 默认禁止向外部模型传送机构数据。导入记录、上下文和审核接口尚无角色权限，不得直接向公众开放。未接入真实平台，不能自动发布。
