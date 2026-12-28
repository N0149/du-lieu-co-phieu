# GEMINI_CONTEXT.md — Ngữ cảnh đồng bộ dự án

> **Mục đích**: Tài liệu tham chiếu toàn diện nhất để **Gemini Web Chat** và mọi AI agent nắm bắt chính xác 100% hiện trạng kiến trúc, tính năng, dữ liệu, bảo mật, mô hình kinh doanh Freemium/VIP, MCP Server và danh mục trang của dự án **Dữ Liệu Đầu Tư (`dulieudautu.com` / `dulieucophieu.com`)**.
>
> **Quy tắc cập nhật (theo `AGENTS.md`)**: **KHÔNG tự động cập nhật/đồng bộ/nhắc tới file này** sau mỗi lần sửa code — **CHỈ cập nhật khi người dùng yêu cầu đích danh** (vd: "cập nhật GEMINI_CONTEXT.md", "đồng bộ ngữ cảnh").

---

## 1. Tổng quan dự án

| Mục | Chi tiết |
|---|---|
| **Tên dự án** | Dữ Liệu Đầu Tư — Cổng Dữ Liệu, BCTC & Nghiên Cứu Chuyên Sâu Cổ Phiếu (`dulieudautu.com` / `dulieucophieu.com`) |
| **Sáng lập / Admin** | Nguyễn Trung Nhật · Zalo **0983.627.018** · `trungnhat232@gmail.com` |
| **Hạ tầng triển khai** | Chạy trực tiếp trên **VPS** (ISR 3–15 phút tùy trang, script triển khai `Day_Len_Web_VPS.bat`, đọc RAM/đĩa nội bộ `0–5ms` hạn chế tối đa phụ thuộc API ngoài), kết hợp **Cloudflare R2 CDN** lưu trữ kho tài liệu lớn & **Supabase Auth/DB** |
| **Tech Stack** | Next.js **16.3.0** (App Router, Turbopack, dùng **`proxy.ts`** thay `middleware.ts`), React **19**, TypeScript **5.7.3**, Tailwind CSS **v4**, Node.js **>=22**, `pnpm@11.20.0`, Upstash Redis (`@upstash/redis`, `@upstash/ratelimit`), Supabase Auth/DB (`@supabase/ssr`, `@supabase/supabase-js`), `@modelcontextprotocol/sdk`, `@google/genai`, `recharts`, `lightweight-charts`, `isomorphic-dompurify` |
| **Kho lưu trữ Cloud CDN (R2)** | **Cloudflare R2** (`cdn.dulieudautu.com`, bucket `dulieudautu-data`, manifest `data/r2_content_manifest.json` gồm **4.666 files** cập nhật 26/12/2026) chứa Markdown **BCTC (1.284 files)**, **AGM ĐHĐCĐ (937 files)**, **BCTN (362 files)**, **Nghiên cứu AI (158 files)**, Charts & Valuation history |
| **MCP Server v3.0.0 (5 Tools)** | Endpoint `https://www.dulieudautu.com/mcp` (`/api/mcp`), chuẩn **OAuth 2.0 + PKCE S256** (RFC 8414, RFC 9728, RFC 7636). Gồm **5 công cụ**: `tra_cuu_ho_so_tai_chinh`, `so_sanh_co_phieu`, `du_lieu_thi_truong_va_vi_mo`, và **2 tool VIP hộp đen**: `cham_diem_co_phieu` (Tầng 1) + `tinh_diem_dinh_gia` (Tầng 2) |
| **Mô hình Freemium & Thanh toán** | Nguồn chân lý duy nhất: **`lib/entitlements.ts`** + trang bảng giá **`/nang-cap`**. 3 phân tầng người dùng (`guest`, `member`, `vip`) + `admin`. Thanh toán tự động qua **SePay / Casso Webhook** (`/api/payment/webhook`, TPBank `0000 4944 263`, cú pháp `nap <tên_tài_khoản>`): **1 tháng 95.000đ** · **6 tháng 495.000đ** · **1 năm 890.000đ** |
| **Kho Nghiên Cứu AI & Hộp đen chấm điểm** | `/nghien-cuu-ai` & `/nghien-cuu-ai/[slug]`: **158 báo cáo / 122 mã cổ phiếu**. Chấm điểm động hàng ngày theo thị giá (Benchmark: gửi tiết kiệm 10%/năm = 100 điểm). Có cả **Classic Black-Box Engine (V1 — 3 động cơ)** và **Black-Box Engine V3.0** chạy hoàn toàn phía server để bảo mật công thức |
| **Bộ tính năng mới nổi bật (T12/2026)** | **Hàng Hóa 52+ mặt hàng** (`/hang-hoa`), **Kết Quả Kinh Doanh & Radar Mùa BCTC** (`/ket-qua-kinh-doanh`), **So Sánh Cổ Phiếu 2–4 mã** (`/so-sanh`), **Bảng giá & Quyền lợi VIP** (`/nang-cap`), **Red Flag Scanner** (6 cờ rủi ro tự động), **Nowcast 4 ngành thực địa**, **Smart Money Radar 90 ngày**, **Giao dịch Khối ngoại & Thanh khoản 3 sàn**, **Sổ lệnh & Khớp lệnh EOD** |
| **Dữ liệu Giá & Sổ lệnh EOD** | **SSI iBoard** sync vào RAM/đĩa cục bộ (`data/ssi_live_quotes.json`, `longlive_manifest.json`, `longlive_indices.json`), kết hợp **24hMoney / Entrade 1D OHLCV** (live quote & lịch sử điểm). Sổ lệnh đóng cửa 3 bước giá & khớp lệnh chi tiết lưu tại `data/intraday_eod/{SYMBOL}.json` (`/api/stock/[symbol]/orderbook`) |
| **Bảo mật & Chống cào dữ liệu** | `proxy.ts` (Next.js 16 proxy), CSP & Security Headers chặt trong `next.config.mjs`, `lib/content-guard.ts` cắt toàn văn VIP/Member ở tầng server, endpoint `/api/stock/[symbol]/vip-meta` tách dữ liệu VIP khỏi HTML ISR công khai, quota tải tài liệu (**25 mã/24h** Member, **80 mã/24h** VIP) + Upstash Redis & Discord Alert |
| **Radar Tin Tức & Studio Tự Động** | **Unified Watchlist Radar** (`scripts/unified_news_radar.py`, đã chuyển lịch chạy từ GitHub Actions sang **VPS cron** + `/api/cron/watchlist-news`): hợp nhất 6 nguồn, khử trùng ngữ nghĩa 5 lớp, bắn Discord chuẩn smartwatch. **Gemini Scoring Studio** (`tools/gemini-scoring-studio/`) chạy local kèm Chrome Extension |

