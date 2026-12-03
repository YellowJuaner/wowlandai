"""校验真实样例与 AI 输出：Schema 合规、ID 唯一、跨表引用、缺失值口径。
依赖：jsonschema >= 4.18（支持 Draft 2020-12）。安装：pip install "jsonschema>=4.18"
运行：python validate_real_data.py
"""
from pathlib import Path
import json
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent
REAL = ROOT / "real_data"
SCHEMAS = ROOT / "schemas"

failures = []
checks = []


def load_json(p):
    return json.loads(p.read_text(encoding="utf-8"))


def check(name, ok, detail=""):
    checks.append((name, ok, detail))
    if not ok:
        failures.append(f"{name}: {detail}")


# 1. DEMO 样例（原包自带）
for obj in ["channel", "post", "case", "metric", "topic", "plan"]:
    schema = load_json(SCHEMAS / f"{obj}.schema.json")
    data = load_json(ROOT / "examples" / f"{obj}s.json")
    v = Draft202012Validator(schema)
    errs = [e.message for e in v.iter_errors(data[0])] if data else []
    check(f"DEMO {obj} schema", not errs, "; ".join(errs))

# 2. 真实 cases / channels 的 Schema 校验
for obj, fname in [("case", "cases.json"), ("channel", "channels.json")]:
    schema = load_json(SCHEMAS / f"{obj}.schema.json")
    data = load_json(REAL / fname)
    v = Draft202012Validator(schema)
    all_errs = []
    for i, item in enumerate(data):
        for e in v.iter_errors(item):
            all_errs.append(f"[{i}] {e.message}")
    check(f"真实 {obj} schema ({len(data)}条)", not all_errs, " | ".join(all_errs[:5]))

# 3. ID 唯一与跨表引用
cases = load_json(REAL / "cases.json")
channels = load_json(REAL / "channels.json")
topics = load_json(ROOT.parent / "analysis_results.json")
case_ids = [c["case_id"] for c in cases]
channel_ids = [c["channel_id"] for c in channels]
check("case_id 唯一", len(case_ids) == len(set(case_ids)), f"重复: {[x for x in case_ids if case_ids.count(x)>1]}")
check("channel_id 唯一", len(channel_ids) == len(set(channel_ids)), f"重复: {[x for x in channel_ids if channel_ids.count(x)>1]}")

# 4. AI 输出 schema + 证据引用
topic_schema = load_json(SCHEMAS / "topic.schema.json")
tv = Draft202012Validator(topic_schema)
topic_errs = []
for i, t in enumerate(topics):
    for e in tv.iter_errors(t):
        topic_errs.append(f"[{i}] {e.message}")
check(f"analysis_results schema ({len(topics)}条)", not topic_errs, " | ".join(topic_errs[:6]))

topic_ids = [t["topic_id"] for t in topics]
check("topic_id 唯一", len(topic_ids) == len(set(topic_ids)), str(topic_ids))
bad_refs = []
for t in topics:
    for cid in t.get("evidence_case_ids", []):
        if cid not in case_ids:
            bad_refs.append(f"{t['topic_id']}->{cid}")
check("证据案例ID均存在", not bad_refs, ", ".join(bad_refs))

# 5. 缺失值口径：不允许 0 代替未知（views/reads 全空属预期）
bad_zero = [c["case_id"] for c in cases if c.get("views") == 0 or c.get("reads") == 0]
check("views/reads 未用0填未知", not bad_zero, ", ".join(bad_zero))
check("真实案例均有来源与采集日期", all(c.get("source_url") and c.get("collected_at") for c in cases), "")

# 输出
print("=" * 60)
for name, ok, detail in checks:
    print(("PASS" if ok else "FAIL"), name, ("- " + detail if detail and not ok else ""))
print("=" * 60)
print(f"总计 {len(checks)} 项，通过 {sum(1 for _,ok,_ in checks if ok)}，失败 {len(failures)}")
if failures:
    raise SystemExit(1)
print("ALL CHECKS PASSED")
