"""将张红 cases.xlsx、郭宇账号台账.xlsx 转为契约格式的 CSV + JSON。
仅做格式转换与字段校验，不改动数值；缺失值保持空（JSON 用 null）。

用法（不写死任何个人桌面路径）：
  python convert_real_data.py                      # 用仓库内 data/ 下的默认源文件
  python convert_real_data.py --cases <xlsx路径> --channels <xlsx路径> [--out <目录>]

源文件默认放在脚本上一级目录的 data/ 下（cases.xlsx、channels.xlsx）。
可用命令行参数覆盖为任意位置，便于换机器、换人或接入试点导出。
"""
import argparse
from pathlib import Path
import csv
import json
from datetime import datetime, date

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
REAL = ROOT / "contracts" / "real_data"
DATA_DIR = ROOT / "data"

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
    parser = argparse.ArgumentParser(description="将案例/账号 xlsx 转为契约 CSV + JSON")
    parser.add_argument("--cases", type=Path, default=DATA_DIR / "cases.xlsx",
                        help="案例 xlsx 路径（默认 ./data/cases.xlsx）")
    parser.add_argument("--channels", type=Path, default=DATA_DIR / "channels.xlsx",
                        help="账号台账 xlsx 路径（默认 ./data/channels.xlsx）")
    parser.add_argument("--out", type=Path, default=REAL,
                        help="输出目录（默认 contracts/real_data）")
    args = parser.parse_args()

    out = args.out
    out.mkdir(parents=True, exist_ok=True)

    for label, path in [("案例源文件", args.cases), ("账号源文件", args.channels)]:
        if not path.exists():
            raise SystemExit(f"{label}不存在：{path}。请用 --cases/--channels 指定，或放入仓库 data/ 目录。")

    case_rows = read_sheet(args.cases)
    case_recs = [to_record(r, CASE_FIELDS) for r in case_rows]
    assert len(case_recs) == 15, f"expected 15 cases, got {len(case_recs)}"
    assert len({r["case_id"] for r in case_recs}) == 15, "duplicate case_id"
    for r in case_recs:
        assert r["source_url"] and r["collected_at"], f"{r['case_id']} missing source_url/collected_at"
        assert r["data_status"] in ("public", "authorized", "demo")
    write_csv(out / "cases.csv", case_recs, CASE_FIELDS)
    write_json(out / "cases.json", case_recs)

    channel_rows = read_sheet(args.channels)
    channel_recs = [to_record(r, CHANNEL_FIELDS) for r in channel_rows]
    assert len(channel_recs) == 15, f"expected 15 channels, got {len(channel_recs)}"
    assert len({r["channel_id"] for r in channel_recs}) == 15, "duplicate channel_id"
    for r in channel_recs:
        assert r["data_status"] in ("public", "authorized", "demo")
    write_csv(out / "channels.csv", channel_recs, CHANNEL_FIELDS)
    write_json(out / "channels.json", channel_recs)

    print(f"OK cases={len(case_recs)} channels={len(channel_recs)}")
    print("collected_at sample:", case_recs[0]["collected_at"])
    print("output dir:", out)


if __name__ == "__main__":
    main()
