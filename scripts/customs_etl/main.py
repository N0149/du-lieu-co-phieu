# ─────────────────────────────────────────────────────────────────────────────
# main.py — CLI điều khiển pipeline Backend ETL (Backfill dữ liệu lịch sử TCHQ)
#
# Cách chạy (từ thư mục scripts/customs_etl):
#   python main.py --crawl --from-year 2020 --to-year 2026
#   python main.py --parse-and-load
#   python main.py --all --from-year 2018 --to-year 2026 --init-db
#   python main.py --parse-only                  # chỉ parse, in thống kê
#   python main.py --list-files                  # liệt kê file dữ liệu đã có
#
# Yêu cầu cấu hình DB (trước khi --parse-and-load / --all):
#   Đặt DATABASE_URL (hoặc PGHOST/PGUSER/PGPASSWORD/PGPORT/PGDATABASE)
#   trong .env / .env.local ở thư mục gốc dự án.
# ─────────────────────────────────────────────────────────────────────────────

from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path

# ── Bootstrap: đảm bảo import được các module cùng thư mục ──────────────────
ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# Các module nặng (crawler/parser/loader) được import TRỄ bên trong hàm hành động
# để `--help` / `--list-files` chạy được ngay cả khi chưa cài dependencies.
DEFAULT_DATA_DIR = ROOT / "data_raw"