### Lệnh phát triển, Sync & Build
- `pnpm dev`: Chạy Next.js dev server.
- `pnpm run build`: Kiểm tra TypeScript & Turbopack build production.
- `pnpm run sync-r2`: Đồng bộ tài liệu mới lên Cloudflare R2 + cập nhật `content_manifest.json` (TTL tự làm mới 5 phút).
- `pnpm run sync-earnings:delta` / `sync-earnings:batch`: Cập nhật mùa BCTC & rebuild screener snapshot.
- `pnpm run sync-intraday-eod`: Chốt dữ liệu sổ lệnh & khớp lệnh EOD hàng ngày.
- `pnpm run sync-market-stats` / `sync-screener-snapshot` / `sync-local`: Đồng bộ thị trường, khối ngoại, quỹ mở, cảng biển, hàng hóa.
- `Day_Len_Web_VPS.bat`: Đẩy bản cập nhật lên web VPS.
- `Mo_Gemini_Scoring_Studio.bat`: Khởi động local server `http://localhost:3456`.

---

## 2. Kiến trúc hệ thống & Luồng dữ liệu

### 2.1 Sơ đồ kiến trúc tổng quan

```mermaid
flowchart TD
  subgraph Auth_VIP_Pay [1. Xác thực, Freemium & Thanh toán SePay]
    USER[Nhà đầu tư] --> AUTH[Google OAuth signInWithIdToken / Email]
    AUTH --> SB[(Supabase Auth & Watchlist DB)]
    SB --> ENT[lib/entitlements.ts + lib/content-guard.ts]
    ENT -->|Guest| T_GUEST[Tin tức, CBTT, 52+ Hàng hóa, Top 10 Bộ lọc, Red Flag & Radar]
    ENT -->|Member Free| T_MEM[Full Bộ lọc 1.567 mã, BCTC 16 năm, ĐHĐCĐ, BCTN, 73 Quỹ Mở, quota 25 mã/ngày, MCP 5 lượt/ngày]
    ENT -->|VIP Member| T_VIP[Full 158 báo cáo AI, P/E thực KTPL, DWT cảng, quota 80 mã/ngày, MCP 45 lượt/ngày + Hộp đen V1/V3]
    SEPAY[SePay / Casso - TPBank] -->|Webhook nap ten_tai_khoan| PAY_EP[/api/payment/webhook] --> SB
    ADMIN[/admin Quản trị] --> VIP_API[/api/admin/vip & vip-grant] --> SB
  end

  subgraph VPS_R2 [2. Hạ tầng VPS ISR + Cloudflare R2 CDN]
    LOCAL_MD[content/bctc, bctn, agm, nghien_cuu_ai] -->|pnpm run sync-r2| R2[(Cloudflare R2 - 4.666 files)]
    R2 -->|S3 Signed GET -> R2 Dev -> cdn.dulieudautu.com -> GitHub Raw| R2_CLIENT[lib/r2-client.ts]
    SSI[SSI iBoard Cron] -->|0-1ms RAM/Disk| QUOTE_STORE[ssi_live_quotes + intraday_eod]
  end

  subgraph MCP_v3 [3. Remote MCP Server v3.0.0 - 5 Tools]
    AI_CLIENTS[Gemini Web / Claude / ChatGPT / Grok] --> OAUTH[/.well-known/oauth-* & /oauth/* PKCE S256]
    OAUTH --> MCP_EP[/mcp & /api/mcp]
    MCP_EP --> T1[tra_cuu_ho_so_tai_chinh]
    MCP_EP --> T2[so_sanh_co_phieu]
    MCP_EP --> T3[du_lieu_thi_truong_va_vi_mo]
    MCP_EP --> T4[cham_diem_co_phieu - VIP Tầng 1]
    MCP_EP --> T5[tinh_diem_dinh_gia - VIP Tầng 2 Hộp đen]
    R2_CLIENT --> T1
  end

  subgraph Web_Signals [4. Tín hiệu 360° & Hub Chuyên Ngành]
    QUOTE_STORE --> PAGES[Trang chủ, /stock/symbol, /so-sanh, /ket-qua-kinh-doanh]
    R2_CLIENT --> PAGES
    SIG[Red Flag Scanner + Nowcast 4 ngành + Smart Money Radar] --> PAGES
    RADAR[unified_news_radar.py trên VPS cron] --> DISCORD[Discord Smartwatch Alerts]
  end
```

