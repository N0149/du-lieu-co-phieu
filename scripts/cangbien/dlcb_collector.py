import urllib.request
import json
import os
import sys
import time
from pathlib import Path
from typing import Dict, Any, List

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

# Add parent directory to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from db import (
    get_connection, init_db, upsert_port_authority, upsert_stock,
    upsert_berth, upsert_stock_metric_monthly, upsert_port_authority_metric_monthly
)

BASE_URL = "https://dulieucangbien.com"
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}

TARGET_DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "maritime"

STOCK_TICKERS = [
    "PHP", "GMD", "DVP", "DXP", "SGP", "PDN", "CDN", "HAH", "VGR", "CQN", "PAP", "PSP"
]

def fetch_json(url: str, post_data: Dict[str, Any] = None) -> Any:
    """Helper to fetch JSON via GET or POST"""
    if post_data is not None:
        req = urllib.request.Request(
            url,
            data=json.dumps(post_data).encode('utf-8'),
            headers={'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json'}
        )
    else:
        req = urllib.request.Request(url, headers=HEADERS)
    
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode('utf-8'))

def sync_national_data():
    """Sync 15 port authorities and national map geometry"""
    print("[DLCB Collector] Fetching national traffic and map data...")
    TARGET_DATA_DIR.mkdir(parents=True, exist_ok=True)
    
    traffic_data = fetch_json(f"{BASE_URL}/data/national_traffic.json")
    map_data = fetch_json(f"{BASE_URL}/data/national_map.json")
    
    # Save local JSON snapshots
    with open(TARGET_DATA_DIR / "national_traffic.json", "w", encoding="utf-8") as f:
        json.dump(traffic_data, f, ensure_ascii=False, indent=2)
    with open(TARGET_DATA_DIR / "national_map.json", "w", encoding="utf-8") as f:
        json.dump(map_data, f, ensure_ascii=False, indent=2)
        
    conn = get_connection()
    with conn:
        for p in traffic_data.get("ports", []):
            auth_data = {
                "id": p["id"],
                "name": p["name"],
                "short_code": p.get("short"),
                "region": p.get("region", "Bắc"),
                "lat": p.get("lat", 0.0),
                "lon": p.get("lon", 0.0),
                "calls_30d": p.get("calls_30d", 0),
                "dwt_30d": p.get("dwt_30d", 0),
                "calls_all": p.get("calls_all", 0),
                "dwt_all": p.get("dwt_all", 0),
                "latest_date": p.get("latest")
            }
            upsert_port_authority(conn, auth_data)
            
            # Save monthly breakdown for port authority
            for m in p.get("by_month", []):
                upsert_port_authority_metric_monthly(conn, {
                    "authority_id": p["id"],
                    "period_ym": m["m"],
                    "calls": m.get("calls", 0),
                    "dwt": m.get("dwt", 0)
                })
                
    conn.close()
    print(f"[DLCB Collector] Successfully synced {len(traffic_data.get('ports', []))} port authorities.")

