"""
RADAR TIN TỨC & CÔNG BỐ THÔNG TIN HỢP NHẤT 6 NGUỒN (UNIFIED CLOUD BOT)
Hợp nhất toàn bộ sức mạnh của 2 bot cũ vào 1 bot duy nhất:
- Bám sát 100% Watchlist động từ Supabase (tài khoản trungnhat232@gmail.com)
- Quét đủ 6 nguồn song song:
  1. CafeF Công bố thông tin 3 sàn (HOSE, HNX, UPCoM)
  2. 5 đầu báo tài chính (CafeF, VnEconomy, Vietstock, Vietnambiz, VietnamFinance)
  3. Giao dịch nội bộ lãnh đạo (Stockbiz)
  4. Vietstock Data Gateway (GetDocument, GetNews, EventsTypeData)
  5. FPTS EzIR API
  6. Website Quan hệ Cổ đông (IR) riêng của từng doanh nghiệp (company_websites.json)
- Nơi nào có tin trước -> Báo ngay về 1 kênh Discord duy nhất (chuẩn đọc 1 dòng trên smartwatch).
- Bộ lọc trùng ngữ nghĩa xuyên nguồn 5 lớp (data/unified_news_cache.json) -> nguồn khác đăng lại KHÔNG BAO GIỜ báo lần 2.
"""

import os
import sys
import json
import re
import time
import hashlib
import datetime
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPTS_DIR not in sys.path:
    sys.path.append(SCRIPTS_DIR)

from cbtt_monitor_cloud import (
    VietstockDisclosureScanner,
    scan_fpts_ezir,
    scan_company_website,
    COMPANY_WEBSITES_FILE,
    VN_TZ,
    get_now_vn,
    log,
)


def load_company_websites() -> dict:
    if os.path.exists(COMPANY_WEBSITES_FILE):
        try:
            with open(COMPANY_WEBSITES_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict):
                    return data
        except Exception:
            pass
    return {}

BASE_DIR = os.path.abspath(os.path.join(SCRIPTS_DIR, ".."))
DATA_DIR = os.path.join(BASE_DIR, "data")
UNIFIED_CACHE_FILE = os.environ.get("UNIFIED_CACHE_FILE", "").strip() or os.path.join(
    DATA_DIR, "unified_news_cache.json"
)
TICKERS_FALLBACK_FILE = os.path.join(DATA_DIR, "tickers_all_278.json")
SITE_API_BASE = os.environ.get("SITE_API_BASE", "https://www.dulieudautu.com").rstrip("/")

STOPWORDS = {
    "thong", "bao", "ve", "viec", "cong", "bo", "tin", "cbtt", "bat", "thuong",
    "ty", "co", "phan", "ctcp", "tong", "tap", "doan", "nam", "ngay", "thang",
    "quy", "so", "cua", "va", "cho", "tai", "duoc", "la", "theo", "tu", "den",
    "voi", "cac", "nhung", "trong", "ngoai", "tren", "duoi", "sau", "truoc",
    "nay", "do", "day", "khi", "noi", "dung", "tai", "lieu", "van", "ban",
    "viet", "nam", "tnhh", "mtv", "jsc", "corp", "other", "extraordinary",
    "disclosure", "notice", "announcement", "of", "the", "and", "to", "for",
}

EVENT_WINDOW_SECONDS = 4 * 24 * 3600  # Cửa sổ 4 ngày cho lọc trùng xuyên nguồn
CACHE_RETENTION_SECONDS = 14 * 24 * 3600  # Giữ lịch sử 14 ngày


def strip_accents(text: str) -> str:
    if not text:
        return ""
    res = "".join(
        c for c in unicodedata.normalize("NFD", str(text)) if unicodedata.category(c) != "Mn"
    )
    return res.replace("đ", "d").replace("Đ", "D")