### 2.2 Remote MCP Server v3.0.0 (`lib/mcp/server.ts`, `lib/mcp/scoring-tools.ts`)
- Giao thức **Streamable HTTP** + **OAuth 2.0 PKCE S256** (RFC 8414, RFC 9728, RFC 7636).
- **5 công cụ chuyên biệt**:
  1. `tra_cuu_ho_so_tai_chinh`: Hồ sơ 360° cho 1 mã (giá live, P/E, P/E thực sau Quỹ KTPL, P/B, ROE, cổ tức, RNAV, Thuyết minh BCTC Q3/2026 & Bán niên, BCTN 2025/2026, AGM 2026, Nghiên cứu AI, 10 tin CBTT, giao dịch nội bộ, quỹ mở nắm giữ, tự động đính kèm dữ liệu ngành nếu là Cảng biển / XNK / Điện / Thủy sản).
  2. `so_sanh_co_phieu`: So sánh đối đầu 2–5 mã cổ phiếu.
  3. `du_lieu_thi_truong_va_vi_mo`: Tra cứu 8 lĩnh vực (`CANG_BIEN`, `XUAT_NHAP_KHAU`, `QUY_MO`, `NGANH_DIEN`, `THUY_SAN`, `VI_MO`, `HANG_HOA`, `SU_KIEN_THI_TRUONG`), hỗ trợ lọc sâu `timeFrame` (`monthly`/`quarterly`/`yearly`), `valueType` (`value`/`yoy`/`qoq`/`both`), `subMetric`, `periods` (1–30) để tiết kiệm token.
  4. `cham_diem_co_phieu` *(VIP — Tầng 1)*: Tra cứu kho **122 mã / 158 báo cáo** đã chấm sẵn, tự tính lại điểm động theo thị giá hôm nay, hỗ trợ so sánh 1–5 mã và thử nghiệm `customGScore` (0.00–1.20).
  5. `tinh_diem_dinh_gia` *(VIP — Tầng 2 Hộp đen)*: Chạy mô hình toán học hộp đen trên VPS cho bất kỳ mã nào chưa chấm sẵn (AI của khách đọc BCTC và truyền dữ liệu kế toán thô, server xử lý và chỉ trả bảng kết quả cuối cùng, **không lộ công thức**).
- **Hạn mức (`lib/entitlements.ts` & `lib/rate-limiter.ts`)**:
  - **Guest**: Không dùng MCP.
  - **Free Member**: **5 lượt/24h · 3 mã khác nhau/24h**.
  - **VIP Member**: **45 lượt/24h · 15 mã khác nhau/24h**.
  - **Admin (`trungnhat232@gmail.com`)**: Không giới hạn và tắt log Discord.

### 2.3 Bộ ba tín hiệu tự động trên trang `/stock/[symbol]` & Trang chủ
- **Red Flag Scanner (`lib/red-flag-scanner.ts` → `StockRedFlagScanner.tsx`)**: Quét tự động **6 cờ rủi ro cổ đông** từ BCTC, ý kiến kiểm toán & lịch sử cổ tức (phân biệt `non_financial`, `bank`, `securities`), trả về mức `safe / caution / danger` kèm chi tiết từng tiêu chí (`pass / warn / fail / neutral`).
- **Nowcast 4 Ngành Thực Địa (`lib/nowcast-service.ts` → `NowcastSectorStrip.tsx` & `StockNowcastCard.tsx`)**: Tín hiệu sớm trước mùa BCTC cho **Cảng biển** (`maritime`), **Ngành Điện** (`power`), **Thủy sản** (`seafood`), **Xuất nhập khẩu Hải quan** (`customs`) — hiển thị ngay trên trang chủ `/` và từng mã cổ phiếu liên quan.
- **Smart Money Radar 90 ngày (`lib/smart-money-radar.ts` → `StockSmartMoneyRadar.tsx`)**: Tổng hợp 3 trụ cột dòng tiền thông minh: (1) Thay đổi giá mục tiêu & khuyến nghị CTCK 90 ngày, (2) Vị thế nắm giữ của 73 quỹ mở, (3) Giao dịch nội bộ lãnh đạo (đăng ký & thực hiện).

