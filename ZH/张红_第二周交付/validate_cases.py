# -*- coding: utf-8 -*-
"""按 V0.3 case.schema.json 校验本目录 cases.csv。

运行：python validate_cases.py（在本目录直接运行即可）
依赖：jsonschema>=4.18
说明：优先使用本目录附带的 case.schema.json，脱离仓库也能校验。
"""
import csv
import json
from pathlib import Path
from jsonschema import Draft202012Validator

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SCHEMA = HERE / "case.schema.json"
if not SCHEMA.exists():
    SCHEMA = REPO / "LYY" / "李彦颜_12.03交付" / "contracts" / "schemas" / "case.schema.json"
CSV = HERE / "cases.csv"

schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
validator = Draft202012Validator(schema)
INT_FIELDS = ["views", "reads", "likes", "comments", "shares"]

errors = []
ids = []
with CSV.open("r", encoding="utf-8-sig", newline="") as f:
    rows = list(csv.DictReader(f))

for row in rows:
    obj = {}
    for k, v in row.items():
        if k in INT_FIELDS:
            obj[k] = None if v.strip() == "" else int(v)
        else:
            obj[k] = None if v.strip() == "" else v
    ids.append(obj["case_id"])
    for e in validator.iter_errors(obj):
        errors.append(f"{obj.get('case_id')}: {list(e.path)} {e.message}")

if len(rows) != 15:
    errors.append(f"行数应为 15，实际 {len(rows)}")
if len(ids) != len(set(ids)):
    errors.append("case_id 不唯一")
if any(not (r.get("account_type") or "").strip() for r in rows):
    errors.append("存在 account_type 为空的案例")

print("=" * 60)
print(f"案例数: {len(rows)}；唯一 case_id: {len(set(ids))}")
print(f"account_type 覆盖: {sum(1 for r in rows if (r.get('account_type') or '').strip())}/{len(rows)}")
if errors:
    print("FAIL")
    for e in errors[:20]:
        print(" -", e)
    raise SystemExit(1)
print("PASS: 全部案例通过 V0.3 case.schema.json 校验，account_type 已补齐")
print("=" * 60)
