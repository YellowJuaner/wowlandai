"""V0.3 草案校验：九类对象 Schema、ID 唯一、跨表引用、比例与窗口约定。
依赖：jsonschema >= 4.18。运行：python validate_v03.py
"""
from pathlib import Path
import json
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent
SCHEMAS = ROOT / "schemas"
EXAMPLES = ROOT / "examples"

# 对象 -> (schema文件, 样例json, 主ID字段)
OBJECTS = {
 "channel": ("channel.schema.json", "channels.json", "channel_id"),
 "post": ("post.schema.json", "posts.json", "post_id"),
 "case": ("case.schema.json", "cases.json", "case_id"),
 "metric": ("metric.schema.json", "metrics.json", "metric_id"),
 "topic": ("topic.schema.json", "topics.json", "topic_id"),
 "plan": ("plan.schema.json", "plans.json", "plan_id"),
 "post_window_metric": ("post_window_metric.schema.json", "post_window_metrics.json", "window_metric_id"),
 "channel_snapshot": ("channel_snapshot.schema.json", "channel_snapshots.json", "snapshot_id"),
 "donation_source": ("donation_source.schema.json", "donation_sources.json", "donation_record_id"),
}

checks, fails = [], []
def check(name, ok, detail=""):
    checks.append((name, ok, detail))
    if not ok: fails.append(f"{name}: {detail}")

id_sets = {}
for obj, (sf, ef, idf) in OBJECTS.items():
    schema = json.loads((SCHEMAS / sf).read_text(encoding="utf-8"))
    data = json.loads((EXAMPLES / ef).read_text(encoding="utf-8"))
    v = Draft202012Validator(schema)
    errs = []
    for i, item in enumerate(data):
        for e in v.iter_errors(item): errs.append(f"[{i}] {e.message}")
    check(f"{obj} schema ({len(data)}条)", not errs, " | ".join(errs[:4]))
    ids = [x[idf] for x in data]
    check(f"{obj} ID唯一", len(ids) == len(set(ids)), str(ids))
    id_sets[obj] = set(ids)

# 跨表引用（外键存在）
for obj, (_, ef, _) in OBJECTS.items():
    data = json.loads((EXAMPLES / ef).read_text(encoding="utf-8"))
    bad = []
    for item in data:
        for field, target in [("channel_id","channel"), ("post_id","post"), ("topic_id","topic")]:
            if field in item and item[field] is not None and item[field] not in id_sets[target]:
                bad.append(f"{item.get(list(item)[0])}:{field}->{item[field]}")
        for cid in item.get("evidence_case_ids", []) or []:
            if cid not in id_sets["case"]: bad.append(f"evidence_case:{cid}")
        for pid in item.get("validation_post_ids", []) or []:
            if pid not in id_sets["post"]: bad.append(f"validation_post:{pid}")
    check(f"{obj} 外键引用存在", not bad, ", ".join(bad[:5]))

# 比例与窗口约定
pwm = json.loads((EXAMPLES / "post_window_metrics.json").read_text(encoding="utf-8"))
for item in pwm:
    ts = item.get("traffic_source") or {}
    s = sum(ts.values())
    check("traffic_source 合计接近1", abs(s - 1.0) < 0.05 or not ts, f"sum={s}")
    check("window 取值合法", item["window"] in ("24h", "7d"), item["window"])
    for k in ("completion_rate", "non_follower_ratio"):
        val = item.get(k)
        check(f"{k} 在0-1", val is None or 0 <= val <= 1, str(val))

print("=" * 60)
for name, ok, detail in checks:
    print(("PASS" if ok else "FAIL"), name, ("- " + detail if detail and not ok else ""))
print("=" * 60)
print(f"总计 {len(checks)} 项，通过 {sum(1 for _,ok,_ in checks if ok)}，失败 {len(fails)}")
if fails: raise SystemExit(1)
print("V0.3 DRAFT ALL CHECKS PASSED")