### 2.4 Hộp đen chấm điểm Nghiên cứu AI (`lib/nghien-cuu-ai-classic-engine.ts`, `lib/nghien-cuu-ai-v3-engine.ts`)
- Chạy **100% phía server (VPS)** để bảo vệ sở hữu trí tuệ — không bao giờ trả công thức nội bộ, trần P/E ngành hay mức chiết khấu ra client/AI.
- **Classic Black-Box Engine (V1 — 3 Động cơ Lãi kép)**: Dùng cho quy trình chuẩn hóa với phân nhóm `HIGH_GROWTH` / `SOLID_COMPOUNDER` / `LOW_IDLE_CASH`, SOTP chuẩn hóa, bảng nhạy G-Score.
- **Black-Box Engine V3.0**: Phân nhóm mô hình kinh doanh (`SUPER_GROWTH`, `QUALITY_GROWTH_DEFENSIVE`, `SLOW_GROWTH_DIVIDEND`, `CYCLICAL_TURNAROUND`), đánh giá quản trị `governanceTier` (`KNOCKOUT`, `WEAK_FLAWS`, `GOOD_AVERAGE`, `EXCELLENT`), xử lý `cashDragSeverity` (`NONE`, `MODERATE`, `SEVERE`), xuất 3 kịch bản (Cấp 1/2/3), `bearCaseFloorPriceK` và khuyến nghị tỷ trọng.
- **Điểm số cập nhật động hàng ngày** theo giá live (`lib/nghien-cuu-ai-live-prices.ts`: 24hMoney → Entrade 1D → local history) trên **158 báo cáo / 122 mã**.

### 2.5 Bảo mật tầng Server, `proxy.ts` & Cache ISR
- **Next.js 16 `proxy.ts`** (thay `middleware.ts`): Xử lý ngoại lệ cho `/mcp`, `/oauth/*`, `/.well-known/*`, `/api/payment/webhook`, `/api/cron/*`; chặn IP dính honeypot & scraper UA; bảo vệ `/api/*` theo Origin/Referer (`240 req/phút/IP`); tách bucket prefetch trên `/stock/*` (`300` prefetch / `90` truy cập thật req/phút/IP); rate limit trang web chung (`150 req/phút/IP`).
- **`next.config.mjs`**: Bổ sung **Content-Security-Policy (CSP)**, HSTS, `X-Frame-Options: SAMEORIGIN`, `X-Robots-Tag: noindex` cho `/api/*`, `staleTimes` (dynamic 5m / static 30m), `serverExternalPackages: ['node:sqlite', 'isomorphic-dompurify', 'jsdom']`.
- **Tách dữ liệu VIP khỏi HTML ISR công khai**: Trang `/stock/[symbol]` dùng `export const revalidate = 300` (không đọc `searchParams` ở server). Các thông số VIP (tỷ lệ trích Quỹ KTPL, điểm/giá mục tiêu báo cáo độc quyền Admin) được tải qua endpoint riêng **`/api/stock/[symbol]/vip-meta`** (check quyền server-side, `Cache-Control: private, no-store`, `Vary: Cookie, Authorization`).
- **Server-side Content Guard (`lib/content-guard.ts`)**: Cắt bỏ toàn văn/raw markdown BCTC, BCTN, AGM, Nghiên cứu AI nếu chưa đủ quyền; giới hạn quota tải tài liệu web (**25 mã/24h** Member, **80 mã/24h** VIP; Admin không giới hạn).

### 2.6 Mô hình Freemium & Thanh toán tự động (`lib/entitlements.ts`)
- **Bảng quyền lợi chuẩn hóa**:
  - **Khách (`guest`)**: Xem tin tức, CBTT 3 sàn, chỉ số thị trường, khối ngoại, vĩ mô, 19 ngành ICB, **52+ hàng hóa**, tổng quan cổ phiếu + sổ lệnh + Red Flag + Smart Money Radar, Top 10 mã Bộ lọc, xem trước BCTC/ngành/cảng biển.
  - **Thành viên miễn phí (`member`)**: Mở toàn bộ Bộ lọc 1.567 mã, đầy đủ BCTC 16 năm + thuyết minh + ĐHĐCĐ + BCTN + kế hoạch KD (quota 25 mã/ngày), ngành Điện, Thủy sản, XNK, 73 Quỹ mở, kho báo cáo CTCK, Watchlist đồng bộ đa thiết bị, xuất Excel/CSV, MCP 5 lượt/3 mã mỗi ngày.
  - **Hội viên VIP (`vip`)**: Toàn văn 158 báo cáo Nghiên cứu AI & định giá RNAV, chỉ số P/E thực tế sau Quỹ KTPL & tỷ lệ trích ngoài cổ đông, báo cáo độc quyền Admin & điểm 360°, tình báo Cảng biển chi tiết (chuỗi DWT, từng cầu bến, 100+ lượt tàu), quota tài liệu 80 mã/ngày, MCP 45 lượt/15 mã mỗi ngày + hộp đen chấm điểm V1/V3.0.
