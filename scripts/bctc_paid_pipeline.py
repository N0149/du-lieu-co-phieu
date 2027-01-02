#!/usr/bin/env python3
# -*- coding: utf-8 -*-
r"""
BCTC PAID API PIPELINE (Gemini AI Studio Paid Tier — Gói $300 / 3 tháng & $10 / tháng)
======================================================================================
Tự động hóa trọn gói khâu tiền chế dữ liệu trước khi đưa vào Gemini Chat chấm điểm:
  1. Quét & gom nhóm PDF theo Mã CK + Phạm vi (Hợp nhất / Công ty mẹ) + tự ghép Công văn giải trình
  2. Phân tích PDF bằng PyMuPDF -> tự định tuyến Model:
       - PDF văn bản chuẩn  -> Gemini Flash (siêu nhanh, rẻ ~$0.03-$0.12/mã)
       - PDF scan đóng dấu  -> Gemini Pro (độ chính xác bảng biểu & số liệu tối đa)
     + Tự động chia cụm trang với BCTC dày (>28 trang) để không bao giờ bị cắt ngang bảng
  3. Kiểm toán chéo tự động (Auto-Audit):
       - Kiểm tra cân đối Tài sản (270) = Nguồn vốn (440), khớp LNST, phát hiện bảng bị cắt
       - Nếu phát hiện lỗi nghiêm trọng trên bản Flash -> tự động sửa lại bằng Gemini Pro
  4. Lưu song song 2 nơi:
       - D:\hoc\lap trinh\tai-lieu-BCTC\ket_qua_trich_xuat\{Kỳ}\
       - content/bctc/{Kỳ}/ (Web & Gemini Scoring Studio thấy ngay lập tức!)
  5. Tự tạo "Phiếu Tóm Tắt Biến Động (Diff Sheet)" kẹp đầu Bundle cho Gemini Chat
  6. Bộ đếm & Khóa trần chi tiêu (Budget Guard) lưu tại data/gemini_paid_budget_ledger.json

Cách dùng:
  python scripts/bctc_paid_pipeline.py --budget
  python scripts/bctc_paid_pipeline.py --dry-run --target Quy_4_2026
  python scripts/bctc_paid_pipeline.py --target Quy_4_2026 --workers 3
  python scripts/bctc_paid_pipeline.py --target Quy_4_2026 --ticker VNM --sync-r2
  python scripts/bctc_paid_pipeline.py --diff-only --ticker VNM --target Quy_4_2026
"""

import argparse
import concurrent.futures
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path

import pymupdf
from google import genai
from google.genai import types

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
        sys.stderr.reconfigure(encoding="utf-8", line_buffering=True)
    except Exception:
        pass

socket.setdefaulttimeout(240)

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_LOCAL_PATH = ROOT_DIR / ".env.local"
LEDGER_PATH = ROOT_DIR / "data" / "gemini_paid_budget_ledger.json"
DIFF_SHEETS_DIR = ROOT_DIR / "tools" / "gemini-scoring-studio" / "bundles" / "diff_sheets"
CONTENT_DIR = ROOT_DIR / "content"

DEFAULT_PDF_BASE_DIR = Path(r"D:\hoc\lap trinh\tai-lieu-BCTC")
DEFAULT_PDF_OUT_ROOT = DEFAULT_PDF_BASE_DIR / "ket_qua_trich_xuat"
DEFAULT_PDF_DONE_DIR = DEFAULT_PDF_BASE_DIR / "da_hoan_thanh"

VN_TZ = timezone(timedelta(hours=7))


# ==============================================================================
# 1. NẠP BIẾN MÔI TRƯỜNG AN TOÀN TỪ .env.local (TUYỆT ĐỐI KHÔNG HARDCODE KEY)
# ==============================================================================
def load_env_local(env_path: Path = ENV_LOCAL_PATH) -> None:
    if not env_path.exists():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            key = k.strip()
            val = v.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except Exception:
        pass


load_env_local()


def resolve_api_key(profile: str) -> tuple[str, str]:
    """Trả về (api_key, env_var_name) theo profile credit300 hoặc monthly10."""
    if profile == "monthly10":
        candidates = ["GEMINI_MONTHLY_API_KEY", "GEMINI_API_KEY"]
    else:
        candidates = ["GEMINI_PAID_API_KEY", "GEMINI_API_KEY"]
    for name in candidates:
        val = (os.environ.get(name) or "").strip()
        if val:
            return val, name
    return "", candidates[0]


def get_model_chains() -> tuple[list[str], list[str]]:
    env_flash = (os.environ.get("GEMINI_FLASH_MODEL") or "").strip()
    env_pro = (os.environ.get("GEMINI_PRO_MODEL") or "").strip()
    flash_chain = [m for m in [env_flash, "gemini-3.8-flash", "gemini-3.7-flash", "gemini-2.5-flash", "gemini-flash-latest"] if m]
    pro_chain = [m for m in [env_pro, "gemini-pro-latest", "gemini-3.1-pro-preview", "gemini-2.5-pro"] if m]
    # Khử trùng giữ thứ tự
    flash_unique = list(dict.fromkeys(flash_chain))
    pro_unique = list(dict.fromkeys(pro_chain))
    return flash_unique, pro_unique


# ==============================================================================
# 2. BỘ ĐẾM CHI PHÍ & KHÓA TRẦN NGÂN SÁCH (BUDGET GUARD)
# ==============================================================================
class BudgetExceededError(RuntimeError):
    pass


def estimate_cost_usd(model: str, input_tokens: int, output_tokens: int, thinking_tokens: int = 0) -> float:
    """
    Ước tính chi phí USD theo mức bảo thủ (không bao giờ đánh giá thấp hơn thực tế).
    Đơn vị: USD / 1 triệu token.
    """
    m = (model or "").lower()
    out_total = max(0, int(output_tokens or 0)) + max(0, int(thinking_tokens or 0))
    inp = max(0, int(input_tokens or 0))

    if "pro" in m or "neon" in m or "carbon" in m:
        if inp > 200_000:
            in_rate, out_rate = 4.00, 18.00
        else:
            in_rate, out_rate = 2.00, 12.00
    elif "lite" in m:
        in_rate, out_rate = 0.15, 0.60
    else:
        # Gemini Flash (2.5 / 3.x) — mức bảo thủ
        in_rate, out_rate = 0.50, 3.00

    return round((inp / 1_000_000.0) * in_rate + (out_total / 1_000_000.0) * out_rate, 6)


