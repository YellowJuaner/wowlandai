# 最小 AI 验证 Demo（LYY-02）

本目录提供一次**最小、可复现**的结构化 AI 选题验证：用张红提供的真实公开案例，经单一模型与简单提示词，输出符合 Topic Schema 的选题建议 `analysis_results.json`。**不比较多模型、不生成宣传成品、不提交任何密钥。**

## 输入

- `../contracts/real_data/cases.json`（15 条真实公开案例，由 `cases.xlsx` 转换，字段与契约一致）
- 本次实际用于证据的案例：C001、C002、C004、C005、C007、C008、C009、C010、C011、C014、C015
- 选题方向参考张红 `case_findings.md` 的 H1/H2/H3 三条假设（证据案例与局限均来自该文件）

## 模型与提示词配置

- **模型**：单一通用大语言模型即可（本次验证使用 WorkBuddy 会话内置模型，未调用任何第三方付费接口）。
- **提示词要点**（`prompt.md` 为可复制模板）：
  1. 仅使用输入案例中的信息，不虚构数据；
  2. 输出为 JSON 数组，每条含 `topic_id`、`topic_title`、`evidence_case_ids`、`recommendation_reason`、`recommended_platforms`、`suggested_format`、`validation_metrics`、`limitations`、`review_status`、`data_status`；
  3. `evidence_case_ids` 必须引用真实存在的案例 ID；
  4. `limitations` 必须写明样本局限，不得推断月捐增长；
  5. `data_status` 用 `public`，`review_status` 用 `pending`。
- **不记录密钥**：本流程无需 API Key；若改用其他模型，密钥仅在本机环境变量中配置，不写入仓库。

## 操作步骤（可复现）

1. 转换真实数据（若源文件更新）：
   ```bash
   python convert_real_data.py
   ```
   从桌面 `cases.xlsx` 与 `郭宇_账号台账.xlsx` 生成 `contracts/real_data/` 下的 CSV 与 JSON。
2. 复制 `prompt.md`，把 `cases.json` 内容填入占位处，发送给单个模型。
3. 将模型输出保存为 `../analysis_results.json`。
4. 运行校验（需 `jsonschema`）：
   ```bash
   python ../contracts/validate_real_data.py
   ```
   校验覆盖：DEMO/真实样例 Schema、ID 唯一、证据引用存在、缺失值口径。本次运行结果：15 项全部通过。

## 输出

- `../analysis_results.json`：3 条选题，分别对应 H1（紧急事件公益资助的信息呈现）、H2（年度成果汇报可读性）、H3（公益日跨账号联动）。

## 局限

- 仅为**一次**最小验证，不构成效果证明；高互动案例多为第三方或大账号，未控制粉丝量、事件热度与推荐流量。
- `views`/`reads` 无可见公开数值，全部留空；点赞“1.7万”“24.5万”等非精确整数未入库。
- 收藏数未进入契约字段（记在 `features`），不能据此判断“收藏备用”行为。
- AI 输出需张红核对证据真实性、黄小娟确认前端字段后才可作为正式选题。