- **Gói giá VIP** (TPBank `0000 4944 263` · `NGUYEN TRUNG NHAT` · cú pháp `nap <tên_tài_khoản>`):
  - **1 Tháng**: `95.000 đ` (30 ngày)
  - **6 Tháng** *(Phổ biến nhất, tiết kiệm 13%)*: `495.000 đ` (180 ngày)
  - **1 Năm** *(Tiết kiệm 22%)*: `890.000 đ` (365 ngày)

---

## 3. Danh mục Trang, API Routes & Công cụ

### 3.1 Pages (`app/`)

| Route | Loại / Cache | Mô tả hiện trạng |
|---|---|---|
| `/` | Server (ISR 5m) | **Trang chủ**: `HomeMarketTickerStrip` (chỉ số thị trường) + `FeaturedHighlightsStrip` + `NowcastSectorStrip` (4 ngành thực địa) + `NewsDashboard` (CBTT 3 sàn mặc định, Tin tức, Giao dịch nội bộ). Có JSON-LD SEO. |
| `/tin-tuc` | Server (ISR) | **Tin Tức & Sự Kiện**: Tab CBTT 3 sàn, Tin tức từ 7 báo tài chính (chu kỳ 10 phút), Giao dịch nội bộ (Stockbiz), Cảnh báo BCTC, Watchlist 7/14/30 ngày. |
| `/ket-qua-kinh-doanh` | Server (ISR 3m) | **Kết Quả Kinh Doanh & Radar Mùa BCTC** *(Mới)*: Bảng theo dõi toàn thị trường (HOSE/HNX/UPCOM) theo quý & năm — DT, lãi ròng, tăng trưởng YoY/QoQ, % hoàn thành kế hoạch năm, sức mạnh giá SMG & link BCTC gốc. SSR nhúng 100 dòng đầu rồi client hydrate phần còn lại. |
| `/stock/[symbol]` | Server (ISR 5m) | **Chi Tiết Cổ Phiếu 360°**: Header giá realtime & KPI (`StockEvaluationHeader`), **Red Flag Scanner**, **Nowcast ngành**, **Smart Money Radar**, và các tab: **Tổng Quan & Hồ Sơ** (`overview` gồm Đồ thị & Sổ lệnh EOD, Tín hiệu & Rủi ro, Tài chính nhanh, Định giá P/E·P/B, Khuyến nghị & Nội bộ, Hồ sơ & Cổ đông), **BCTC** (`financials`), **GD Nội Bộ & Cổ Tức** (`dividends`), **Bài Viết & Sự Kiện** (`articles`), **Cộng Đồng** (`community`), **Báo Cáo Phân Tích** (`reports`), **ĐHĐCĐ** (`agm`), **BCTC Đầy Đủ & Chi Tiết** (`bctc`), **Báo Cáo Thường Niên** (`bctn`). Có dynamic `opengraph-image.tsx`. |
| `/so-sanh` | Server (dynamic) | **So Sánh Cổ Phiếu (2–4 Mã)** *(Mới)*: Hiệu suất giá tương đối so với VN-Index (3m/6m/1y/3y/5y), biểu đồ Radar 5 trục, xu hướng BCTC theo năm/quý, P/E thực sau Quỹ KTPL, ROE, tăng trưởng & cổ tức. |
| `/hang-hoa` | Server (ISR 15m) | **Bảng Giá 52+ Hàng Hóa Thế Giới** *(Mới)*: Dầu Brent, Thép HRC, Than cốc, Quặng sắt, Urea, NaOH, PVC/PP, Cotton, Polyester, PTA, Sữa, Dầu cọ, Heo hơi, Cao su, WCI/BDI... gắn trực tiếp cổ phiếu hưởng lợi/áp lực + modal tương quan (`CommodityCorrelationModal`). |
| `/thi-truong` | Server (ISR 15m) | **Thị Trường, Khối Ngoại & CTCK**: VN-Index & thanh khoản 60 phiên (`VnMarketLiquidityStrip`), **Mua bán ròng Khối ngoại 3 sàn** (`ForeignFlowSection`, top mua/bán, room ngoại), thế giới/tỷ giá/vàng SJC, P/E–P/B VN-Index, báo cáo thị trường & dư nợ Margin 41 CTCK. |
| `/vi-mo` | Server (dynamic) | **Kinh Tế Vĩ Mô Việt Nam**: GDP, M2, Tín dụng, Đầu tư toàn xã hội, NSNN, PMI, IIP, CPI, XNK. |
| `/nganh` | Server | **Bản Đồ Ngành ICB**: Phân loại 19 ngành cấp 2 & cấp 1 ICB (vốn hóa, định giá, lợi nhuận, loại trừ mã nhiễu). |
| `/bo-loc` | Server | **Bộ Lọc Cổ Phiếu**: Sàng lọc **1.567 mã** (Guest: top 10, Member/VIP: full) theo P/E, P/E thực KTPL, P/B, ROE, biên LN, tăng trưởng, nợ vay, dòng tiền, tín hiệu kỹ thuật, tiêu chí tùy chỉnh & lưu bộ lọc. |
| `/tra-cuu` | Server | **Tra Cứu Thị Trường & Chỉ Số**: `LongLiveStockExplorer`. |
| `/nghien-cuu-ai` & `/[slug]` | Server (dynamic) | **Nghiên Cứu Chuyên Sâu AI**: **158 báo cáo / 122 mã**, điểm định giá lãi kép cập nhật hàng ngày, sparkline 95 phiên, Hộp đen V1/V3.0. |
| `/nganh-dien` | Server (dynamic) | **Hub Ngành Điện NSMO & EAV**: Giám sát cổ phiếu điện, giá SMP 48 chu kỳ, hồ thủy điện & KQKD/dự báo. |
| `/thuy-san` | Server | **Hub Thủy Sản & VASEP**: Dữ liệu VASEP, hải quan, giá nguyên liệu hàng tuần & so sánh 12–14 cổ phiếu thủy sản. |
| `/cang-bien` + subpages | Server | **Hub Cảng Biển & Vận Tải Biển**: 16 cảng vụ, 13 cổ phiếu cảng, 1.400+ nhật ký tàu gần nhất (`/cang/[ticker]`, `/cang-bien/co-phieu/[ticker]`, `/cang-bien/tau`, `/cang-bien/cuoc-van-tai`, `/cang-bien/nguon-du-lieu`). |
| `/xuat-nhap-khau` | Server | **Xuất Nhập Khẩu Hải Quan (2020–2026)**: Cán cân thương mại, ma trận 2.500+ dòng mặt hàng & hồ sơ XNK gắn theo mã cổ phiếu. |
| `/quy-mo` | Server (dynamic) | **Quỹ Đầu Tư Mở**: Danh mục, NAV, top cổ phiếu nắm giữ & hiệu suất **73 quỹ mở** (yêu cầu `member`). |
| `/bao-cao` & `/[slug]` | Client / Server | **Kho Báo Cáo Phân Tích**: **1.475** báo cáo doanh nghiệp CTCK, **489** báo cáo ngành, **195** báo cáo chuyên sâu độc quyền (`reports-snapshot.json`) + `DriveDocViewer`. |
| `/danh-muc` | Server | **Danh Mục Theo Dõi (Watchlist)**: Đồng bộ Supabase RLS đa thiết bị, bảng compact, Bulk Import. |
| `/ket-noi-mcp` | Client | **Hướng Dẫn Kết Nối MCP**: Cấu hình `https://www.dulieudautu.com/mcp` cho Gemini Web, Claude, ChatGPT, Grok. |
| `/nang-cap` | Server | **Bảng Giá & Quyền Lợi VIP** *(Mới)*: Ma trận so sánh 3 tầng (`guest / member / vip`), thông tin chuyển khoản TPBank & QR tự động. |
| `/admin` | Client | **Trang Quản Trị Admin**: Tổng quan user & traffic, xem Watchlist user, kích hoạt/thu hồi VIP tức thì, test Discord alerts. |
| `/chinh-sach-bao-mat`, `/dieu-khoan`, `/lien-he` | Server | Các trang pháp lý & liên hệ. |
| *Tiện ích hệ thống* | App Router | `error.tsx`, `global-error.tsx`, `not-found.tsx`, `manifest.ts` (PWA manifest + shortcuts), `opengraph-image.tsx`, `robots.ts`, `sitemap.ts`. |