def normalize_title(ticker: str, title: str) -> str:
    s = strip_accents(title).lower()
    t_low = ticker.lower().strip()
    if t_low:
        s = re.sub(rf"^[\[\(\s]*{re.escape(t_low)}[\]\)\s:\-–—]+", "", s)
    s = re.sub(r"^(cbtt|cong bo thong tin|thong bao)\s*[:\-–—]?\s*", "", s)
    s = re.sub(r"[^a-z0-9/\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def extract_tokens(norm_title: str) -> list[str]:
    words = re.findall(r"[a-z0-9]{2,}", norm_title)
    return sorted({w for w in words if w not in STOPWORDS and not (w.isdigit() and len(w) == 4)})


def extract_doc_codes(norm_title: str) -> list[str]:
    # Bắt mã nghị quyết / công văn như 201/nq-hdqt, 16b/2026, 102/2026/nq
    codes = re.findall(r"\b\d+[a-z]?/[a-z0-9\-]{2,20}\b", norm_title)
    return sorted(set(codes))


def extract_narrow_signature(norm_title: str) -> str:
    # Nhận diện các nhóm sự kiện hẹp rất hay được nhiều nguồn (CafeF, Vietstock, FPTS) viết lệch câu chữ
    if ("dkcc" in norm_title or "dang ky cuoi cung" in norm_title) and (
        "co tuc" in norm_title or "tien mat" in norm_title or "co phieu" in norm_title
    ):
        return "DIVIDEND_RECORD_DATE"
    if "tam ung co tuc" in norm_title or "chi tra co tuc" in norm_title:
        return "DIVIDEND_PAYMENT"
    if "dang ky doanh nghiep" in norm_title or "dkdn" in norm_title or "dang ky kinh doanh" in norm_title:
        return "BIZ_REG_CHANGE"
    if "giai trinh" in norm_title and ("chenh lech" in norm_title or "loi nhuan" in norm_title or "kqkd" in norm_title):
        return "PROFIT_EXPLANATION"
    if "giao dich" in norm_title and ("co phieu quy" in norm_title or "ban co phieu" in norm_title or "mua co phieu" in norm_title):
        # Không gom chung quá rộng để tránh nuốt 2 lãnh đạo khác nhau, chỉ bắt cổ phiếu quỹ
        if "co phieu quy" in norm_title:
            return "TREASURY_SHARES"
    return ""


def is_semantic_duplicate(cand: dict, existing_entries: list[dict], now_ts: int) -> bool:
    cand_id = cand.get("id", "")
    cand_url = (cand.get("url") or "").strip().lower()
    cand_ticker = (cand.get("primary_ticker") or cand.get("ticker") or "").upper().strip()
    cand_norm = cand.get("norm_title", "")
    cand_tokens = set(cand.get("tokens") or [])
    cand_codes = set(cand.get("doc_codes") or [])
    cand_sig = cand.get("narrow_sig", "")

    for prev in existing_entries:
        # Lớp 1: Trùng ID hoặc URL gốc
        if cand_id and prev.get("id") == cand_id:
            return True
        prev_url = (prev.get("url") or "").strip().lower()
        if cand_url and prev_url and cand_url == prev_url and "dulieudautu.com/stock/" not in cand_url:
            return True

        # Các lớp ngữ nghĩa chỉ so trên cùng 1 mã cổ phiếu trong cửa sổ 4 ngày
        if prev.get("ticker") != cand_ticker:
            continue
        prev_ts = int(prev.get("ts") or 0)
        if prev_ts and abs(now_ts - prev_ts) > EVENT_WINDOW_SECONDS:
            continue

        prev_norm = prev.get("norm_title", "")
        # Lớp 2: Trùng tiêu đề chuẩn hóa hoặc 1 chuỗi nằm gọn trong chuỗi kia
        if cand_norm and prev_norm:
            if cand_norm == prev_norm:
                return True
            if len(cand_norm) >= 18 and len(prev_norm) >= 18:
                if cand_norm in prev_norm or prev_norm in cand_norm:
                    return True

        # Lớp 3: Cùng mã số nghị quyết / quyết định (vd: 201/nq-hdqt)
        prev_codes = set(prev.get("doc_codes") or [])
        if cand_codes and prev_codes and (cand_codes & prev_codes):
            return True

        # Lớp 4: Độ tương đồng từ khóa (Overlap / Jaccard)
        prev_tokens = set(prev.get("tokens") or [])
        if cand_tokens and prev_tokens:
            shared = cand_tokens & prev_tokens
            if len(shared) >= 3:
                min_len = min(len(cand_tokens), len(prev_tokens))
                union_len = len(cand_tokens | prev_tokens)
                overlap = len(shared) / min_len if min_len else 0.0
                jaccard = len(shared) / union_len if union_len else 0.0
                if jaccard >= 0.45 or overlap >= 0.65:
                    return True

        # Lớp 5: Cùng chữ ký sự kiện hẹp trong 3 ngày (ĐKCC cổ tức, đổi ĐKDN, giải trình LN...)
        if cand_sig and prev.get("narrow_sig") == cand_sig:
            if not prev_ts or abs(now_ts - prev_ts) <= 3 * 24 * 3600:
                return True

    return False


def load_unified_cache() -> tuple[bool, list[dict]]:
    if not os.path.exists(UNIFIED_CACHE_FILE):
        return False, []
    try:
        with open(UNIFIED_CACHE_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        entries = data.get("entries", []) if isinstance(data, dict) else []
        now_ts = int(time.time())
        kept = [e for e in entries if now_ts - int(e.get("ts") or 0) <= CACHE_RETENTION_SECONDS]
        return True, kept
    except Exception as e:
        log(f"⚠️ Lỗi đọc cache {UNIFIED_CACHE_FILE}: {e}")
        return False, []


def save_unified_cache(entries: list[dict]):
    now_ts = int(time.time())
    pruned = [e for e in entries if now_ts - int(e.get("ts") or 0) <= CACHE_RETENTION_SECONDS]
    # Giới hạn tối đa 6000 bản ghi gần nhất để file JSON luôn gọn nhẹ
    pruned = pruned[-6000:]
    payload = {
        "updated_at": get_now_vn().isoformat(),
        "count": len(pruned),
        "entries": pruned,
    }
    cache_dir = os.path.dirname(os.path.abspath(UNIFIED_CACHE_FILE))
    if cache_dir:
        os.makedirs(cache_dir, exist_ok=True)
    with open(UNIFIED_CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)


def fetch_vercel_feed(secret: str) -> tuple[list[str], list[dict]]:
    url = f"{SITE_API_BASE}/api/cron/watchlist-news?mode=feed"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {secret}",
            "Accept": "application/json",
            "User-Agent": "Dulieudautu-UnifiedRadar/1.0",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        data = json.loads(raw)
        if not data.get("success"):
            raise RuntimeError(f"Vercel feed returned error: {data}")
        return data.get("watchlist", []), data.get("items", [])


def dispatch_to_vercel(secret: str, items: list[dict], watchlist_count: int) -> dict:
    url = f"{SITE_API_BASE}/api/cron/watchlist-news"
    payload = json.dumps(
        {
            "mode": "dispatch",
            "watchlistCount": watchlist_count,
            "items": items,
        },
        ensure_ascii=False,
    ).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Authorization": f"Bearer {secret}",
            "Content-Type": "application/json",
            "User-Agent": "Dulieudautu-UnifiedRadar/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def enrich_candidate_for_dedup(raw_item: dict) -> dict:
    ticker_field = str(raw_item.get("ticker") or "").upper().strip()
    primary_ticker = ticker_field.split(",")[0].strip()
    title = str(raw_item.get("title") or "").strip()
    norm = normalize_title(primary_ticker, title)
    return {
        **raw_item,
        "primary_ticker": primary_ticker,
        "norm_title": norm,
        "tokens": extract_tokens(norm),
        "doc_codes": extract_doc_codes(norm),
        "narrow_sig": extract_narrow_signature(norm),
    }


def scan_deep_sources(watchlist: list[str], lookback_days: int = 2) -> list[dict]:
    company_websites = load_company_websites()
    vts_scanner = VietstockDisclosureScanner()
    token = vts_scanner._ensure_token()
    if token:
        log("🔑 Kết nối Vietstock Data Gateway thành công.")
    else:
        log("⚠️ Không lấy được token Vietstock, tiếp tục quét FPTS EzIR & Website Công ty.")

    deep_items: list[dict] = []
    now_ms = int(time.time() * 1000)

    def scan_one(ticker: str) -> list[dict]:
        found: list[dict] = []
        meta = company_websites.get(ticker, {}) if isinstance(company_websites, dict) else {}
        uri = ""
        if isinstance(meta, dict):
            raw_web = (meta.get("website") or "").strip()
            if raw_web:
                uri = raw_web if raw_web.startswith("http") else f"https://{raw_web}"

        raw_results = []
        try:
            raw_results.extend(vts_scanner.scan_ticker(ticker, lookback_days))
        except Exception:
            pass
        try:
            raw_results.extend(scan_fpts_ezir(ticker, lookback_days))
        except Exception:
            pass
        if uri:
            try:
                raw_results.extend(scan_company_website(ticker, uri, lookback_days))
            except Exception:
                pass

        for it in raw_results:
            title = (it.get("title") or "").strip()
            if not title:
                continue
            url = (it.get("url") or "").strip() or f"https://www.dulieudautu.com/stock/{ticker}"
            source = it.get("source") or "Vietstock"
            cat_label = it.get("category_label") or "Công bố thông tin"
            icon = it.get("icon") or "🔔"
            color = int(it.get("color") or 0x10B981)
            date_str = it.get("date") or get_now_vn().strftime("%d/%m/%Y")
            uid_hash = hashlib.md5(f"{ticker}:{source}:{title}:{url}".encode("utf-8")).hexdigest()[:16]
            found.append(
                {
                    "id": f"deep:{uid_hash}",
                    "ticker": ticker,
                    "kind": "NOI_BO" if it.get("category_key") == "INSIDER_TRADING" else "CBTT",
                    "kindLabel": cat_label,
                    "title": title,
                    "timeLabel": date_str,
                    "sortTimestamp": now_ms,
                    "url": url,
                    "source": source,
                    "color": color,
                    "icon": icon,
                }
            )
        return found

    log(f"🔎 Đang quét 3 nguồn sâu (Vietstock, FPTS EzIR, Website IR) cho {len(watchlist)} mã Watchlist...")
    with ThreadPoolExecutor(max_workers=6) as ex:
        futures = {ex.submit(scan_one, sym): sym for sym in watchlist}
        for fut in as_completed(futures):
            try:
                deep_items.extend(fut.result())
            except Exception:
                pass

    log(f"📦 Thu được {len(deep_items)} bản ghi thô từ 3 nguồn sâu.")
    return deep_items


def run_unified_radar(lookback_days: int = 2, dry_run: bool = False):
    start = time.time()
    secret = (os.environ.get("CRON_SECRET") or os.environ.get("PAYMENT_WEBHOOK_SECRET") or "").strip()
    if not secret:
        raise RuntimeError("Thiếu biến môi trường CRON_SECRET hoặc PAYMENT_WEBHOOK_SECRET.")

    # Bước 1: Lấy Watchlist động + 3 nguồn nhanh từ Vercel
    log("🌐 Bước 1/3: Lấy Watchlist động từ Supabase & 3 nguồn nhanh (CafeF CBTT, 5 Báo tài chính, Stockbiz)...")
    watchlist, fast_items = fetch_vercel_feed(secret)
    if not watchlist:
        log("⚠️ Watchlist trống, dừng quét.")
        return

    log(f"✅ Watchlist hiện có {len(watchlist)} mã | Nguồn nhanh thu được {len(fast_items)} tin trong 48h.")

    # Bước 2: Quét 3 nguồn sâu trên GitHub Actions cho đúng danh sách Watchlist
    deep_items = scan_deep_sources(watchlist, lookback_days=lookback_days)

    # Bước 3: Hợp nhất & Lọc trùng ngữ nghĩa xuyên nguồn (nơi nào có trước báo trước, nguồn sau bị chặn)
    # Ưu tiên giữ thứ tự: nguồn nhanh (CafeF/Báo chí/Stockbiz đã sort mới nhất trước) + nguồn sâu (Web IR/Vietstock/FPTS)
    all_raw = fast_items + deep_items
    cache_exists, cache_entries = load_unified_cache()
    now_ts = int(time.time())

    new_unique_items: list[dict] = []
    for raw in all_raw:
        cand = enrich_candidate_for_dedup(raw)
        if not cand["primary_ticker"] or not cand["title"]:
            continue
        if is_semantic_duplicate(cand, cache_entries, now_ts):
            continue

        # Ghi nhận ngay vào cache để các nguồn khác trong cùng lượt quét không lọt qua
        cache_entries.append(
            {
                "id": cand["id"],
                "ticker": cand["primary_ticker"],
                "url": cand.get("url", ""),
                "norm_title": cand["norm_title"],
                "tokens": cand["tokens"],
                "doc_codes": cand["doc_codes"],
                "narrow_sig": cand["narrow_sig"],
                "source": cand.get("source", ""),
                "ts": now_ts,
            }
        )
        # Bỏ các field nội bộ trước khi đẩy sang Vercel dispatch
        clean_payload = {
            "id": cand["id"],
            "ticker": cand["ticker"],
            "kind": cand.get("kind", "CBTT"),
            "kindLabel": cand.get("kindLabel", "Công bố thông tin"),
            "title": cand["title"],
            "timeLabel": cand.get("timeLabel", ""),
            "sortTimestamp": cand.get("sortTimestamp", now_ts * 1000),
            "url": cand.get("url", ""),
            "source": cand.get("source", "Radar Hợp Nhất"),
            "color": cand.get("color", 0x10B981),
            "icon": cand.get("icon", "🔔"),
        }
        new_unique_items.append(clean_payload)

    elapsed = time.time() - start
    log(
        f"🧠 Lọc trùng xuyên nguồn hoàn tất sau {elapsed:.1f}s: "
        f"{len(all_raw)} bản ghi thô -> {len(new_unique_items)} tin mới duy nhất."
    )

    # Lần chạy khởi tạo đầu tiên của cache hợp nhất: chỉ gửi tối đa 3 tin mới nhất làm mốc để tránh spam tin cũ
    to_dispatch = new_unique_items[:3] if not cache_exists else new_unique_items[:30]

    if dry_run:
        for it in to_dispatch:
            log(f"  [DRY-RUN] [{it['ticker']}] ({it['source']}) {it['title'][:100]}")
        return

    if to_dispatch:
        res = dispatch_to_vercel(secret, to_dispatch, len(watchlist))
        log(f"📨 Kết quả gửi Discord qua Vercel: {res}")
    else:
        log("🟢 Không có tin mới — giữ im lặng (không làm phiền điện thoại/smartwatch).")

    save_unified_cache(cache_entries)
    log(f"💾 Đã lưu cache hợp nhất ({len(cache_entries)} bản ghi) vào {UNIFIED_CACHE_FILE}.")


def main():
    import argparse

    parser = argparse.ArgumentParser(description="Radar Hợp Nhất 6 Nguồn cho Watchlist -> 1 Bot Discord")
    parser.add_argument("--days", type=int, default=2, help="Số ngày nhìn lại cho nguồn sâu (mặc định: 2)")
    parser.add_argument("--dry-run", action="store_true", help="Chỉ test quét & lọc trùng, không gửi Discord")
    args = parser.parse_args()
    run_unified_radar(lookback_days=args.days, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
