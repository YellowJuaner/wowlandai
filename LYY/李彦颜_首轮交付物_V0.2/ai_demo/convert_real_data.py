"""将张红 cases.xlsx、郭宇账号台账.xlsx 转为契约格式的 CSV + JSON。
仅做格式转换与字段校验，不改动数值；缺失值保持空（JSON 用 null）。
用法：python convert_real_data.py
"""
from pathlib import Path
import csv
import json
from datetime import datetime, date

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
REAL = ROOT / "contracts" / "real_data"
DESKTOP = Path("C:/Users/李彦颜/Desktop")

CASE_FIELDS = [
    "case_id", "organization", "platform", "title", "source_url", "publish_time",
    "collected_at", "topic", "content_type", "summary", "views", "reads",
    "likes", "comments", "shares", "features", "reference_value", "data_status",
]
CHANNEL_FIELDS = [
    "channel_id", "platform", "account_name", "profile_url", "content_type",
    "activity_status", "available_metrics", "pilot_suggestion", "data_status",
]
INT_FIELDS = {"views", "reads", "likes", "comments", "shares"}


def norm(v):
    if v is None:
        return ""
    if isinstance(v, (datetime, date)):
        return v.isoformat() if isinstance(v, date) and not isinstance(v, datetime) else v.strftime("%Y-%m-%dT%H:%M:%S")
    return str(v)


def to_record(row, fields):
    rec = {}
    for f in fields:
        v = row.get(f)
        if f in INT_FIELDS:
            rec[f] = int(v) if v not in (None, "") else None
        else:
            s = norm(v)
            rec[f] = s if s != "" else None
    return rec


def read_sheet(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    header = list(rows[0])
    return [dict(zip(header, r)) for r in rows[1:]]


def write_csv(path, records, fields):
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for rec in records:
            w.writerow({k: (rec.get(k) if rec.get(k) is not None else "") for k in fields})


def write_json(path, records):
    path.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    REAL.mkdir(parents=True, exist_ok=True)

    case_rows = read_sheet(DESKTOP / "cases.xlsx")
    case_recs = [to_record(r, CASE_FIELDS) for r in case_rows]
    assert len(case_recs) == 15, f"expected 15 cases, got {len(case_recs)}"
    assert len({r["case_id"] for r in case_recs}) == 15, "duplicate case_id"
    for r in case_recs:
        assert r["source_url"] and r["collected_at"], f"{r['case_id']} missing source_url/collected_at"
        assert r["data_status"] in ("public", "authorized", "demo")
    write_csv(REAL / "cases.csv", case_recs, CASE_FIELDS)
    write_json(REAL / "cases.json", case_recs)

    channel_rows = read_sheet(DESKTOP / "郭宇_账号台账.xlsx")
    channel_recs = [to_record(r, CHANNEL_FIELDS) for r in channel_rows]
    assert len(channel_recs) == 15, f"expected 15 channels, got {len(channel_recs)}"
    assert len({r["channel_id"] for r in channel_recs}) == 15, "duplicate channel_id"
    for r in channel_recs:
        assert r["data_status"] in ("public", "authorized", "demo")
    write_csv(REAL / "channels.csv", channel_recs, CHANNEL_FIELDS)
    write_json(REAL / "channels.json", channel_recs)

    print(f"OK cases={len(case_recs)} channels={len(channel_recs)}")
    print("collected_at sample:", case_recs[0]["collected_at"])


if __name__ == "__main__":
    main()