*(Ghi chú: Đã **loại bỏ** các route/tính năng cũ không còn dùng: `/dau-thau`, `/api/ai-chat`, `/api/news/china`, `/api/reports/[id]/audio`, `/api/stock/[symbol]/ai-bundle`.)*

### 3.2 Key API Routes (`app/api/`)

| Nhóm | Endpoints |
|---|---|
| **MCP & OAuth 2.0** | `/mcp`, `/api/mcp`, `/oauth/authorize`, `/oauth/register`, `/oauth/token`, `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource(/[...path])` |
| **Auth & Thanh toán** | `/auth/callback`, `/auth/google`, `/auth/google/callback`, `/api/auth/session`, `/api/payment/webhook` (SePay/Casso), `/api/payment/status` |
| **Admin & Cron** | `/api/admin/overview`, `/api/admin/vip`, `/api/admin/vip-grant`, `/api/admin/user-watchlist`, `/api/admin/test-discord`, `/api/analytics/track`, `/api/cron/watchlist-news` |
| **Cổ phiếu & So sánh** | `/api/stock/[symbol]`, `.../live-quote`, **`.../orderbook`** *(mới)*, **`.../vip-meta`** *(mới)*, `.../prices`, `.../profile`, `.../ratios`, `.../segments`, `.../consensus`, `.../insider`, `.../valuation-eps`, `.../valuation-history`, `.../bctc`, `.../bctn`, `.../agm`, `.../articles`, `.../community`, `/api/financials/[symbol]`, `/api/business-plan/[symbol]`, **`/api/compare`** *(mới)*, `/api/peers`, `/api/stocks/lite`, `/api/screener/stocks` |
| **Mùa BCTC, Hàng hóa & Thị trường** | **`/api/ket-qua-kinh-doanh`** *(mới)*, **`/api/commodities`** *(mới)*, **`/api/market/foreign-flow`** *(mới)*, `/api/market/commodity-history`, `/api/market/ctck`, `/api/market/pe-pb`, `/api/market/reports`, `/api/market/world`, **`/api/industry/meta`** *(mới)*, `/api/macro/[slug]` |
| **Ngành, Báo cáo & Tin tức** | **`/api/maritime/port-calls`** *(mới)*, **`/api/maritime/vessels`** *(mới)*, `/api/nganh-dien`, **`/api/thuy-san`** *(mới)*, `/api/funds`, `/api/customs-trade`, `/api/customs-trade/profile`, `/api/nghien-cuu-ai`, `/api/nghien-cuu-ai/[slug]`, `/api/disclosures`, `/api/news`, `/api/news/insider-actions`, `/api/tin-tuc`, `/api/watchlist/feed`, `/api/bctc-alerts`, `/api/reports`, `/api/reports/company/[symbol]`, `/api/reports/industry`, `/api/reports/[id]/content`, `/api/analyst-reports`, `/api/articles/*`, `/api/community/*`, `/api/sync-market-data`, `/api/sync-funds`, `/api/security/trap` |

