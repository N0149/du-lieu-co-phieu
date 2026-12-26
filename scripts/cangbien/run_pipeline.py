import os
import sys
import json
from pathlib import Path
from datetime import datetime

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

# Add current dir to path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from db import init_db, get_connection, dedupe_port_calls
from dlcb_collector import sync_national_data, sync_stock_data
from cvhh_haiphong_scraper import scrape_haiphong_day, save_records as save_hp_records
from pilot_south_scraper import scrape_pilot_south, save_records as save_south_records
from crawl_freight_rates import run_freight_crawler

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "maritime"

def export_summary_json():
    """Export unified database state into fast JSON files for Next.js UI"""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = get_connection()
    
    # Deduplicate before export
    dedupe_port_calls(conn)
    
    # 1. Port authorities summary
    cursor = conn.execute("""
        SELECT id, name, short_code, region, lat, lon, calls_30d, dwt_30d, calls_all, dwt_all, latest_date
        FROM port_authorities
        ORDER BY dwt_30d DESC
    """)
    ports = [dict(row) for row in cursor.fetchall()]
    
    # 2. Stocks summary
    cursor = conn.execute("""
        SELECT s.ticker, s.name, s.region, s.category, s.pure_play, s.scope_note,
               COALESCE(SUM(m.calls_in + m.calls_out), 0) as total_calls,
               COALESCE(SUM(m.dwt_in + m.dwt_out), 0) as total_dwt
        FROM stocks s
        LEFT JOIN stock_metrics_monthly m ON s.ticker = m.ticker
        GROUP BY s.ticker
        ORDER BY total_calls DESC
    """)
    stocks = [dict(row) for row in cursor.fetchall()]
    
    # 3. Recent live port calls (guarantee up to 100 recent calls per stock ticker)
    cursor = conn.execute("""
        WITH ranked AS (
            SELECT id, vessel_name, authority_id, berth_name, stock_ticker, call_direction,
                   call_date, scheduled_time, draft, loa, dwt, gt, origin_port, dest_port, source,
                   ROW_NUMBER() OVER (
                       PARTITION BY stock_ticker 
                       ORDER BY COALESCE(scheduled_time, call_date) DESC, id DESC
                   ) as rn
            FROM port_calls
        )
        SELECT id, vessel_name, authority_id, berth_name, stock_ticker, call_direction,
               call_date, scheduled_time, draft, loa, dwt, gt, origin_port, dest_port, source
        FROM ranked
        WHERE (stock_ticker IS NOT NULL AND rn <= 100)
           OR (stock_ticker IS NULL AND rn <= 300)
        ORDER BY COALESCE(scheduled_time, call_date) DESC, id DESC
    """)
    recent_calls = [dict(row) for row in cursor.fetchall()]
    
    # 4. Total KPIs
    total_calls_30d = sum(p.get("calls_30d", 0) for p in ports)
    total_dwt_30d = sum(p.get("dwt_30d", 0) for p in ports)
    
    summary = {
        "status": "success",
        "generated_at": datetime.now().isoformat(),
        "kpis": {
            "total_port_authorities": len(ports),
            "total_calls_30d": total_calls_30d,
            "total_dwt_30d": total_dwt_30d,
            "tracked_stocks_count": len(stocks),
            "live_port_calls_count": len(recent_calls)
        },
        "port_authorities": ports,
        "stocks": stocks,
        "recent_port_calls": recent_calls
    }
    
    summary_path = DATA_DIR / "dashboard_summary.json"
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
        
    conn.close()
    print(f"[Pipeline] Exported dashboard summary JSON to: {summary_path} with {len(recent_calls)} distinct vessel calls.")