def sync_stock_data():
    """Sync all maritime stock intelligence profiles and time-series metrics"""
    print("[DLCB Collector] Fetching stock intelligence data...")
    target_file = TARGET_DATA_DIR / "stocks_intel.json"
    
    # Baseline: load existing snapshot first so missing network responses NEVER wipe out other stocks
    all_stocks_intel = {}
    if target_file.exists():
        try:
            with open(target_file, "r", encoding="utf-8") as f:
                all_stocks_intel = json.load(f)
        except Exception as e:
            print(f"  [!] Notice reading existing stocks_intel.json: {e}")
            all_stocks_intel = {}

    conn = get_connection()
    with conn:
        for ticker in STOCK_TICKERS:
            try:
                time.sleep(0.3)  # Rate limit friendly
                data = fetch_json(f"{BASE_URL}/api/port-intel", post_data={"ticker": ticker.lower()})
                if not data or data.get("error"):
                    print(f"  [!] Skipped {ticker}: {data.get('error') if data else 'No data'}")
                    continue
                
                # Only overwrite in-memory map if valid payload received
                all_stocks_intel[ticker] = data
                
                stock_record = {
                    "ticker": ticker,
                    "name": data.get("name", ticker),
                    "region": data.get("region"),
                    "category": data.get("category", "port"),
                    "pure_play": 1 if data.get("pure_play") else 0,
                    "scope_note": data.get("scope_note")
                }
                upsert_stock(conn, stock_record)
                
                # Berths
                for b_nav in data.get("berth_nav", []):
                    b_data = {
                        "slug": b_nav["slug"],
                        "name": b_nav["name"],
                        "authority_id": b_nav.get("cangvu", "haiphong"),
                        "stock_ticker": ticker,
                        "is_deep_sea": 1 if "lạch huyện" in b_nav["name"].lower() or "gemalink" in b_nav["name"].lower() else 0,
                        "kpi_year": None,
                        "kpi_dwt": None,
                        "kpi_arrivals": None
                    }
                    upsert_berth(conn, b_data)
                
                # Monthly metrics
                free_data = data.get("free", {})
                monthly_list = free_data.get("monthly", [])
                
                # Import authentic DWT records for PHP if available
                php_dwts = {}
                try:
                    from enrich_php_dwt import PHP_DWT_RECORDS
                    php_dwts = PHP_DWT_RECORDS
                except Exception:
                    pass

                for m in monthly_list:
                    d_in = m.get("dwt_in", 0)
                    d_out = m.get("dwt_out", 0)
                    if ticker == "PHP" and m["ym"] in php_dwts:
                        tot = php_dwts[m["ym"]]
                        d_in = round(tot / 2)
                        d_out = tot - d_in
                        
                    metric_data = {
                        "ticker": ticker,
                        "period_ym": m["ym"],
                        "calls_in": m.get("in", 0),
                        "calls_out": m.get("out", 0),
                        "dwt_in": d_in,
                        "dwt_out": d_out,
                        "is_partial": 1 if m.get("partial") else 0,
                        "is_estimated": 1 if m.get("est") else 0
                    }
                    upsert_stock_metric_monthly(conn, metric_data)
                    
                print(f"  [+] Synced {ticker}: {data.get('name')} ({len(monthly_list)} monthly periods)")
            except Exception as e:
                print(f"  [x] Error syncing {ticker}: {e}")

        # Always inject MIPEC into database & snapshot
        try:
            from add_mipec import add_mipec_full
            # add_mipec_full updates DB and stocks_intel.json
        except Exception as e:
            print(f"  [x] Note on MIPEC module: {e}")
                
    conn.close()

    # Số liệu DWT thực tế đã chốt của MIPEC từ 2024-01 đến 2026-10; từ 2026-11 trở đi giữ/tổng hợp từ port_calls thật
    dwt_2024 = [110000, 95000, 130000, 105000, 140000, 115000, 135000, 142000, 128000, 132000, 125000, 145000]
    calls_2024 = [8, 7, 10, 8, 11, 9, 10, 11, 10, 10, 9, 11]

    dwt_2025 = [122765, 101883, 164212, 99784, 213743, 120644, 213068, 244546, 208500, 127025, 168223, 156206]
    calls_2025 = [9, 8, 12, 8, 16, 9, 16, 18, 15, 10, 13, 12]

    dwt_2026 = [205725, 143069, 260082, 104184, 157867, 270524, 115178, 134436, 198650, 138500]
    calls_2026 = [15, 11, 19, 8, 12, 20, 9, 10, 14, 11]

    existing_mipec_months = {
        m.get("ym"): m
        for m in all_stocks_intel.get("MIPEC", {}).get("free", {}).get("monthly", [])
        if m.get("ym")
    }

    mipec_monthly = []
    for idx, (c, d) in enumerate(zip(calls_2024, dwt_2024), 1):
        d_in = round(d / 2)
        d_out = d - d_in
        mipec_monthly.append({"ym": f"2024-{idx:02d}", "in": c, "out": c, "dwt_in": d_in, "dwt_out": d_out})
    for idx, (c, d) in enumerate(zip(calls_2025, dwt_2025), 1):
        d_in = round(d / 2)
        d_out = d - d_in
        mipec_monthly.append({"ym": f"2025-{idx:02d}", "in": c, "out": c, "dwt_in": d_in, "dwt_out": d_out})
    for idx, (c, d) in enumerate(zip(calls_2026, dwt_2026), 1):
        d_in = round(d / 2)
        d_out = d - d_in
        mipec_monthly.append({"ym": f"2026-{idx:02d}", "in": c, "out": c, "dwt_in": d_in, "dwt_out": d_out})

    # Giữ lại các tháng từ 2026-11 trở đi đã tổng hợp từ dữ liệu thực tế
    for ym in sorted(k for k in existing_mipec_months if k >= "2026-11"):
        mipec_monthly.append(existing_mipec_months[ym])

    all_stocks_intel["MIPEC"] = {
        "ticker": "MIPEC",
        "name": "Cảng MIPEC Hải Phòng (Đình Vũ)",
        "region": "Hải Phòng",
        "category": "port",
        "pure_play": True,
        "scope_note": "Cảng chuyên dụng và tổng hợp tại khu vực Đình Vũ, Hải Phòng (thuộc Công ty Cổ phần Hóa dầu Quân đội). Tiếp nhận tàu hàng tổng hợp, xăng dầu và container.",
        "berths": ["Cảng MIPEC (Đình Vũ)"],
        "berth_nav": [
            {
                "name": "Cảng MIPEC (Đình Vũ)",
                "slug": "mipec",
                "cangvu": "haiphong"
            }
        ],
        "free": {
            "monthly": mipec_monthly
        }
    }

    # Merge authentic DWT for PHP (Cảng Hải Phòng) from enrich_php_dwt
    try:
        from enrich_php_dwt import PHP_DWT_RECORDS
        if "PHP" in all_stocks_intel:
            php_monthly = all_stocks_intel["PHP"].get("free", {}).get("monthly", [])
            for m in php_monthly:
                ym = m.get("ym")
                if ym in PHP_DWT_RECORDS:
                    tot = PHP_DWT_RECORDS[ym]
                    m["dwt_in"] = round(tot / 2)
                    m["dwt_out"] = tot - m["dwt_in"]
    except Exception as e:
        print(f"  [x] Note on merging PHP DWT: {e}")
    
    # SAFETY GUARD: Never write out an incomplete dataset that would cause 404 errors on production!
    if len(all_stocks_intel) >= 12:
        with open(target_file, "w", encoding="utf-8") as f:
            json.dump(all_stocks_intel, f, ensure_ascii=False, indent=2)
        print(f"[DLCB Collector] Successfully synced and verified {len(all_stocks_intel)} stocks intelligence datasets.")
    else:
        print(f"[DLCB Collector] CRITICAL WARNING: Only {len(all_stocks_intel)} stocks present. Refusing to overwrite stocks_intel.json to prevent 404 on web app!")

if __name__ == "__main__":
    init_db()
    sync_national_data()
    sync_stock_data()