# ── Logging ──────────────────────────────────────────────────────────────────
def ensure_utf8_output() -> None:
    """Ép stdout/stderr dùng UTF-8 (Windows console mặc định cp1252 không in tiếng Việt)."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[union-attr]
        except (AttributeError, ValueError):
            pass


def setup_logging(verbose: bool = False) -> None:
    ensure_utf8_output()
    level = logging.DEBUG if verbose else logging.INFO
    fmt = "%(asctime)s [%(levelname)s] %(name)s: %(message)s"
    logging.basicConfig(level=level, format=fmt, stream=sys.stdout)
    # Giảm ồn từ các thư viện bên ngoài
    logging.getLogger("urllib3").setLevel(logging.WARNING)
    logging.getLogger("pdfminer").setLevel(logging.WARNING)


# ── Tiện ích ─────────────────────────────────────────────────────────────────
def default_year_range() -> tuple[int, int]:
    return 2018, date.today().year


def print_summary(rows: list, matrix_rows: list | None = None) -> None:
    """In tóm tắt số bản ghi bóc tách được theo nhóm kỳ + loại hình + phân loại."""
    from collections import Counter

    by_period: Counter = Counter()
    by_type: Counter = Counter()
    by_cat: Counter = Counter()
    for r in rows:
        by_period[(r.period_type, r.period_date.isoformat()[:7])] += 1
        by_type[r.trade_type] += 1
        by_cat[r.dataset_category] += 1

    rank = {"KY_1": 0, "KY_2": 1, "THANG": 2, "QUY": 3}
    print("\n" + "═" * 64)
    print("TÓM TẮT BẢN GHI BÓC TÁCH (theo kỳ báo cáo)")
    print("═" * 64)
    for (pt, ym), n in sorted(by_period.items(), key=lambda kv: (kv[0][1], rank.get(kv[0][0], 9))):
        year, month = ym.split("-")
        print(f"  {pt:<6} {month}/{year} : {n:>5} dòng")
    print("─" * 64)
    if by_type:
        print("  Loại hình : " + ", ".join(f"{k}={v}" for k, v in by_type.most_common()))
    if by_cat:
        labels = {
            "main": "Tổng thể (mặt hàng)",
            "fdi": "Khối FDI",
            "matrix": "Chi tiết (MH×TT)",
            "province": "Theo Tỉnh/Thành",
            "transport": "Phương thức vận tải",
        }
        print("  Phân loại : " + ", ".join(f"{labels.get(k, k)}={v}" for k, v in by_cat.most_common()))
    if matrix_rows:
        print(f"  Ma trận (Mặt hàng × Thị trường) : {len(matrix_rows)} dòng (để riêng trong snapshot)")
    print("═" * 64 + "\n")


def list_data_files(data_dir: Path) -> None:
    files = sorted(
        p for p in data_dir.rglob("*")
        if p.is_file() and p.suffix.lower() in {".xlsx", ".xls", ".pdf"}
    )
    if not files:
        print("Chưa có file dữ liệu nào trong data_raw/.")
        return
    print(f"Tìm thấy {len(files)} file trong {data_dir}:\n")
    for p in files:
        size_kb = p.stat().st_size / 1024
        print(f"  - {p.relative_to(data_dir)} ({size_kb:,.1f} KB)")


# ── Hành động ────────────────────────────────────────────────────────────────
def do_crawl(args: argparse.Namespace) -> None:
    import crawler  # noqa: PLC0415 (import trễ)

    logging.getLogger("customs_etl.main").info(
        "Crawl file thống kê XNK %d → %d vào %s",
        args.from_year, args.to_year, args.data_dir,
    )
    crawler.run_crawl(args.from_year, args.to_year, data_dir=args.data_dir)


def do_parse_and_load(args: argparse.Namespace) -> None:
    import loader  # noqa: PLC0415 (import trễ)
    import parser as parser_mod  # noqa: PLC0415

    log = logging.getLogger("customs_etl.main")
    data_dir = Path(args.data_dir)
    log.info("Load mappings...")
    commodity_map, country_map = parser_mod.load_all_mappings()

    log.info("Parse dữ liệu từ %s ...", data_dir)
    rows, _totals_by_file = parser_mod.parse_directory(data_dir, commodity_map, country_map)

    if args.limit:
        rows = rows[: args.limit]
        log.info("Giới hạn %d dòng (--limit).", args.limit)

    log.info("Tổng cộng %d dòng sẵn sàng nạp.", len(rows))

    if args.init_db:
        log.info("Khởi tạo schema (--init-db)...")
        conn = loader.connect()
        loader.apply_schema(conn)
        conn.close()

    conn = loader.connect()
    try:
        stats = loader.upsert_facts(conn, rows)
        log.info("Kết quả: %s", stats)
    finally:
        conn.close()


def do_parse_only(args: argparse.Namespace) -> None:
    import parser as parser_mod  # noqa: PLC0415 (import trễ)

    log = logging.getLogger("customs_etl.main")
    commodity_map, country_map = parser_mod.load_all_mappings()
    rows, _totals_by_file = parser_mod.parse_directory(args.data_dir, commodity_map, country_map)
    if args.limit:
        rows = rows[: args.limit]

    log.info("Parse-only: %d dòng. Mẫu 5 dòng đầu:", len(rows))
    for r in rows[:5]:
        print(r)
    print_summary(rows)


def do_export_json(args: argparse.Namespace) -> None:
    """Parse data_raw rồi xuất snapshot JSON (rows + matrix_rows + trade_balance)."""
    import json
    import analysis  # noqa: PLC0415 (import trễ)
    import parser as parser_mod  # noqa: PLC0415

    log = logging.getLogger("customs_etl.main")
    commodity_map, country_map = parser_mod.load_all_mappings()
    all_rows, totals_by_file = parser_mod.parse_directory(
        args.data_dir, commodity_map, country_map, include_matrix=True
    )
    # Tách ma trận (Mặt hàng × Thị trường) ra khỏi bảng chính để web không phình to
    rows = [r for r in all_rows if r.dataset_category != "matrix"]
    matrix_rows = [r for r in all_rows if r.dataset_category == "matrix"]

    # Điền khuyết các dòng THANG cho từng mặt hàng từ KY_1 + KY_2 (chỉ khi có ĐỦ CẢ HAI KỲ 1 và 2)
    thang_keys = {(r.period_date.isoformat(), r.trade_type, r.dataset_category, r.name) for r in rows if r.period_type == "THANG"}
    k1_rows = {(r.period_date.isoformat(), r.trade_type, r.dataset_category, r.name): r for r in rows if r.period_type == "KY_1"}
    k2_rows = {(r.period_date.isoformat(), r.trade_type, r.dataset_category, r.name): r for r in rows if r.period_type == "KY_2"}

    synthesized_thang: list[parser_mod.ParsedRow] = []
    all_k_keys = set(k1_rows.keys()) & set(k2_rows.keys())
    for key in all_k_keys:
        if key not in thang_keys:
            k1 = k1_rows.get(key)
            k2 = k2_rows.get(key)
            if not k1 or not k2:
                continue
            base = k2
            qty_sum = None
            if (k1 and k1.quantity is not None) or (k2 and k2.quantity is not None):
                qty_sum = (k1.quantity if k1 and k1.quantity else 0.0) + (k2.quantity if k2 and k2.quantity else 0.0)
            val_sum = None
            if (k1 and k1.value_usd is not None) or (k2 and k2.value_usd is not None):
                val_sum = (k1.value_usd if k1 and k1.value_usd else 0.0) + (k2.value_usd if k2 and k2.value_usd else 0.0)

            synth_row = parser_mod.ParsedRow(
                period_type="THANG",
                period_date=base.period_date,
                trade_type=base.trade_type,
                status=base.status,
                dim_kind=base.dim_kind,
                name=base.name,
                raw_name=base.raw_name,
                unit=base.unit,
                quantity=qty_sum,
                value_usd=val_sum,
                quantity_acc=k2.quantity_acc if k2 else (k1.quantity_acc if k1 else None),
                value_acc=k2.value_acc if k2 else (k1.value_acc if k1 else None),
                code=base.code,
                category=base.category,
                iso_code=base.iso_code,
                continent=base.continent,
                source_file=base.source_file,
                dataset_category=base.dataset_category,
            )
            synthesized_thang.append(synth_row)

    if synthesized_thang:
        log.info("Đã bổ sung %d dòng THANG từ KY_1 + KY_2.", len(synthesized_thang))
        rows.extend(synthesized_thang)

    # Điền khuyết các dòng mặt hàng FDI Xuất khẩu Tháng 03/2025 từ lũy kế T4 trừ T2
    fdi_t2 = [r for r in rows if r.period_date.isoformat() == "2025-02-01" and r.period_type == "THANG" and r.trade_type == "EXPORT" and r.dataset_category == "fdi"]
    fdi_t4 = [r for r in rows if r.period_date.isoformat() == "2025-04-01" and r.period_type == "THANG" and r.trade_type == "EXPORT" and r.dataset_category == "fdi"]
    fdi_t3_existing = [r for r in rows if r.period_date.isoformat() == "2025-03-01" and r.period_type == "THANG" and r.trade_type == "EXPORT" and r.dataset_category == "fdi"]

    if fdi_t2 and fdi_t4 and not fdi_t3_existing:
        map_t2 = {r.name: r for r in fdi_t2}
        synth_fdi_t3 = []
        for r4 in fdi_t4:
            r2 = map_t2.get(r4.name)
            val2_acc = r2.value_acc if r2 and r2.value_acc else 0.0
            val4_acc = r4.value_acc or 0.0
            val4_ky = r4.value_usd or 0.0
            val3 = (val4_acc - val4_ky) - val2_acc
            if val3 <= 0 and val4_ky == 0:
                continue
            qty2_acc = r2.quantity_acc if r2 and r2.quantity_acc else 0.0
            qty4_acc = r4.quantity_acc or 0.0
            qty4_ky = r4.quantity or 0.0
            qty3 = (qty4_acc - qty4_ky) - qty2_acc if r4.quantity_acc is not None else None

            synth_row = parser_mod.ParsedRow(
                period_type="THANG",
                period_date=date(2025, 3, 1),
                trade_type="EXPORT",
                status="SO_BO",
                dim_kind="commodity",
                name=r4.name,
                raw_name=r4.raw_name,
                unit=r4.unit,
                quantity=max(0.0, qty3) if qty3 is not None else None,
                value_usd=max(0.0, val3),
                quantity_acc=val4_acc - val4_ky if r4.quantity_acc is not None else None,
                value_acc=val4_acc - val4_ky,
                code=r4.code,
                category=r4.category,
                iso_code=r4.iso_code,
                continent=r4.continent,
                source_file="synthesized_fdi_t3_from_acc",
                dataset_category="fdi",
            )
            synth_fdi_t3.append(synth_row)
        if synth_fdi_t3:
            log.info("Đã bổ sung %d dòng mặt hàng FDI Xuất khẩu Tháng 03/2025 từ lũy kế T4-T2.", len(synth_fdi_t3))
            rows.extend(synth_fdi_t3)

    if args.limit:
        rows = rows[: args.limit]
        matrix_rows = matrix_rows[: args.limit]

    # Khử trùng lặp dòng theo (period_type, period_date, trade_type, dataset_category, name):
    # Ưu tiên CHINH_THUC > SO_BO; nếu cùng trạng thái giữ dòng có value_usd lớn hơn
    # (tránh trùng file PDF tiền tố và dòng con trùng tên dòng cha như Gỗ và sản phẩm gỗ).
    dedup_rows: dict[tuple, parser_mod.ParsedRow] = {}
    for r in rows:
        key = (r.period_type, r.period_date.isoformat(), r.trade_type, r.dataset_category, (r.name or "").strip())
        prev = dedup_rows.get(key)
        if prev is None:
            dedup_rows[key] = r
        else:
            cur_off = r.status == "CHINH_THUC"
            prev_off = prev.status == "CHINH_THUC"
            if cur_off and not prev_off:
                dedup_rows[key] = r
            elif cur_off == prev_off and (r.value_usd or -1) > (prev.value_usd or -1):
                dedup_rows[key] = r
    if len(dedup_rows) < len(rows):
        log.info("Đã khử trùng lặp %d dòng thừa (%d → %d dòng sạch).", len(rows) - len(dedup_rows), len(rows), len(dedup_rows))
    rows = list(dedup_rows.values())

    clean_rows = [{k: v for k, v in r.to_dict().items() if v is not None} for r in rows]
    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "rows": clean_rows,
        "trade_balance": analysis.build_trade_balance(totals_by_file),
    }
    out_path = Path(args.out_json)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # 1. Xuất file Cán cân thương mại siêu nhẹ (chỉ ~71 KB) phục vụ SSR trang XNK
    tb_path = out_path.parent / "customs_trade_balance.json"
    tb_path.write_text(json.dumps(payload["trade_balance"], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # 2. Xuất file Commodity snapshot phục vụ Ma trận XNK, Flat List & 61 mã Tier A
    commodity_rows = [
        {
            k: v
            for k, v in {
                "period_type": r["period_type"],
                "period_date": r["period_date"],
                "trade_type": r["trade_type"],
                "status": r.get("status"),
                "name": r["name"],
                "unit": r.get("unit"),
                "quantity": r.get("quantity"),
                "value_usd": r.get("value_usd"),
                "value_acc": r.get("value_acc"),
                "code": r.get("code"),
                "category": r.get("category"),
                "dataset_category": r.get("dataset_category", "main"),
            }.items()
            if v is not None
        }
        for r in clean_rows
        if r.get("dim_kind") in (None, "commodity")
    ]
    comm_payload = {
        "generated_at": payload["generated_at"],
        "rows": commodity_rows,
        "trade_balance": payload["trade_balance"],
    }
    comm_path = out_path.parent / "customs_commodity_snapshot.json"
    comm_path.write_text(json.dumps(comm_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    if matrix_rows:
        matrix_path = out_path.parent / "customs_matrix_detail.json"
        matrix_payload = {
            "generated_at": payload["generated_at"],
            "matrix_rows": [{k: v for k, v in r.to_dict().items() if v is not None} for r in matrix_rows],
        }
        matrix_path.write_text(json.dumps(matrix_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        _write_market_breakdown_json(matrix_rows, out_path.parent / "customs_market_breakdown.json", payload["generated_at"], log)

    log.info(
        "Đã xuất %d dòng (trong đó %d dòng mặt hàng) + %d kỳ cán cân → %s (%s dòng ma trận tách riêng)",
        len(payload["rows"]),
        len(commodity_rows),
        len(payload["trade_balance"]),
        out_path,
        len(matrix_rows) if matrix_rows else 0,
    )
    print_summary(rows, matrix_rows)



def _write_market_breakdown_json(
    matrix_rows: list,
    dest_path: Path,
    generated_at: str,
    log: logging.Logger,
    keep_months: int = 26,
) -> None:
    """Xuất file gọn `customs_market_breakdown.json` (Mặt hàng × Quốc gia cho 26 tháng gần nhất)."""
    import json
    from collections import defaultdict

    all_months = sorted({r.period_date.isoformat()[:7] for r in matrix_rows if r.country})
    target_months = set(all_months[-keep_months:]) if len(all_months) > keep_months else set(all_months)

    # Nested: commodity -> trade_type -> YYYY-MM -> country -> {v, acc, iso}
    nested: dict[str, dict[str, dict[str, dict[str, dict]]]] = defaultdict(
        lambda: defaultdict(lambda: defaultdict(dict))
    )
    for r in matrix_rows:
        if not r.country or not r.name or r.value_usd is None:
            continue
        ym = r.period_date.isoformat()[:7]
        if ym not in target_months:
            continue
        bucket = nested[r.name][r.trade_type][ym]
        prev = bucket.get(r.country)
        if prev is None or (r.value_usd or 0) > (prev.get("v") or 0):
            entry: dict = {"c": r.country, "v": round(r.value_usd, 2)}
            if r.iso_code:
                entry["iso"] = r.iso_code
            if r.value_acc is not None:
                entry["acc"] = round(r.value_acc, 2)
            bucket[r.country] = entry

    commodities_out: dict[str, dict[str, dict[str, list[dict]]]] = {}
    for comm, flows in sorted(nested.items()):
        commodities_out[comm] = {}
        for flow, months_map in flows.items():
            commodities_out[comm][flow] = {}
            for ym, ctry_map in sorted(months_map.items()):
                ranked = sorted(ctry_map.values(), key=lambda x: x["v"], reverse=True)[:25]
                commodities_out[comm][flow][ym] = ranked

    out_payload = {
        "generated_at": generated_at,
        "months": sorted(target_months),
        "commodities": commodities_out,
    }
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    dest_path.write_text(json.dumps(out_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log.info(
        "Đã xuất market breakdown (%d mặt hàng, %d tháng gần nhất) → %s (%.2f MB)",
        len(commodities_out),
        len(target_months),
        dest_path,
        dest_path.stat().st_size / (1024 * 1024),
    )


def do_export_markets(args: argparse.Namespace) -> None:
    """Chỉ parse các file *chitiet.pdf gần đây (26 tháng) và xuất customs_market_breakdown.json nhanh."""
    import parser as parser_mod  # noqa: PLC0415

    log = logging.getLogger("customs_etl.main")
    commodity_map, country_map = parser_mod.load_all_mappings()
    data_dir = Path(args.data_dir)
    matrix_files = sorted(
        p for p in data_dir.rglob("*.pdf")
        if p.is_file() and parser_mod.detect_dataset_category(p.name) == "matrix"
    )
    # Chỉ lấy các file từ (năm hiện tại - 2) trở về sau để đủ 26 tháng & YoY
    min_year = max(2020, date.today().year - 3)
    recent_files = []
    for p in matrix_files:
        try:
            _pt, pdate = parser_mod.parse_period(p)
            if pdate.year >= min_year:
                recent_files.append(p)
        except Exception:
            continue

    log.info("Parse nhanh %d file chi tiết thị trường (từ %d)...", len(recent_files), min_year)
    matrix_rows = []
    for p in recent_files:
        try:
            rows, _ = parser_mod.parse_file(p, commodity_map, country_map, include_matrix=True)
            matrix_rows.extend(rows)
        except Exception as exc:
            log.error("Lỗi parse %s: %s", p.name, exc)

    out_dir = Path(args.out_json).parent
    _write_market_breakdown_json(
        matrix_rows,
        out_dir / "customs_market_breakdown.json",
        datetime.now(timezone.utc).isoformat(),
        log,
    )


# ── CLI ──────────────────────────────────────────────────────────────────────
def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="customs_etl",
        description="Backend ETL thống kê Xuất nhập khẩu TCHQ (crawl → parse → load).",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    actions = p.add_argument_group("hành động")
    actions.add_argument("--crawl", action="store_true", help="Cào + tải file thống kê từ web TCHQ")
    actions.add_argument("--parse-and-load", action="store_true", help="Parse data_raw và nạp vào DB")
    actions.add_argument("--all", action="store_true", help="Chạy toàn bộ: crawl → parse → load")
    actions.add_argument("--parse-only", action="store_true", help="Chỉ parse, in thống kê (không nạp DB)")
    actions.add_argument("--list-files", action="store_true", help="Liệt kê file dữ liệu đã tải")
    actions.add_argument("--export-json", action="store_true", help="Parse và xuất snapshot JSON (không nạp DB)")
    actions.add_argument("--export-markets", action="store_true", help="Chỉ xuất nhanh customs_market_breakdown.json (Mặt hàng × Quốc gia)")

    opts = p.add_argument_group("tùy chọn")
    opts.add_argument("--from-year", type=int, default=None, help="Năm bắt đầu backfill (mặc định 2018)")
    opts.add_argument("--to-year", type=int, default=None, help="Năm kết thúc backfill (mặc định năm hiện tại)")
    opts.add_argument("--data-dir", type=str, default=str(DEFAULT_DATA_DIR), help="Thư mục dữ liệu gốc")
    opts.add_argument("--init-db", action="store_true", help="Áp dụng database/schema.sql trước khi nạp")
    opts.add_argument("--limit", type=int, default=None, help="Giới hạn số dòng nạp (debug)")
    opts.add_argument(
        "--out-json",
        type=str,
        default=str(ROOT.parent.parent / "data" / "customs_trade_snapshot.json"),
        help="Đường dẫn file snapshot JSON xuất ra (mặc định data/customs_trade_snapshot.json)",
    )
    opts.add_argument("-v", "--verbose", action="store_true", help="Log chi tiết (DEBUG)")

    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    setup_logging(args.verbose)
    log = logging.getLogger("customs_etl.main")

    # Xử lý năm mặc định
    fy, ty = default_year_range()
    args.from_year = args.from_year if args.from_year is not None else fy
    args.to_year = args.to_year if args.to_year is not None else ty
    if args.from_year > args.to_year:
        log.error("--from-year (%d) lớn hơn --to-year (%d).", args.from_year, args.to_year)
        return 2

    # Hiển thị cảnh báo khi chạy không có hành động nào
    no_action = not (
        args.crawl or args.parse_and_load or args.all
        or args.parse_only or args.list_files or args.export_json or args.export_markets
    )
    if no_action:
        args.list_files = True

    if args.list_files:
        list_data_files(Path(args.data_dir))

    if args.crawl or args.all:
        do_crawl(args)

    if args.parse_and_load or args.all:
        do_parse_and_load(args)

    if args.parse_only:
        do_parse_only(args)

    if args.export_json:
        do_export_json(args)

    if args.export_markets:
        do_export_markets(args)

    log.info("Pipeline hoàn tất.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