def enrich_monthly_dwt_from_port_calls():
    """
    Cong gop DWT thuc te theo thang tu bang port_calls (chi tinh chuyen <= hom nay)
    de bo sung vao stock_metrics_monthly & stocks_intel.json cho toan bo 13 ma cang bien
    (khac phuc tinh trang 11/13 ma co dwt=0, PHP thieu T12, MIPEC thieu T12, HAH rong cau ben).
    """
    today_iso = datetime.now().strftime("%Y-%m-%d")
    current_ym = today_iso[:7]
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT UPPER(TRIM(stock_ticker)) AS ticker,
                   substr(call_date, 1, 7) AS ym,
                   SUM(CASE WHEN call_direction = 'in' THEN 1 ELSE 0 END) AS c_in,
                   SUM(CASE WHEN call_direction = 'out' THEN 1 ELSE 0 END) AS c_out,
                   COUNT(*) AS c_all,
                   ROUND(SUM(CASE WHEN call_direction = 'in' THEN COALESCE(dwt, 0) ELSE 0 END)) AS dwt_in,
                   ROUND(SUM(CASE WHEN call_direction = 'out' THEN COALESCE(dwt, 0) ELSE 0 END)) AS dwt_out,
                   ROUND(SUM(COALESCE(dwt, 0))) AS dwt_all
            FROM port_calls
            WHERE stock_ticker IS NOT NULL AND TRIM(stock_ticker) != ''
              AND call_date IS NOT NULL AND call_date <= ?
            GROUP BY UPPER(TRIM(stock_ticker)), substr(call_date, 1, 7)
            """,
            (today_iso,),
        ).fetchall()

        dwt_by_key = {}
        for r in rows:
            t = r["ticker"]
            ym = r["ym"]
            if not t or not ym or len(ym) != 7:
                continue
            dwt_in = int(r["dwt_in"] or 0)
            dwt_out = int(r["dwt_out"] or 0)
            dwt_all = int(r["dwt_all"] or 0)
            if dwt_in + dwt_out == 0 and dwt_all > 0:
                dwt_in = dwt_all // 2
                dwt_out = dwt_all - dwt_in
            dwt_by_key[(t, ym)] = {
                "c_in": int(r["c_in"] or 0),
                "c_out": int(r["c_out"] or 0),
                "c_all": int(r["c_all"] or 0),
                "dwt_in": dwt_in,
                "dwt_out": dwt_out,
                "dwt_all": dwt_all,
            }

        # Top cau ben thuc te theo ma (dung de bo sung cho HAH neu dang trong)
        berth_rows = conn.execute(
            """
            SELECT UPPER(TRIM(stock_ticker)) AS ticker, TRIM(berth_name) AS berth_name, COUNT(*) AS cnt
            FROM port_calls
            WHERE stock_ticker IS NOT NULL AND TRIM(stock_ticker) != ''
              AND berth_name IS NOT NULL AND TRIM(berth_name) != ''
            GROUP BY UPPER(TRIM(stock_ticker)), TRIM(berth_name)
            ORDER BY cnt DESC
            """
        ).fetchall()
        berths_by_ticker = {}
        for br in berth_rows:
            berths_by_ticker.setdefault(br["ticker"], [])
            if br["berth_name"] not in berths_by_ticker[br["ticker"]]:
                berths_by_ticker[br["ticker"]].append(br["berth_name"])

        # 1. Cap nhat stock_metrics_monthly trong SQLite
        updated_db = 0
        with conn:
            for (t, ym), info in dwt_by_key.items():
                if info["dwt_all"] <= 0:
                    continue
                existing = conn.execute(
                    "SELECT id, calls_in, calls_out, dwt_in, dwt_out FROM stock_metrics_monthly WHERE UPPER(ticker) = ? AND period_ym = ?",
                    (t, ym),
                ).fetchone()
                if existing:
                    ex_dwt = int(existing["dwt_in"] or 0) + int(existing["dwt_out"] or 0)
                    if ex_dwt <= 0 or info["dwt_all"] > ex_dwt:
                        conn.execute(
                            "UPDATE stock_metrics_monthly SET dwt_in = ?, dwt_out = ? WHERE id = ?",
                            (info["dwt_in"], info["dwt_out"], existing["id"]),
                        )
                        updated_db += 1
                else:
                    # Chi chen thang moi neu ma nam trong bang stocks (VD: MIPEC 2026-12)
                    in_stocks = conn.execute("SELECT 1 FROM stocks WHERE UPPER(ticker) = ?", (t,)).fetchone()
                    if in_stocks:
                        conn.execute(
                            """
                            INSERT INTO stock_metrics_monthly
                              (ticker, period_ym, calls_in, calls_out, dwt_in, dwt_out, is_partial, is_estimated)
                            VALUES (?, ?, ?, ?, ?, ?, ?, 0)
                            """,
                            (t, ym, info["c_in"], info["c_out"], info["dwt_in"], info["dwt_out"], 1 if ym == current_ym else 0),
                        )
                        updated_db += 1

        # 2. Cap nhat data/maritime/stocks_intel.json
        intel_path = DATA_DIR / "stocks_intel.json"
        updated_json = 0
        if intel_path.exists():
            with open(intel_path, "r", encoding="utf-8") as f:
                intel = json.load(f)

            for ticker_key, detail in intel.items():
                t = ticker_key.upper()
                # Bo sung cau ben neu dang rong (VD: HAH -> Cang Hai An)
                if (not detail.get("berths")) and berths_by_ticker.get(t):
                    detail["berths"] = berths_by_ticker[t][:5]

                free_obj = detail.setdefault("free", {})
                monthly = free_obj.setdefault("monthly", [])
                by_ym = {m.get("ym"): m for m in monthly if m.get("ym")}

                for (tk, ym), info in dwt_by_key.items():
                    if tk != t or info["dwt_all"] <= 0:
                        continue
                    if ym in by_ym:
                        rec = by_ym[ym]
                        ex_dwt = int(rec.get("dwt_in") or 0) + int(rec.get("dwt_out") or 0)
                        if ex_dwt <= 0 or info["dwt_all"] > ex_dwt:
                            rec["dwt_in"] = info["dwt_in"]
                            rec["dwt_out"] = info["dwt_out"]
                            updated_json += 1
                    else:
                        new_rec = {
                            "ym": ym,
                            "in": info["c_in"],
                            "out": info["c_out"],
                            "dwt_in": info["dwt_in"],
                            "dwt_out": info["dwt_out"],
                        }
                        if ym == current_ym:
                            new_rec["partial"] = True
                        monthly.append(new_rec)
                        by_ym[ym] = new_rec
                        updated_json += 1

                monthly.sort(key=lambda x: x.get("ym", ""))

            with open(intel_path, "w", encoding="utf-8") as f:
                json.dump(intel, f, ensure_ascii=False, indent=2)

        print(f"[DWT Enrich] Da dong bo DWT thuc te tu port_calls: {updated_db} dong DB, {updated_json} thang JSON.")
    finally:
        conn.close()


def run_all():
    print("=" * 60)
    print("STARTING MARITIME DATA PIPELINE")
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 60)
    
    # Step 1: Init Database
    print("\n>>> Step 1: Initializing SQLite Database...")
    init_db()
    conn = get_connection()
    dedupe_port_calls(conn)
    conn.close()
    
    # Step 2: DLCB Sync
    print("\n>>> Step 2: Collecting Master Data & Benchmarks...")
    sync_national_data()
    sync_stock_data()
    
    # Step 3: Scrape Hai Phong Live Schedules (from 3 days ago up to tomorrow)
    print("\n>>> Step 3: Scraping Hai Phong Port Authority (Offsets -3, -2, -1, 0, 1)...")
    for offset in [-3, -2, -1, 0, 1]:
        try:
            recs = scrape_haiphong_day(offset)
            save_hp_records(recs)
        except Exception as e:
            print(f"[CVHH Hai Phong] Error scraping offset {offset}: {e}")
        
    # Step 4: Scrape Southern Pilot Live Schedules
    print("\n>>> Step 4: Scraping Southern Maritime Pilot Portals...")
    try:
        south_recs = scrape_pilot_south()
        save_south_records(south_recs)
    except Exception as e:
        print(f"[Pilot South] Error scraping pilot south: {e}")
        
    # Step 5: Scrape Freight Rates & Global Indices
    print("\n>>> Step 5: Crawling Global Freight Rates (BDI, WCI, BDTI, BCTI)...")
    try:
        run_freight_crawler()
    except Exception as e:
        print(f"[Freight] Error crawling freight rates: {e}")
        
    # Step 5b: Populate benchmark / ticker calls for ports
    print("\n>>> Step 5b: Ensuring Active Vessel Calls for Tracked Port Stocks...")
    try:
        from populate_recent_calls import populate
        populate()
    except Exception as e:
        print(f"[Populate Calls] Error: {e}")

    # Step 5c: Enrich monthly DWT & berths from real port_calls
    print("\n>>> Step 5c: Enriching Monthly DWT & Berths from Real Port Calls...")
    try:
        enrich_monthly_dwt_from_port_calls()
    except Exception as e:
        print(f"[DWT Enrich] Error: {e}")

    # Step 6: Export JSON for Next.js
    print("\n>>> Step 6: Exporting Unified JSON Snapshot...")
    export_summary_json()
    
    print("\n" + "=" * 60)
    print("MARITIME DATA PIPELINE COMPLETED SUCCESSFULLY!")
    print("=" * 60)

if __name__ == "__main__":
    run_all()
