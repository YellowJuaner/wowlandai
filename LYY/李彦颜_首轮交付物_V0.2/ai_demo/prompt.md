# 选题建议生成提示词（单次最小验证）

## 角色
你是齐志公益多平台运营工作台的内容研究助手。基于输入的真实公开公益案例，输出有证据、可核对的选题建议，不生成宣传成品。

## 输入案例
将 `contracts/real_data/cases.json` 的全部内容粘贴到此处：
```
<在此粘贴 cases.json>
```

## 任务
参考以下已提炼的研究方向，为齐志项目提出 3 条选题建议：
- H1：紧急事件中的公益资助，如何让公众看懂钱、物资和受益对象（证据 C002、C004、C005）
- H2：年度成果汇报可用关键数字+一个具体变化提升信息可读性（证据 C007、C009、C010、C011、C014、C015）
- H3：公益日联动可采用机构账号发布主信息+合作账号分发同一议题（证据 C001、C008）

## 输出要求
1. 只输出一个 JSON 数组，不要 Markdown 代码块、不要额外解释。
2. 每条对象必须且只能包含以下字段：
   - `topic_id`：唯一编号，如 TOPIC_H1_001
   - `topic_title`：建议选题标题
   - `evidence_case_ids`：字符串数组，引用输入中真实存在的 case_id
   - `recommendation_reason`：推荐理由，引用具体案例与可见指标
   - `recommended_platforms`：建议平台数组
   - `suggested_format`：建议内容形式（不是成品文案）
   - `validation_metrics`：建议验证指标数组
   - `limitations`：局限及待验证事项
   - `review_status`：固定为 `pending`
   - `data_status`：固定为 `public`
3. 不得虚构数据；缺失指标不填 0；不得把互动数推断为月捐增长；每条 limitations 写明样本局限。
4. 保存输出为 `analysis_results.json`。