### 3.3 Thống kê dữ liệu thực tế (kiểm chứng 2026-12-27)
- **Bộ lọc cổ phiếu (`screener_stocks_snapshot.json`)**: **1.567 mã**
- **Cloudflare R2 Manifest (`r2_content_manifest.json`)**: **4.666 files** (`content/bctc`: **1.284**, `content/agm`: **937**, `content/bctn`: **362**, `content/nghien_cuu_ai`: **158**)
- **Kho Nghiên cứu AI (`nghien_cuu_ai_snapshot.json`)**: **158 báo cáo / 122 mã cổ phiếu**
- **Hàng hóa thế giới (`commodities_snapshot.json`)**: **52 mặt hàng** (cập nhật 26/12/2026)
- **Khối ngoại & Thanh khoản (`foreign_flow_snapshot.json`)**: **60 phiên thanh khoản**, dữ liệu đến 25/12/2026
- **Báo cáo phân tích**: **1.475** báo cáo doanh nghiệp CTCK · **489** báo cáo ngành · **195** báo cáo chuyên sâu (`reports-snapshot.json`)
- **Quỹ mở (`funds_snapshot.json`)**: **73 quỹ**
- **Cảng biển (`maritime/dashboard_summary.json`)**: **16 cảng vụ · 13 cổ phiếu cảng · 1.400 nhật ký tàu gần nhất** (cập nhật 27/12/2026)
- **Công bố thông tin snapshot (`disclosures_snapshot.json`)**: **500 bản ghi gần nhất**

---

## 4. Công cụ nội bộ & Tự động hóa

- **`tools/gemini-scoring-studio/`**: Studio local (`http://localhost:3456`) gồm `server.mjs`, `studio.html`, `scoring_parser.mjs`, `md_to_docx.py` và **Chrome Extension** (`chrome-extension/`) gom bundle tài liệu, điều phối hàng đợi chấm điểm song song trên Gemini Web, lưu `.md` + `.docx` vào Google Drive và đẩy lên R2/web.
- **`scripts/unified_news_radar.py`**: Radar 6 nguồn bám sát Watchlist động Supabase, khử trùng ngữ nghĩa 5 lớp, báo Discord chuẩn smartwatch (đã chuyển lịch chạy từ GitHub Actions sang **VPS cron** từ 17/12/2026, commit `61c5212`).
- **`scripts/sync-to-r2.mjs`**: Đồng bộ Markdown/JSON lên Cloudflare R2, chỉ upload file mới/đổi MD5.
- **Scripts mới khác**: `sync-earnings-smart.mjs`, `sync-intraday-eod.mjs`, `sync-screener-snapshot.mjs`, `sync-market-stats.mjs`, `Day_Len_Web_VPS.bat`.
- **GitHub Actions (`.github/workflows/`)**: `auto-refresh-drive.yml`, `bctc_cloud_monitor.yml`, `cbtt_cloud_monitor.yml`, `sync-analyst-reports.yml`, `sync-maritime.yml`, `sync-market-data.yml`, `unified_news_radar.yml`, `watchlist_news_discord.yml`.

---

## 5. Nhật ký thay đổi kỹ thuật (Changelog)

> Ghi theo thứ tự mới → cũ. **Quy tắc (2026-08-15)**: chỉ cập nhật khi người dùng yêu cầu đích danh — thêm dòng mới vào đầu danh sách này.