class BudgetGuard:
    def __init__(self, profile: str = "credit300", max_total_usd: float | None = None, max_run_usd: float | None = None):
        self.profile = profile
        self._lock = threading.Lock()
        self.run_usd = 0.0
        self.run_input_tokens = 0
        self.run_output_tokens = 0
        self.run_calls = 0

        if profile == "monthly10":
            default_cap = float(os.environ.get("GEMINI_MONTHLY_MAX_USD") or 9.0)
        else:
            default_cap = float(os.environ.get("GEMINI_MAX_TOTAL_USD") or 280.0)

        self.max_total_usd = float(max_total_usd) if max_total_usd is not None else default_cap
        self.max_run_usd = float(max_run_usd) if max_run_usd is not None else float(os.environ.get("GEMINI_MAX_RUN_USD") or 15.0)
        self.ledger = self._load_ledger()

    def _current_month_key(self) -> str:
        return datetime.now(VN_TZ).strftime("%Y-%m")

    def _default_ledger(self) -> dict:
        return {
            "version": 1,
            "updatedAt": datetime.now(VN_TZ).isoformat(),
            "profiles": {
                "credit300": {
                    "label": "Gói $300 (3 tháng)",
                    "capUsd": float(os.environ.get("GEMINI_MAX_TOTAL_USD") or 280.0),
                    "totalUsd": 0.0,
                    "totalInputTokens": 0,
                    "totalOutputTokens": 0,
                    "totalCalls": 0,
                },
                "monthly10": {
                    "label": "Gói $10 / tháng",
                    "capUsd": float(os.environ.get("GEMINI_MONTHLY_MAX_USD") or 9.0),
                    "byMonth": {},
                },
            },
            "recentCalls": [],
        }

    def _load_ledger(self) -> dict:
        if LEDGER_PATH.exists():
            try:
                data = json.loads(LEDGER_PATH.read_text(encoding="utf-8"))
                if isinstance(data, dict) and "profiles" in data:
                    return data
            except Exception:
                pass
        return self._default_ledger()

    def _save_ledger(self) -> None:
        LEDGER_PATH.parent.mkdir(parents=True, exist_ok=True)
        self.ledger["updatedAt"] = datetime.now(VN_TZ).isoformat()
        tmp = LEDGER_PATH.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(self.ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp, LEDGER_PATH)

    def current_spent_usd(self) -> float:
        if self.profile == "monthly10":
            mk = self._current_month_key()
            return float(self.ledger["profiles"]["monthly10"].get("byMonth", {}).get(mk, {}).get("totalUsd", 0.0))
        return float(self.ledger["profiles"]["credit300"].get("totalUsd", 0.0))

    def check_before_call(self, ticker: str, step: str) -> None:
        with self._lock:
            spent = self.current_spent_usd()
            if spent >= self.max_total_usd:
                raise BudgetExceededError(
                    f"[BUDGET GUARD] Đã chạm trần gói {self.profile}: ${spent:.4f} / ${self.max_total_usd:.2f}. "
                    f"Dừng trước bước {step} của {ticker} để bảo vệ ngân sách!"
                )
            if self.run_usd >= self.max_run_usd:
                raise BudgetExceededError(
                    f"[BUDGET GUARD] Đã chạm trần phiên chạy: ${self.run_usd:.4f} / ${self.max_run_usd:.2f}. "
                    f"Tăng --max-run-usd nếu bạn muốn tiếp tục."
                )

    def record_usage(self, ticker: str, step: str, model: str, usage_meta) -> dict:
        inp = int(getattr(usage_meta, "prompt_token_count", 0) or 0)
        out = int(getattr(usage_meta, "candidates_token_count", 0) or 0)
        thoughts = int(getattr(usage_meta, "thoughts_token_count", 0) or 0)
        usd = estimate_cost_usd(model, inp, out, thoughts)

        with self._lock:
            self.run_usd = round(self.run_usd + usd, 6)
            self.run_input_tokens += inp
            self.run_output_tokens += out + thoughts
            self.run_calls += 1

            if self.profile == "monthly10":
                mk = self._current_month_key()
                by_m = self.ledger["profiles"]["monthly10"].setdefault("byMonth", {})
                rec = by_m.setdefault(mk, {"totalUsd": 0.0, "totalInputTokens": 0, "totalOutputTokens": 0, "totalCalls": 0})
                rec["totalUsd"] = round(float(rec["totalUsd"]) + usd, 6)
                rec["totalInputTokens"] += inp
                rec["totalOutputTokens"] += out + thoughts
                rec["totalCalls"] += 1
                self.ledger["profiles"]["monthly10"]["capUsd"] = self.max_total_usd
            else:
                prof = self.ledger["profiles"]["credit300"]
                prof["totalUsd"] = round(float(prof.get("totalUsd", 0.0)) + usd, 6)
                prof["totalInputTokens"] = int(prof.get("totalInputTokens", 0)) + inp
                prof["totalOutputTokens"] = int(prof.get("totalOutputTokens", 0)) + out + thoughts
                prof["totalCalls"] = int(prof.get("totalCalls", 0)) + 1
                prof["capUsd"] = self.max_total_usd

            entry = {
                "at": datetime.now(VN_TZ).isoformat(),
                "profile": self.profile,
                "ticker": ticker,
                "step": step,
                "model": model,
                "inputTokens": inp,
                "outputTokens": out,
                "thinkingTokens": thoughts,
                "usd": usd,
            }
            recent = self.ledger.setdefault("recentCalls", [])
            recent.insert(0, entry)
            self.ledger["recentCalls"] = recent[:250]
            self._save_ledger()
            return entry

    def print_summary(self) -> None:
        c300 = self.ledger["profiles"]["credit300"]
        m10 = self.ledger["profiles"]["monthly10"]
        mk = self._current_month_key()
        m10_cur = m10.get("byMonth", {}).get(mk, {"totalUsd": 0.0, "totalCalls": 0})
        print("=" * 72)
        print("💰 BÁO CÁO NGÂN SÁCH GEMINI PAID API (BUDGET GUARD)")
        print("=" * 72)
        print(
            f"  • Gói $300 (credit300): Đã dùng ${c300.get('totalUsd', 0.0):.4f} / "
            f"Trần an toàn ${c300.get('capUsd', 280.0):.2f} ({c300.get('totalCalls', 0)} lượt gọi)"
        )
        print(
            f"  • Gói $10/tháng ({mk}): Đã dùng ${m10_cur.get('totalUsd', 0.0):.4f} / "
            f"Trần an toàn ${m10.get('capUsd', 9.0):.2f} ({m10_cur.get('totalCalls', 0)} lượt gọi)"
        )
        if self.run_calls > 0:
            print(
                f"  • Phiên chạy này: ${self.run_usd:.4f} | "
                f"In: {self.run_input_tokens:,} tok | Out: {self.run_output_tokens:,} tok | {self.run_calls} lượt"
            )
        print(f"  • Sổ theo dõi: {LEDGER_PATH}")
        print("=" * 72)


# ==============================================================================
# 3. PHÂN TÍCH PDF (PYMUPDF), PHÂN LOẠI & GOM NHÓM FILE
# ==============================================================================
def inspect_pdf(pdf_path: Path) -> dict:
    doc = pymupdf.open(str(pdf_path))
    try:
        pages = len(doc)
        sample_count = min(pages, 12)
        total_chars = 0
        if sample_count > 0:
            step = max(1, pages // sample_count)
            indices = list(range(0, pages, step))[:sample_count]
            for idx in indices:
                total_chars += len((doc[idx].get_text("text") or "").strip())
            avg_chars = total_chars / len(indices)
        else:
            avg_chars = 0.0
        is_scan = avg_chars < 120.0
        return {
            "path": pdf_path,
            "name": pdf_path.name,
            "pages": pages,
            "size_kb": round(pdf_path.stat().st_size / 1024.0, 1),
            "avg_chars_per_page": round(avg_chars, 1),
            "is_scan": is_scan,
        }
    finally:
        doc.close()


def split_pdf_range(src_path: Path, start_page_1based: int, end_page_1based: int, tmp_dir: Path, tag: str) -> Path:
    doc = pymupdf.open(str(src_path))
    try:
        out_doc = pymupdf.open()
        s = max(0, start_page_1based - 1)
        e = min(len(doc) - 1, end_page_1based - 1)
        out_doc.insert_pdf(doc, from_page=s, to_page=e)
        out_path = tmp_dir / f"{src_path.stem}_{tag}_p{start_page_1based}-{end_page_1based}.pdf"
        out_doc.save(str(out_path))
        out_doc.close()
        return out_path
    finally:
        doc.close()


def classify_pdf_role(file_name: str) -> str:
    low = file_name.lower()
    if re.search(r"giai.?trinh|_cv_|cong.?van|chenh.?lech|explain", low):
        return "explanation"
    if re.search(r"hop.?nhat|_hn\b|consolidated", low):
        return "HN"
    if re.search(r"cong.?ty.?me|_me\b|rieng\b|parent|separate", low):
        return "me"
    return "general"


def extract_ticker_from_filename(file_name: str) -> str:
    m = re.match(r"^([A-Z0-9]{3})[_\-\s\.]", file_name, flags=re.IGNORECASE)
    if m:
        return m.group(1).upper()
    cleaned = re.sub(r"[^A-Z0-9]", "", file_name.upper())
    return cleaned[:3] if len(cleaned) >= 3 else "UNK"


def build_output_filename(ticker: str, target_subdir: str, scope: str) -> str:
    sym = ticker.upper().strip()
    suffix = "_HN" if scope == "HN" else "_me" if scope == "me" else ""
    d = target_subdir.strip()

    m_q = re.match(r"^quy_(\d)_(\d{4})$", d, flags=re.IGNORECASE)
    if m_q:
        return f"{sym}_Q{m_q.group(1)}_{m_q.group(2)}{suffix}.md"
    m_bn = re.match(r"^ban_nien_(\d{4})$", d, flags=re.IGNORECASE)
    if m_bn:
        return f"{sym}_BN_{m_bn.group(1)}{suffix or '_HN'}.md"
    m_bctc = re.match(r"^bctc_(\d{4})$", d, flags=re.IGNORECASE)
    if m_bctc:
        return f"{sym}_{m_bctc.group(1)}{suffix}.md"
    m_agm = re.match(r"^agm_(\d{4})$", d, flags=re.IGNORECASE)
    if m_agm:
        return f"{sym}_ChiTiet_AGM_{m_agm.group(1)}.md"
    m_bctn = re.match(r"^bctn_(\d{4})$", d, flags=re.IGNORECASE)
    if m_bctn:
        return f"{sym}_BCTN_{m_bctn.group(1)}.md"
    return f"{sym}_{d}{suffix}.md"


def format_period_label(target_subdir: str) -> str:
    d = target_subdir.strip()
    m_q = re.match(r"^quy_(\d)_(\d{4})$", d, flags=re.IGNORECASE)
    if m_q:
        return f"QUÝ {m_q.group(1)}/{m_q.group(2)}"
    m_bn = re.match(r"^ban_nien_(\d{4})$", d, flags=re.IGNORECASE)
    if m_bn:
        return f"BÁN NIÊN {m_bn.group(1)}"
    m_bctc = re.match(r"^bctc_(\d{4})$", d, flags=re.IGNORECASE)
    if m_bctc:
        return f"NĂM {m_bctc.group(1)} (KIỂM TOÁN)"
    return d.upper()


def resolve_content_mirror_dir(target_subdir: str) -> Path | None:
    d = target_subdir.strip()
    m_agm = re.match(r"^agm_(\d{4})$", d, flags=re.IGNORECASE)
    if m_agm:
        return CONTENT_DIR / "agm" / m_agm.group(1)
    m_bctn = re.match(r"^bctn_(\d{4})$", d, flags=re.IGNORECASE)
    if m_bctn:
        return CONTENT_DIR / "bctn" / m_bctn.group(1)
    if re.match(r"^(quy_\d_\d{4}|ban_nien_\d{4}|bctc_\d{4})$", d, flags=re.IGNORECASE):
        return CONTENT_DIR / "bctc" / d
    return None


def scan_pdf_jobs(input_dir: Path, target_subdir: str, filter_tickers: set[str] | None = None, overwrite: bool = False) -> list[dict]:
    if not input_dir.exists():
        return []
    out_dir = DEFAULT_PDF_OUT_ROOT / target_subdir
    content_dir = resolve_content_mirror_dir(target_subdir)

    by_ticker: dict[str, list[dict]] = {}
    for p in sorted(input_dir.iterdir()):
        if not p.is_file() or p.suffix.lower() != ".pdf":
            continue
        ticker = extract_ticker_from_filename(p.name)
        if filter_tickers and ticker not in filter_tickers:
            continue
        info = inspect_pdf(p)
        info["role"] = classify_pdf_role(p.name)
        by_ticker.setdefault(ticker, []).append(info)

    jobs: list[dict] = []
    for ticker, files in sorted(by_ticker.items()):
        hn = [f for f in files if f["role"] == "HN"]
        me = [f for f in files if f["role"] == "me"]
        exp = [f for f in files if f["role"] == "explanation"]
        gen = [f for f in files if f["role"] == "general"]

        groups = []
        if hn and me:
            groups.append(("HN", hn + gen, exp))
            groups.append(("me", me, []))
        elif hn:
            groups.append(("HN", hn + gen, exp))
        elif me:
            groups.append(("me", me + gen, exp))
        else:
            main_files = gen if gen else files
            groups.append(("HN" if any("hợp nhất" in f["name"].lower() for f in main_files) else "all", main_files, exp if gen else []))

        for scope, main_pdfs, exp_pdfs in groups:
            out_name = build_output_filename(ticker, target_subdir, scope)
            out_path = out_dir / out_name
            mirror_path = (content_dir / out_name) if content_dir else None
            already_exists = out_path.exists() and (mirror_path is None or mirror_path.exists())
            if already_exists and not overwrite:
                continue
            total_pages = sum(f["pages"] for f in main_pdfs + exp_pdfs)
            has_scan = any(f["is_scan"] for f in main_pdfs + exp_pdfs)
            jobs.append({
                "ticker": ticker,
                "scope": scope,
                "target_subdir": target_subdir,
                "out_name": out_name,
                "out_path": out_path,
                "mirror_path": mirror_path,
                "main_pdfs": main_pdfs,
                "exp_pdfs": exp_pdfs,
                "all_pdf_paths": [f["path"] for f in main_pdfs + exp_pdfs],
                "total_pages": total_pages,
                "has_scan": has_scan,
            })
    return jobs


# ==============================================================================
# 4. GỌI GEMINI API CÓ RETRY, UPLOAD/CLEANUP FILE & GHI SỔ CHI PHÍ
# ==============================================================================
def call_gemini_with_files(
    client: genai.Client,
    budget: BudgetGuard,
    ticker: str,
    step: str,
    prompt: str,
    pdf_paths: list[Path],
    model_chain: list[str],
    max_output_tokens: int = 32768,
    response_mime_type: str | None = None,
    temperature: float = 0.05,
) -> tuple[str, str, dict]:
    budget.check_before_call(ticker, step)

    uploaded = []
    try:
        for p in pdf_paths:
            up = client.files.upload(file=str(p))
            # Chờ file ACTIVE nếu API đang xử lý PDF lớn
            wait_start = time.time()
            while getattr(up, "state", None) and getattr(up.state, "name", "") == "PROCESSING":
                if time.time() - wait_start > 90:
                    break
                time.sleep(1.5)
                up = client.files.get(name=up.name)
            uploaded.append(up)

        contents = [*uploaded, prompt]
        cfg_kwargs = {
            "max_output_tokens": max_output_tokens,
            "temperature": temperature,
        }
        if response_mime_type:
            cfg_kwargs["response_mime_type"] = response_mime_type

        last_err = None
        for model in model_chain:
            for attempt in range(1, 3):
                try:
                    resp = client.models.generate_content(
                        model=model,
                        contents=contents,
                        config=types.GenerateContentConfig(**cfg_kwargs),
                    )
                    text = (resp.text or "").strip()
                    if not text:
                        raise RuntimeError(f"Model {model} trả về nội dung rỗng.")
                    usage_entry = budget.record_usage(ticker, step, model, getattr(resp, "usage_metadata", None))
                    return text, model, usage_entry
                except BudgetExceededError:
                    raise
                except Exception as exc:
                    last_err = exc
                    msg = str(exc).lower()
                    if "404" in msg or "not found" in msg or "not supported" in msg:
                        break  # Chuyển sang model tiếp theo trong chain
                    if attempt < 2:
                        time.sleep(2.5 * attempt)
        raise RuntimeError(f"Tất cả model đều thất bại ở bước {step} ({ticker}): {last_err}")
    finally:
        for up in uploaded:
            try:
                client.files.delete(name=up.name)
            except Exception:
                pass


def call_gemini_text(
    client: genai.Client,
    budget: BudgetGuard,
    ticker: str,
    step: str,
    prompt: str,
    model_chain: list[str],
    max_output_tokens: int = 8192,
    response_mime_type: str | None = None,
    temperature: float = 0.1,
) -> tuple[str, str, dict]:
    return call_gemini_with_files(
        client=client,
        budget=budget,
        ticker=ticker,
        step=step,
        prompt=prompt,
        pdf_paths=[],
        model_chain=model_chain,
        max_output_tokens=max_output_tokens,
        response_mime_type=response_mime_type,
        temperature=temperature,
    )


# ==============================================================================
# 5. PROMPT CHUẨN DIGITAL TWIN (KHỚP 100% CẤU TRÚC lib/bctc-service.ts)
# ==============================================================================
def build_core_prompt(ticker: str, scope_label: str, period_label: str, has_exp_pdf: bool) -> str:
    exp_note = (
        "Có đính kèm file PDF Giải trình riêng — PHẢI trích xuất đầy đủ toàn văn vào `## PHẦN 0`."
        if has_exp_pdf
        else "Nếu trong file BCTC có công văn giải trình biến động LNST thì trích xuất vào `## PHẦN 0`; nếu không có thì bỏ qua Phần 0."
    )
    return f"""Bạn là chuyên gia kiểm toán & số hóa Báo cáo tài chính (BCTC) Việt Nam sang Markdown chuẩn GitHub cho mã **{ticker}** ({scope_label} — {period_label}).

QUY TẮC CỐT LÕI (BẮT BUỘC TUÂN THỦ 100%):
1. CHÍNH XÁC TUYỆT ĐỐI 100% SỐ LIỆU: Giữ nguyên vẹn mọi mã số chỉ tiêu, cột thuyết minh, số cuối kỳ / đầu năm, quý này / cùng kỳ / lũy kế, đơn vị tính (VND / triệu đồng / tỷ đồng) và mọi chú thích chân trang đánh dấu `(*)`, `(**)`. Số âm giữ đúng định dạng ngoặc đơn `(x)` hoặc dấu `-`. KHÔNG làm tròn, KHÔNG tính lại, KHÔNG bỏ dòng, KHÔNG viết tắt kiểu `...`.
2. LOẠI BỎ TIẾNG ANH: Nếu tài liệu song ngữ Việt - Anh, CHỈ trích xuất phần tiếng Việt (chỉ giữ tên riêng đối tác/công ty nước ngoài).
3. CHỈ XUẤT ĐÚNG NỘI DUNG MARKDOWN THUẦN (không viết lời mở đầu hay kết luận trò chuyện).

HÃY TRÍCH XUẤT ĐẦY ĐỦ CÁC PHẦN SAU THEO ĐÚNG CẤU TRÚC TIÊU ĐỀ:

# {ticker} - BÁO CÁO TÀI CHÍNH & THUYẾT MINH ĐẦY ĐỦ ({scope_label} - {period_label})

## PHẦN 0: VĂN BẢN GIẢI TRÌNH BIẾN ĐỘNG KẾT QUẢ KINH DOANH
({exp_note} Trích xuất đầy đủ bảng so sánh LNST & toàn văn các nguyên nhân tăng/giảm.)

## PHẦN 1: THÔNG TIN DOANH NGHIỆP
- Tên công ty, mã CK, địa chỉ, kỳ kế toán, đơn vị tiền tệ, ý kiến kiểm toán (nếu là BCTC kiểm toán/soát xét) và tóm tắt công bố thông tin.

## PHẦN 2: BẢNG CÂN ĐỐI KẾ TOÁN (FULL 100% CÁC DÒNG MÃ SỐ)
- Trích xuất 100% các dòng từ Tài sản ngắn hạn (100), Tài sản dài hạn (200), Tổng cộng tài sản (270) đến Nợ phải trả (300), Vốn chủ sở hữu (400), Tổng cộng nguồn vốn (440) dạng Markdown Table chuẩn.
- Giữ nguyên bảng chữ ký cuối báo cáo (Người lập, Kế toán trưởng, Tổng Giám đốc).

## PHẦN 3: BÁO CÁO KẾT QUẢ HOẠT ĐỘNG KINH DOANH (FULL 100% CÁC CHỈ TIÊU)
- Trích xuất 100% các dòng từ Doanh thu (01) đến LNST (60), LNST cổ đông công ty mẹ (61), Lãi cơ bản trên cổ phiếu EPS (70, 71).

## PHẦN 4: BÁO CÁO LƯU CHUYỂN TIỀN TỆ (FULL 100% CÁC DÒNG TIỀN)
- Trích xuất 100% dòng tiền HĐKD (20), HĐĐT (30), HĐTC (40), Lưu chuyển tiền thuần (50), Tiền đầu kỳ (60), Ảnh hưởng tỷ giá (61), Tiền cuối kỳ (70).

Lưu ý: KHÔNG trích xuất phần Bản Thuyết minh chi tiết ở lượt này (sẽ được xử lý riêng ở Phần 5)."""


def build_notes_prompt(ticker: str, scope_label: str, period_label: str, chunk_idx: int, total_chunks: int, page_hint: str) -> str:
    header_rule = (
        f"Bắt đầu bằng đúng dòng tiêu đề: `## PHẦN 5: TOÀN BỘ CÁC BẢNG THUYẾT MINH CHI TIẾT & GHI CHÚ BỔ SUNG ({scope_label} - {period_label})`"
        if chunk_idx == 1
        else f"Đây là phần tiếp nối ({chunk_idx}/{total_chunks}, {page_hint}) của PHẦN 5 — KHÔNG lặp lại tiêu đề `# ` hay `## PHẦN 5`, hãy trích xuất tiếp ngay các mục Thuyết minh xuất hiện trong cụm trang này."
    )
    return f"""Bạn là kiểm toán viên cấp cao số hóa Bản Thuyết minh BCTC của mã **{ticker}** ({scope_label} — {period_label}) sang Markdown chuẩn GitHub.

{header_rule}

QUY TẮC BẮT BUỘC:
1. BẢO TOÀN 100% BẢNG BIỂU & CON SỐ: Trích xuất đầy đủ mọi bảng thuyết minh chi tiết (Tiền, Đầu tư tài chính, Phải thu & Dự phòng, Hàng tồn kho, Tài sản cố định, XDCB dở dang, Phải trả, Doanh thu chưa thực hiện, Vay & nợ thuê tài chính ngắn/dài hạn kèm lãi suất & tài sản bảo đảm, Vốn chủ sở hữu, Doanh thu/Giá vốn theo mảng, Chi phí tài chính/bán hàng/QLDN, Thuế TNDN, Báo cáo bộ phận, Giao dịch & số dư với Bên liên quan, Thu nhập Ban lãnh đạo, Các sự kiện sau ngày kết thúc kỳ kế toán...).
2. GIỮ NGUYÊN 100% CHÚ THÍCH `(*)`, `(**)` ở dưới mỗi bảng. KHÔNG tóm lược bảng số liệu, KHÔNG bỏ dòng, KHÔNG viết `...`.
3. TIẾT KIỆM DUNG LƯỢNG PHẦN LÝ THUYẾT CHÍNH SÁCH KẾ TOÁN: Riêng mục "Chuẩn mực và chính sách kế toán áp dụng" (phần chữ lý thuyết chuẩn mực kế toán chung lặp đi lặp lại), chỉ tóm tắt ngắn gọn 3-5 gạch đầu dòng (chế độ kế toán, năm tài chính, phương pháp khấu hao/hàng tồn kho nếu có số cụ thể). Mọi mục có số liệu khác PHẢI trích xuất 100% nguyên văn.
4. LOẠI BỎ PHẦN TIẾNG ANH nếu báo cáo song ngữ.
5. Phân nhóm tiêu đề rõ ràng (`## I.`, `## IV. THÔNG TIN BỔ SUNG CHO CÁC KHOẢN MỤC TRÊN BẢNG CÂN ĐỐI KẾ TOÁN`, `## V. THÔNG TIN BỔ SUNG CHO CÁC KHOẢN MỤC TRÊN BÁO CÁO KẾT QUẢ KINH DOANH`, `## VI. THÔNG TIN BỔ SUNG CHO BÁO CÁO LƯU CHUYỂN TIỀN TỆ & BÊN LIÊN QUAN`, `### 1. ...`) để hệ thống web tự động chia mục lục chính xác.
6. KHÔNG trích xuất lại 3 Báo cáo chính (CĐKT, KQKD, LCTT) nếu chúng xuất hiện ở đầu cụm trang."""


# ==============================================================================
# 6. KIỂM TOÁN CHÉO TỰ ĐỘNG (DETERMINISTIC + AI CROSS-AUDIT)
# ==============================================================================
def _parse_vn_int(cell: str) -> int | None:
    s = re.sub(r"[*_~\s]", "", cell or "")
    if not s or s in ("-", "—", "–"):
        return None
    neg = s.startswith("(") and s.endswith(")")
    s = s.strip("()")
    # Chuẩn số VN: 1.234.567.890 hoặc 1,234,567,890
    if re.match(r"^-?\d{1,3}([.,]\d{3})+$", s):
        val = int(re.sub(r"[.,]", "", s))
        return -abs(val) if neg else val
    if re.match(r"^-?\d+$", s):
        val = int(s)
        return -abs(val) if neg else val
    return None


def deterministic_audit_markdown(md_text: str) -> dict:
    issues = []
    upper = md_text.upper()
    has_cdkt = any(k in upper for k in ("BẢNG CÂN ĐỐI KẾ TOÁN", "TÌNH HÌNH TÀI CHÍNH", "PHẦN 2:"))
    has_kqkd = any(k in upper for k in ("KẾT QUẢ HOẠT ĐỘNG KINH DOANH", "KẾT QUẢ KINH DOANH", "PHẦN 3:"))
    has_lctt = any(k in upper for k in ("LƯU CHUYỂN TIỀN TỆ", "PHẦN 4:"))
    has_notes = any(k in upper for k in ("THUYẾT MINH", "PHẦN 5:"))

    if not has_cdkt:
        issues.append("Thiếu Bảng Cân đối kế toán (Phần 2)")
    if not has_kqkd:
        issues.append("Thiếu Báo cáo Kết quả kinh doanh (Phần 3)")
    if not has_lctt:
        issues.append("Thiếu Báo cáo Lưu chuyển tiền tệ (Phần 4)")
    if not has_notes:
        issues.append("Thiếu Bản Thuyết minh BCTC (Phần 5)")

    # Kiểm tra dấu hiệu bị AI tóm lược / cắt ngang
    if re.search(r"(\[lược bỏ|tương tự như trên|\.\.\.\s*\(còn tiếp\))", md_text, flags=re.IGNORECASE):
        issues.append("Phát hiện dấu hiệu lược bỏ/cắt bớt dữ liệu trong bảng")

    # Kiểm tra cân đối Tổng tài sản (270) == Tổng nguồn vốn (440)
    assets_nums = None
    equity_nums = None
    for line in md_text.splitlines():
        if "|" not in line:
            continue
        cols = [c.strip() for c in line.strip().strip("|").split("|")]
        joined_low = " ".join(cols[:2]).lower()
        if any(c.strip("*_ ") == "270" for c in cols[:2]) or "tổng cộng tài sản" in joined_low:
            nums = [v for c in cols[2:] if (v := _parse_vn_int(c)) is not None and abs(v) > 1000]
            if nums and assets_nums is None:
                assets_nums = nums[:2]
        if any(c.strip("*_ ") == "440" for c in cols[:2]) or "tổng cộng nguồn vốn" in joined_low:
            nums = [v for c in cols[2:] if (v := _parse_vn_int(c)) is not None and abs(v) > 1000]
            if nums and equity_nums is None:
                equity_nums = nums[:2]

    balance_ok = None
    if assets_nums and equity_nums:
        if assets_nums[0] == equity_nums[0]:
            balance_ok = True
        else:
            balance_ok = False
            issues.append(f"LỆCH CÂN ĐỐI CĐKT: Tổng Tài sản (270) = {assets_nums[0]:,} != Tổng Nguồn vốn (440) = {equity_nums[0]:,}")

    table_count = len(re.findall(r"^\s*\|[\s:\-]+\|", md_text, flags=re.MULTILINE))
    return {
        "has_cdkt": has_cdkt,
        "has_kqkd": has_kqkd,
        "has_lctt": has_lctt,
        "has_notes": has_notes,
        "balance_ok": balance_ok,
        "assets_270": assets_nums,
        "equity_440": equity_nums,
        "table_count": table_count,
        "issues": issues,
    }


def ai_cross_audit(client: genai.Client, budget: BudgetGuard, ticker: str, core_md: str, flash_chain: list[str]) -> dict:
    snippet = core_md[:45_000]
    prompt = f"""Bạn là kiểm toán viên kiểm tra chất lượng số hóa BCTC mã {ticker}.
Hãy rà soát đoạn Markdown chứa 3 Báo cáo tài chính chính & Giải trình dưới đây và trả về ĐÚNG 1 đối tượng JSON hợp lệ (không thêm chữ ngoài JSON):
{{
  "status": "PASS" | "WARN" | "FAIL",
  "balance_ok": true | false | null,
  "lnst_consistent": true | false | null,
  "missing_sections": ["..."],
  "issues": ["Mô tả ngắn gọn lỗi nếu có"],
  "key_numbers": {{
    "unit": "VND hoặc triệu đồng",
    "revenue_q": "...",
    "revenue_ytd": "...",
    "net_profit_parent_q": "...",
    "net_profit_parent_ytd": "...",
    "cfo": "...",
    "total_assets": "...",
    "total_equity": "...",
    "total_debt": "..."
  }}
}}

Tiêu chuẩn chấm:
- "FAIL" CHỈ KHI: Tổng tài sản (270) khác Tổng nguồn vốn (440), HOẶC thiếu hẳn 1 trong 3 báo cáo chính (CĐKT/KQKD/LCTT), HOẶC số liệu bị lỗi cột/cắt ngang rõ rệt.
- "WARN" khi số liệu chính đúng nhưng thiếu vài chi tiết nhỏ/chưa có giải trình.
- "PASS" khi đầy đủ & cân đối chuẩn.

NỘI DUNG BCTC:
{snippet}"""
    try:
        raw, model_used, _ = call_gemini_text(
            client=client,
            budget=budget,
            ticker=ticker,
            step="cross_audit",
            prompt=prompt,
            model_chain=flash_chain,
            max_output_tokens=2048,
            response_mime_type="application/json",
            temperature=0.0,
        )
        m = re.search(r"\{[\s\S]*\}", raw)
        parsed = json.loads(m.group(0) if m else raw)
        parsed["model"] = model_used
        return parsed
    except Exception as exc:
        return {"status": "WARN", "issues": [f"Không parse được JSON audit: {exc}"]}


# ==============================================================================
# 7. TẠO "PHIẾU TÓM TẮT BIẾN ĐỘNG (DIFF SHEET)" KẸP ĐẦU BUNDLE CHO GEMINI CHAT
# ==============================================================================
def find_previous_bctc_and_research(ticker: str, current_subdir: str) -> tuple[Path | None, Path | None]:
    sym = ticker.upper().strip()
    prev_dirs = ["Quy_4_2026", "Quy_3_2026", "Ban_Nien_2026", "BCTC_2025"]
    prev_bctc = None
    for d in prev_dirs:
        if d.lower() == current_subdir.lower():
            continue
        folder = CONTENT_DIR / "bctc" / d
        if not folder.exists():
            continue
        cands = sorted(folder.glob(f"{sym}_*.md"))
        # Ưu tiên bản Hợp nhất (_HN)
        hn = [c for c in cands if "_hn" in c.name.lower()]
        if hn:
            prev_bctc = hn[0]
            break
        if cands:
            prev_bctc = cands[0]
            break

    research_dir = CONTENT_DIR / "nghien_cuu_ai"
    prev_research = None
    if research_dir.exists():
        cands = sorted(research_dir.glob(f"{sym.lower()}-*.md"), key=lambda p: p.stat().st_mtime, reverse=True)
        if cands:
            prev_research = cands[0]
    return prev_bctc, prev_research


def generate_diff_sheet(
    client: genai.Client,
    budget: BudgetGuard,
    ticker: str,
    target_subdir: str,
    new_bctc_md: str,
    flash_chain: list[str],
) -> Path | None:
    prev_bctc_path, prev_research_path = find_previous_bctc_and_research(ticker, target_subdir)
    prev_bctc_excerpt = ""
    if prev_bctc_path and prev_bctc_path.exists():
        prev_bctc_excerpt = prev_bctc_path.read_text(encoding="utf-8", errors="ignore")[:35_000]
    prev_research_excerpt = ""
    if prev_research_path and prev_research_path.exists():
        prev_research_excerpt = prev_research_path.read_text(encoding="utf-8", errors="ignore")[:25_000]

    period_label = format_period_label(target_subdir)
    new_excerpt = new_bctc_md[:65_000]

    prompt = f"""Bạn là trợ lý phân tích tài chính chuẩn bị **PHIẾU TÓM TẮT BIẾN ĐỘNG TRỌNG YẾU** cho chuyên gia đầu tư giá trị trước khi chấm lại điểm cổ phiếu **{ticker}** theo BCTC mới ({period_label}).

HÃY ĐỐI CHIẾU BCTC MỚI với BCTC KỲ TRƯỚC và BÀI PHÂN TÍCH CŨ (nếu có), sau đó xuất ra file Markdown gọn gàng, súc tích, chính xác tuyệt đối (KHÔNG tự bịa số, chỉ dùng số có trong tài liệu):

# ⚡ PHIẾU TÓM TẮT BIẾN ĐỘNG TRỌNG YẾU: {ticker} ({period_label})
*(Tự động tổng hợp để kẹp đầu hồ sơ gửi Gemini Chat chấm lại điểm)*

## 1. BẢNG ĐỐI CHIẾU CHỈ TIÊU CỐT LÕI
- Lập bảng Markdown so sánh: Doanh thu thuần (Quý & Lũy kế), Lợi nhuận gộp & Biên LNG (%), LNST cổ đông công ty mẹ (Quý & Lũy kế), Lưu chuyển tiền thuần từ HĐKD (CFO), Tiền & Đầu tư tài chính ngắn hạn, Phải thu khách hàng, Hàng tồn kho, Tổng nợ vay (ngắn + dài hạn), Vốn chủ sở hữu.
- Ghi rõ % thay đổi YoY / QoQ (so với đầu năm) và đơn vị tính chuẩn.

## 2. TÓM TẮT GIẢI TRÌNH CHÊNH LỆCH KQKD
- Tóm lược 3–5 ý chính từ văn bản giải trình của doanh nghiệp (nếu có).

## 3. ĐIỂM NÓNG & CỜ ĐỎ THUYẾT MINH CẦN XOÁY SÂU (BIẾN ĐỘNG > 20%)
- Liệt kê các khoản mục biến động đột biến: nợ vay tăng/giảm mạnh, chênh lệch lớn giữa CFO và LNST, trích lập/hoàn nhập dự phòng, chi phí XDCB dở dang chuyển sang TSCĐ, lợi nhuận khác bất thường, giao dịch bên liên quan đáng chú ý.

## 4. ĐỐI CHIẾU VỚI LUẬN ĐIỂM & BÀI CHẤM ĐIỂM CŨ
- Nếu có bài chấm điểm cũ đính kèm: nêu rõ các giả định trước đây (Owner EPS, cổ tức, kế hoạch lợi nhuận, chất lượng dòng tiền, rủi ro chính) đang **VƯỢT KỲ VỌNG / ĐÚNG KỊCH BẢN / XẤU ĐI** sau khi ra BCTC {period_label}. Nếu chưa có bài cũ, ghi ngắn gọn: "Chưa có bài chấm điểm cũ — chấm mới lần đầu."

---
### [DỮ LIỆU 1] BCTC MỚI ({period_label}):
{new_excerpt}

---
### [DỮ LIỆU 2] BCTC KỲ TRƯỚC ({prev_bctc_path.name if prev_bctc_path else 'Không có'}):
{prev_bctc_excerpt or '(Không có)'}

---
### [DỮ LIỆU 3] BÀI CHẤM ĐIỂM CŨ ({prev_research_path.name if prev_research_path else 'Không có'}):
{prev_research_excerpt or '(Không có)'}"""

    text, model_used, usage = call_gemini_text(
        client=client,
        budget=budget,
        ticker=ticker,
        step="diff_sheet",
        prompt=prompt,
        model_chain=flash_chain,
        max_output_tokens=4096,
        temperature=0.1,
    )
    DIFF_SHEETS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = DIFF_SHEETS_DIR / f"{ticker.upper()}_DIFF.md"
    stamp = datetime.now(VN_TZ).strftime("%d/%m/%Y %H:%M")
    meta_comment = f"<!-- generated_at: {stamp} | period: {target_subdir} | model: {model_used} | cost_usd: {usage['usd']} -->\n"
    out_path.write_text(meta_comment + text.strip() + "\n", encoding="utf-8")
    return out_path


# ==============================================================================
# 8. XỬ LÝ TRỌN GÓI 1 MÃ CỔ PHIẾU (EXTRACT -> AUDIT -> AUTO-REPAIR -> SAVE -> DIFF)
# ==============================================================================
def process_single_job(
    job: dict,
    client: genai.Client,
    budget: BudgetGuard,
    flash_chain: list[str],
    pro_chain: list[str],
    args: argparse.Namespace,
) -> dict:
    ticker = job["ticker"]
    scope = job["scope"]
    target_subdir = job["target_subdir"]
    scope_label = "Báo cáo tài chính Hợp nhất" if scope == "HN" else "Báo cáo tài chính Công ty mẹ" if scope == "me" else "Báo cáo tài chính"
    period_label = format_period_label(target_subdir)

    use_pro = bool(args.force_pro or (job["has_scan"] and not args.force_flash))
    active_chain = pro_chain if use_pro else flash_chain
    route_tag = "PRO (Scan/Ưu tiên)" if use_pro else "FLASH (Text PDF)"

    print(f"\n▶ [{ticker} · {scope}] {job['total_pages']} trang | {route_tag} | Output: {job['out_name']}")

    start_ts = time.time()
    job_usd = 0.0
    main_pdfs = job["main_pdfs"]
    exp_pdfs = job["exp_pdfs"]

    with tempfile.TemporaryDirectory(prefix=f"bctc_{ticker}_") as tmp_str:
        tmp_dir = Path(tmp_str)

        # Xác định file gửi cho Phần 0-4 (Báo cáo chính + Giải trình) và Phần 5 (Thuyết minh)
        primary_pdf = main_pdfs[0]
        extra_main_pdfs = [f["path"] for f in main_pdfs[1:]]
        exp_paths = [f["path"] for f in exp_pdfs]

        if primary_pdf["pages"] > 28:
            core_end = min(16, primary_pdf["pages"])
            core_pdf = split_pdf_range(primary_pdf["path"], 1, core_end, tmp_dir, "core")
            core_input_paths = [core_pdf, *extra_main_pdfs, *exp_paths]

            notes_chunks: list[tuple[list[Path], str]] = []
            chunk_size = 22
            p_start = max(1, core_end - 2)  # Overlap 2 trang để không lỡ phần đầu Thuyết minh
            while p_start <= primary_pdf["pages"]:
                p_end = min(primary_pdf["pages"], p_start + chunk_size - 1)
                chunk_pdf = split_pdf_range(primary_pdf["path"], p_start, p_end, tmp_dir, f"notes_{len(notes_chunks)+1}")
                notes_chunks.append(([chunk_pdf], f"trang {p_start}–{p_end}/{primary_pdf['pages']}"))
                if p_end >= primary_pdf["pages"]:
                    break
                p_start = p_end + 1
        else:
            core_input_paths = [f["path"] for f in main_pdfs] + exp_paths
            notes_chunks = [([f["path"] for f in main_pdfs], f"toàn bộ {primary_pdf['pages']} trang")]

        # Bước 1: Trích xuất Phần 0–4 (Giải trình + 3 Báo cáo chính)
        core_prompt = build_core_prompt(ticker, scope_label, period_label, has_exp_pdf=bool(exp_paths))
        core_md, core_model, u1 = call_gemini_with_files(
            client, budget, ticker, "extract_core", core_prompt, core_input_paths, active_chain, max_output_tokens=32768
        )
        job_usd += u1["usd"]
        print(f"   ✓ Phần 0–4 ({core_model}): {len(core_md):,} ký tự | ${u1['usd']:.4f}")

        # Bước 2: Trích xuất Phần 5 (Toàn bộ Thuyết minh, tự chia cụm nếu dài)
        notes_parts = []
        total_chunks = len(notes_chunks)
        for idx, (chunk_paths, page_hint) in enumerate(notes_chunks, start=1):
            notes_prompt = build_notes_prompt(ticker, scope_label, period_label, idx, total_chunks, page_hint)
            part_md, notes_model, u_n = call_gemini_with_files(
                client, budget, ticker, f"extract_notes_{idx}", notes_prompt, chunk_paths, active_chain, max_output_tokens=48000
            )
            job_usd += u_n["usd"]
            notes_parts.append(part_md)
            print(f"   ✓ Thuyết minh {idx}/{total_chunks} ({notes_model}): {len(part_md):,} ký tự | ${u_n['usd']:.4f}")

        full_md = core_md.strip() + "\n\n---\n\n" + "\n\n".join(p.strip() for p in notes_parts) + "\n"

        # Bước 3: Kiểm toán chéo tự động (Deterministic + AI Cross-Audit)
        audit_status = "SKIPPED"
        audit_issues: list[str] = []
        if not args.no_audit:
            det = deterministic_audit_markdown(full_md)
            ai_aud = ai_cross_audit(client, budget, ticker, core_md, flash_chain)
            audit_status = ai_aud.get("status", "WARN")
            audit_issues = list(det["issues"]) + list(ai_aud.get("issues") or [])
            if det["balance_ok"] is False:
                audit_status = "FAIL"

            print(
                f"   🔍 Audit: {audit_status} | Bảng: {det['table_count']} | "
                f"Cân đối 270=440: {det['balance_ok']} | Vấn đề: {len(audit_issues)}"
            )

            # Tự động sửa bằng Pro nếu bản Flash bị FAIL!
            if audit_status == "FAIL" and not use_pro and not args.no_repair:
                print(f"   🛠️ Phát hiện lỗi nghiêm trọng trên Flash -> Tự động chạy lại Phần 0–4 bằng PRO...")
                repaired_core, repair_model, u_rep = call_gemini_with_files(
                    client, budget, ticker, "repair_core_pro", core_prompt, core_input_paths, pro_chain, max_output_tokens=32768
                )
                job_usd += u_rep["usd"]
                full_md = repaired_core.strip() + "\n\n---\n\n" + "\n\n".join(p.strip() for p in notes_parts) + "\n"
                det2 = deterministic_audit_markdown(full_md)
                audit_status = "FIXED" if det2["balance_ok"] is not False and det2["has_cdkt"] and det2["has_kqkd"] else "WARN"
                audit_issues = det2["issues"]
                print(f"   ✓ Sau sửa ({repair_model}): {audit_status} | ${u_rep['usd']:.4f}")

        # Bước 4: Lưu song song 2 nơi (ket_qua_trich_xuat + content/bctc/...)
        job["out_path"].parent.mkdir(parents=True, exist_ok=True)
        job["out_path"].write_text(full_md, encoding="utf-8")
        mirrored_str = ""
        if job["mirror_path"]:
            job["mirror_path"].parent.mkdir(parents=True, exist_ok=True)
            job["mirror_path"].write_text(full_md, encoding="utf-8")
            mirrored_str = str(job["mirror_path"])

        # Bước 5: Tạo Phiếu Tóm Tắt Biến Động (Diff Sheet) cho Gemini Chat
        diff_path = None
        if not args.no_diff and scope in ("HN", "all"):
            try:
                diff_path = generate_diff_sheet(client, budget, ticker, target_subdir, full_md, flash_chain)
                print(f"   ⚡ Đã tạo Diff Sheet cho Gemini Chat: {diff_path.name}")
            except BudgetExceededError:
                raise
            except Exception as exc:
                print(f"   ⚠ Không tạo được Diff Sheet cho {ticker}: {exc}")

        # Bước 6: Di chuyển PDF gốc vào da_hoan_thanh (nếu không truyền --keep-pdf)
        moved_count = 0
        if not args.keep_pdf:
            DEFAULT_PDF_DONE_DIR.mkdir(parents=True, exist_ok=True)
            for src_p in job["all_pdf_paths"]:
                if not src_p.exists():
                    continue
                dest_p = DEFAULT_PDF_DONE_DIR / src_p.name
                if dest_p.exists():
                    dest_p = DEFAULT_PDF_DONE_DIR / f"{src_p.stem}_{int(time.time())}{src_p.suffix}"
                try:
                    shutil.move(str(src_p), str(dest_p))
                    moved_count += 1
                except Exception:
                    pass

    elapsed = round(time.time() - start_ts, 1)
    size_kb = round(job["out_path"].stat().st_size / 1024.0, 1)
    print(
        f"   ✅ XONG {ticker} ({size_kb} KB | {elapsed}s | ~${job_usd:.4f} | Audit: {audit_status}) "
        f"→ {job['out_path'].name}"
    )
    return {
        "ticker": ticker,
        "scope": scope,
        "out_path": str(job["out_path"]),
        "mirror_path": mirrored_str,
        "diff_path": str(diff_path) if diff_path else None,
        "size_kb": size_kb,
        "audit_status": audit_status,
        "audit_issues": audit_issues,
        "usd": round(job_usd, 6),
        "elapsed_sec": elapsed,
        "moved_pdfs": moved_count,
    }


def run_diff_only(args: argparse.Namespace, client: genai.Client, budget: BudgetGuard, flash_chain: list[str]) -> int:
    tickers = [t.strip().upper() for t in re.split(r"[\s,;]+", args.ticker or "") if t.strip()]
    if not tickers:
        print("❌ Cần truyền --ticker VNM (hoặc nhiều mã cách nhau bởi dấu phẩy) khi dùng --diff-only.")
        return 1
    content_dir = resolve_content_mirror_dir(args.target)
    if not content_dir or not content_dir.exists():
        print(f"❌ Không tìm thấy thư mục {content_dir}")
        return 1

    for sym in tickers:
        cands = sorted(content_dir.glob(f"{sym}_*.md"))
        hn = [c for c in cands if "_hn" in c.name.lower()]
        chosen = hn[0] if hn else (cands[0] if cands else None)
        if not chosen:
            print(f"⚠ Không tìm thấy file .md của {sym} trong {content_dir}")
            continue
        md_text = chosen.read_text(encoding="utf-8", errors="ignore")
        diff_p = generate_diff_sheet(client, budget, sym, args.target, md_text, flash_chain)
        print(f"✅ Đã tạo Diff Sheet cho {sym}: {diff_p}")
    budget.print_summary()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Pipeline Paid Gemini API: PDF BCTC -> Markdown + Auto-Audit + Diff Sheet + Budget Guard"
    )
    parser.add_argument("--budget", action="store_true", help="Chỉ xem tình hình chi tiêu USD hiện tại và thoát")
    parser.add_argument("--dry-run", action="store_true", help="Quét PDF, kiểm tra scan/text & ước tính chi phí ($0.00)")
    parser.add_argument("--profile", choices=["credit300", "monthly10"], default="credit300", help="Chọn gói ngân sách (mặc định: credit300)")
    parser.add_argument("--target", default="Quy_4_2026", help="Thư mục kỳ đích (VD: Quy_4_2026, BCTC_2026, AGM_2027)")
    parser.add_argument("--input-dir", default=str(DEFAULT_PDF_BASE_DIR), help="Thư mục chứa file PDF nguồn")
    parser.add_argument("--source-subdir", default="", help="Thư mục con trong input-dir (nếu có)")
    parser.add_argument("--ticker", default="", help="Chỉ xử lý 1 hoặc nhiều mã (VD: VNM hoặc VNM,FPT,GMD)")
    parser.add_argument("--workers", type=int, default=2, help="Số mã chạy song song (mặc định: 2, tối đa: 6)")
    parser.add_argument("--max-total-usd", type=float, default=None, help="Khóa trần tổng gói USD (mặc định: 280 cho credit300, 9 cho monthly10)")
    parser.add_argument("--max-run-usd", type=float, default=None, help="Khóa trần cho riêng phiên chạy này (mặc định: 15 USD)")
    parser.add_argument("--force-pro", action="store_true", help="Ép dùng Gemini Pro cho toàn bộ file")
    parser.add_argument("--force-flash", action="store_true", help="Ép dùng Gemini Flash kể cả bản scan")
    parser.add_argument("--overwrite", action="store_true", help="Ghi đè kể cả mã đã có file .md")
    parser.add_argument("--keep-pdf", action="store_true", help="Giữ nguyên PDF ở thư mục nguồn, không chuyển vào da_hoan_thanh")
    parser.add_argument("--no-audit", action="store_true", help="Bỏ qua bước kiểm toán chéo tự động")
    parser.add_argument("--no-repair", action="store_true", help="Không tự chạy lại bằng Pro khi Audit báo FAIL")
    parser.add_argument("--no-diff", action="store_true", help="Bỏ qua bước tạo Phiếu Tóm Tắt Biến Động cho Gemini Chat")
    parser.add_argument("--diff-only", action="store_true", help="Chỉ tạo Phiếu Tóm Tắt Biến Động từ file .md đã có")
    parser.add_argument("--sync-r2", action="store_true", help="Tự chạy node scripts/sync-to-r2.mjs sau khi hoàn tất")

    args = parser.parse_args()
    budget = BudgetGuard(profile=args.profile, max_total_usd=args.max_total_usd, max_run_usd=args.max_run_usd)

    if args.budget:
        budget.print_summary()
        return 0

    flash_chain, pro_chain = get_model_chains()
    input_dir = Path(args.input_dir)
    if args.source_subdir:
        input_dir = input_dir / args.source_subdir

    filter_tickers = {t.strip().upper() for t in re.split(r"[\s,;]+", args.ticker or "") if t.strip()} or None

    if args.diff_only:
        api_key, key_env = resolve_api_key(args.profile)
        if not api_key:
            print(f"❌ Thiếu API key! Hãy thêm {key_env}=... vào file .env.local")
            return 1
        client = genai.Client(api_key=api_key, http_options={"timeout": 200000})
        return run_diff_only(args, client, budget, flash_chain)

    jobs = scan_pdf_jobs(input_dir, args.target, filter_tickers=filter_tickers, overwrite=args.overwrite)
    print("=" * 72)
    print(f"🚀 BCTC PAID API PIPELINE | Gói: {args.profile} | Kỳ đích: {args.target}")
    print(f"📂 Thư mục PDF: {input_dir}")
    print(f"🤖 Flash chain: {flash_chain[0]} | Pro chain: {pro_chain[0]}")
    print(f"📋 Tìm thấy {len(jobs)} gói PDF cần xử lý.")
    print("=" * 72)

    if not jobs:
        print("ℹ️ Không có file PDF mới nào cần xử lý (dùng --overwrite nếu muốn chạy lại mã đã có .md).")
        budget.print_summary()
        return 0

    if args.dry_run:
        est_total = 0.0
        for j in jobs:
            use_pro = bool(args.force_pro or (j["has_scan"] and not args.force_flash))
            # Ước tính thô theo số trang & model
            per_page_est = 0.012 if use_pro else 0.0028
            est_usd = round(max(0.03, j["total_pages"] * per_page_est) + (0.02 if not args.no_diff else 0.0), 3)
            est_total += est_usd
            scan_tag = "SCAN → PRO" if use_pro else "TEXT → FLASH"
            exp_tag = f" + {len(j['exp_pdfs'])} giải trình" if j["exp_pdfs"] else ""
            print(f"  • {j['ticker']} ({j['scope']}): {j['total_pages']} trang{exp_tag} | {scan_tag} | Ước tính ~${est_usd:.3f} → {j['out_name']}")
        print("-" * 72)
        print(f"💡 Tổng chi phí ước tính (DRY-RUN, chưa gọi API): ~${est_total:.2f}")
        budget.print_summary()
        return 0

    api_key, key_env = resolve_api_key(args.profile)
    if not api_key:
        print(f"❌ Thiếu API key! Hãy thêm {key_env}=... vào file .env.local (tuyệt đối không ghi key vào code).")
        return 1

    print(f"🔑 Đã nạp API key an toàn từ biến môi trường: {key_env} (trần phiên: ${budget.max_run_usd:.2f}, trần gói: ${budget.max_total_usd:.2f})")
    client = genai.Client(api_key=api_key, http_options={"timeout": 220000})

    workers = max(1, min(6, int(args.workers or 2)))
    results = []
    errors = []

    if workers == 1 or len(jobs) == 1:
        for job in jobs:
            try:
                results.append(process_single_job(job, client, budget, flash_chain, pro_chain, args))
            except BudgetExceededError as be:
                print(f"\n🛑 {be}")
                errors.append({"ticker": job["ticker"], "error": str(be)})
                break
            except Exception as exc:
                print(f"❌ Lỗi xử lý {job['ticker']}: {exc}")
                errors.append({"ticker": job["ticker"], "error": str(exc)})
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
            future_map = {
                ex.submit(process_single_job, job, client, budget, flash_chain, pro_chain, args): job
                for job in jobs
            }
            for fut in concurrent.futures.as_completed(future_map):
                job = future_map[fut]
                try:
                    results.append(fut.result())
                except BudgetExceededError as be:
                    print(f"\n🛑 {be}")
                    errors.append({"ticker": job["ticker"], "error": str(be)})
                    for pending_f in future_map:
                        pending_f.cancel()
                    break
                except Exception as exc:
                    print(f"❌ Lỗi xử lý {job['ticker']}: {exc}")
                    errors.append({"ticker": job["ticker"], "error": str(exc)})

    print("\n" + "=" * 72)
    print(f"🏁 HOÀN TẤT: {len(results)} thành công | {len(errors)} lỗi")
    for r in results:
        print(f"  ✅ {r['ticker']} ({r['scope']}): {r['size_kb']} KB | Audit={r['audit_status']} | ${r['usd']:.4f}")
    for e in errors:
        print(f"  ❌ {e['ticker']}: {e['error']}")
    budget.print_summary()

    if args.sync_r2 and results:
        print("☁️ Đang đồng bộ các file .md mới lên Cloudflare R2...")
        subprocess.run(["node", str(ROOT_DIR / "scripts" / "sync-to-r2.mjs")], cwd=str(ROOT_DIR), check=False)

    return 0 if not errors else 2


if __name__ == "__main__":
    raise SystemExit(main())