| Timestamp | File(s) sửa | Nội dung thay đổi |
|---|---|---|
| 2026-12-27 | `GEMINI_CONTEXT.md` | **Đồng bộ toàn diện ngữ cảnh dự án (theo yêu cầu đích danh của người dùng để hỏi đáp trên Gemini Web Chat)**: Cập nhật kiến trúc VPS + `proxy.ts` + CSP, **MCP v3.0.0 với 5 tools** (thêm 2 tool VIP hộp đen `cham_diem_co_phieu` & `tinh_diem_dinh_gia`), **Freemium single source of truth (`lib/entitlements.ts`) & trang `/nang-cap`**, các trang mới (`/hang-hoa` 52+ hàng hóa, `/ket-qua-kinh-doanh` radar mùa BCTC, `/so-sanh` 2–4 mã), bộ 3 tín hiệu (**Red Flag Scanner**, **Nowcast 4 ngành**, **Smart Money Radar**), **Khối ngoại & Thanh khoản**, **Sổ lệnh & Khớp lệnh EOD**, `/api/stock/[symbol]/vip-meta` tách dữ liệu VIP khỏi ISR HTML, **Classic & V3.0 Black-Box Scoring Engines**, PWA `manifest.ts`/OG images/error boundaries, chuyển Watchlist Radar sang VPS cron, và cập nhật số liệu thực tế mới nhất (4.666 R2 files, 158 báo cáo AI / 122 mã, 1.284 BCTC, 1.475 báo cáo DN, 489 báo cáo ngành, 195 báo cáo chuyên sâu, 1.400 nhật ký tàu). |
| 2026-12-21 → 2026-12-27 | `app/hang-hoa/**` · `app/ket-qua-kinh-doanh/**` · `app/so-sanh/**` · `app/nang-cap/**` · `lib/entitlements.ts` · `lib/foreign-flow-service.ts` · `lib/intraday-eod-service.ts` · `proxy.ts` | **Đợt nâng cấp lớn cuối T12/2026 & tối ưu VPS**: Triển khai `/hang-hoa` (52 hàng hóa), `/ket-qua-kinh-doanh` (radar mùa BCTC SSR 100 dòng), `/so-sanh` (2–4 mã + Radar 5 trục), `/nang-cap` + `lib/entitlements.ts`, `ForeignFlowSection` + `VnMarketLiquidityStrip`, Sổ lệnh & Khớp lệnh EOD (`/api/stock/[symbol]/orderbook`), tối ưu tốc độ snapshot bộ lọc (`0d19c79`), sửa module server & live-price (`072fd92`), đồng bộ dữ liệu cảng biển/báo cáo/giá AI đến 27/12/2026 (`686d62a`, `2e92104`, `9a3cbef`). |
| 2026-12-14 → 2026-12-20 | `lib/mcp/server.ts` · `lib/mcp/scoring-tools.ts` · `lib/nghien-cuu-ai-classic-engine.ts` · `lib/nghien-cuu-ai-v3-engine.ts` · `components/home/NowcastSectorStrip.tsx` · `components/stock/StockRedFlagScanner.tsx` · `components/stock/StockSmartMoneyRadar.tsx` · `app/api/stock/[symbol]/vip-meta/route.ts` | **MCP v3.0.0 Hộp đen chấm điểm, Bộ 3 tín hiệu 360°, chuyển Radar sang VPS cron & mở rộng BCTC Q3/2026**: <br>1. Bổ sung 2 tool MCP VIP (`cham_diem_co_phieu`, `tinh_diem_dinh_gia`) + 2 engine hộp đen V1/V3.0 chạy server-side.<br>2. Tích hợp Red Flag Scanner, Nowcast 4 ngành & Smart Money Radar 90 ngày lên `/` và `/stock/[symbol]`.<br>3. Tách `/api/stock/[symbol]/vip-meta` để giữ ISR 5 phút mà không lộ thông tin VIP.<br>4. Sửa RSS Tin Nhanh CK & chu kỳ tin tức 10 phút chống spam VPS (`422ef0b`).<br>5. Chuyển 6-source Watchlist Radar từ GitHub Actions sang VPS cron (`61c5212`).<br>6. Bổ sung thêm 55 mã BCTC Q3/2026 & nâng kho AI lên 157→158 báo cáo (`4a09719`). |
| 2026-12-13 | `GEMINI_CONTEXT.md` | Đồng bộ toàn diện ngữ cảnh dự án (lần trước): R2 CDN (4.603 files), MCP 3 tools, AI Scoring V2.5 (151 báo cáo), SSI iBoard, `content-guard.ts`, SePay auto-VIP, Radar 6 nguồn hợp nhất. |
| 2026-12-02 → 2026-12-12 | `lib/r2-client.ts` · `lib/content-guard.ts` · `lib/ssi-market-sync.ts` · `app/api/payment/webhook/route.ts` · `scripts/unified_news_radar.py` | Chuyển kho tài liệu lên Cloudflare R2, bảo mật server-side `content-guard.ts`, đồng bộ giá SSI iBoard 0–1ms, thanh toán tự động SePay, hợp nhất Radar 6 nguồn & gỡ bỏ `/dau-thau`. |
| 2026-08-29 → 2026-11-30 | `app/mcp/**` · `app/cang-bien/**` · `app/nganh-dien/**` · `app/thuy-san/**` · `app/admin/**` · `app/danh-muc/**` | Xây dựng hệ sinh thái nền tảng: MCP & OAuth 2.0, Supabase Auth/Watchlist, Admin Analytics, Tình báo Cảng biển, Ngành Điện, Thủy sản, Thị trường, Ngành ICB & Bộ lọc cổ phiếu. |

---
*Cập nhật lần cuối: 2026-12-27 · Người duy trì: Nguyễn Trung Nhật (`trungnhat232@gmail.com`)*
