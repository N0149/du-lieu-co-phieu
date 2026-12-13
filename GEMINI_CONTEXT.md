# GEMINI_CONTEXT.md — Ngữ cảnh đồng bộ dự án

> **Mục đích**: Tài liệu tham chiếu toàn diện nhất để mọi AI agent và đặc biệt là **Gemini Web Chat** nắm bắt 100% hiện trạng kiến trúc, tính năng, dữ liệu, bảo mật, luồng vận hành và danh mục trang của dự án **Dữ Liệu Đầu Tư (`dulieudautu.com` / `dulieucophieu.com`)**.
>
> **Quy tắc cập nhật (theo `AGENTS.md`)**: **KHÔNG tự động cập nhật/đồng bộ/nhắc tới file này** sau mỗi lần sửa code — **CHỈ cập nhật khi người dùng yêu cầu đích danh** (vd: "cập nhật GEMINI_CONTEXT.md", "đồng bộ ngữ cảnh").

---

## 1. Tổng quan dự án

| Mục | Chi tiết |
|---|---|
| **Tên dự án** | Dữ Liệu Đầu Tư — Cổng Dữ Liệu, BCTC & Nghiên Cứu Chuyên Sâu Cổ Phiếu (`dulieudautu.com` / `dulieucophieu.com`) |
| **Sáng lập / Admin** | Nguyễn Trung Nhật · Zalo **0983.627.018** · `trungnhat232@gmail.com` |
| **Tech Stack** | Next.js **16.3.0** (App Router, Turbopack), React **19**, TypeScript **5.7.3**, Tailwind CSS **v4**, Node.js **22.x**, `pnpm@11.20.0`, Upstash Redis (`@upstash/redis`, `@upstash/ratelimit`), Supabase Auth/DB (`@supabase/ssr`, `@supabase/supabase-js`), `@modelcontextprotocol/sdk`, `@google/genai`, `recharts`, `lightweight-charts` |
| **Kho lưu trữ Cloud CDN (R2)** | **Cloudflare R2** (`cdn.dulieudautu.com`, bucket `dulieudautu-data`, manifest `data/r2_content_manifest.json` gồm **4.603 files**) chứa toàn bộ Markdown BCTC (1.229 files), BCTN (362 files), ĐHĐCĐ AGM (937 files), Nghiên cứu AI (151 files), Charts & Valuation history. Giúp bundle Vercel luôn gọn (<50MB) và cập nhật dữ liệu mới không cần redeploy |
| **MCP Server (AI Remote)** | Endpoint `https://www.dulieudautu.com/mcp` (và `/api/mcp`) tuân thủ OAuth 2.0 + PKCE S256 (RFC 8414, RFC 9728, RFC 7636). Tinh gọn còn **3 công cụ AI 360°**: `tra_cuu_ho_so_tai_chinh`, `so_sanh_co_phieu`, `du_lieu_thi_truong_va_vi_mo`. Kết nối trực tiếp với Google Gemini Web, Claude, ChatGPT, Grok, Cursor |
| **Phân quyền & Thanh toán VIP** | **Supabase Auth** (Google OAuth trực tiếp qua `signInWithIdToken` + Email) với 4 cấp: Khách vãng lai (`guest`), Thành viên miễn phí (`member`), Hội viên VIP (`vip`), Quản trị viên (`admin`). Tự động kích hoạt VIP tức thì qua **SePay / Casso Webhook** (`/api/payment/webhook`, cú pháp `nap <tên_tài_khoản>`, 3 gói: 1 tháng 95k / 6 tháng 495k / 1 năm 890k) hoặc Admin cấp tay tại `/admin` |
| **Kho Nghiên Cứu AI & Định Giá** | `/nghien-cuu-ai` & `/nghien-cuu-ai/[slug]`: **151 báo cáo phân tích chuyên sâu** kèm hệ thống tính điểm định giá lãi kép realtime theo thị giá hàng ngày (Benchmark: gửi tiết kiệm 10%/năm = 100 điểm). Hỗ trợ mô hình **V1 (3 động cơ)** và **V2 / V2.5 (5-Year Exit Value + Q&G Scorecard hạng A/B/C/F + Bear Floor)** |
| **Dữ liệu Giá Realtime & SSI iBoard** | Kiến trúc đa lớp tốc độ cao: Đồng bộ **SSI iBoard** vào RAM/đĩa nội bộ (`data/ssi_live_quotes.json`, `longlive_manifest.json`, `longlive_indices.json` — đọc 0–1ms không độ trễ API ngoài) kết hợp **24hMoney Live Quote** & **Entrade 1D OHLCV** (cache server + polling 60s) |
| **Hệ Thống Hub Chuyên Ngành** | **Ngành Điện NSMO & EAV** (`/nganh-dien`, 36 mã + 16 hồ thủy điện), **Tình Báo Cảng Biển** (`/cang-bien`, `/cang/[ticker]`, `/cang-bien/tau`, `/cang-bien/cuoc-van-tai` — 16 cảng vụ, 13 cổ phiếu cảng, 1.390+ nhật ký tàu), **Thủy Sản VASEP** (`/thuy-san`, 12 mã + giá nguyên liệu hàng tuần), **Xuất Nhập Khẩu Hải Quan 7 năm** (`/xuat-nhap-khau`, 2020–2026), **Quỹ Mở** (`/quy-mo`, 73 quỹ đầu tư), **Vĩ Mô** (`/vi-mo`), **Thị Trường** (`/thi-truong`), **Ngành ICB** (`/nganh`), **Bộ Lọc Cổ Phiếu** (`/bo-loc`, 1.567 mã) |
| **Bảo Mật Server-Side & Anti-Scraping** | `lib/content-guard.ts` cắt bỏ toàn văn VIP/Member ở tầng Server trước khi trả HTML/JSON (chống xem View Source/DevTools), giới hạn quota tải tài liệu theo tài khoản (**25 mã/24h** Free, **80 mã/24h** VIP) + Upstash Redis & Discord Alert. `middleware.ts` tách bucket prefetch (300 req/phút), chống cào `/stock/[symbol]` (90 req/phút), chặn Scraper UA & Honeypot |
| **Radar Tin Tức & Studio Tự Động** | **Unified Watchlist Radar** (`scripts/unified_news_radar.py` + `/api/cron/watchlist-news`): hợp nhất 6 nguồn (CafeF CBTT 3 sàn, 5 báo tài chính, Stockbiz nội bộ, Vietstock Gateway, FPTS EzIR, Website IR riêng), khử trùng ngữ nghĩa 5 lớp, báo Discord chuẩn smartwatch. **Gemini Scoring Studio** (`tools/gemini-scoring-studio/`) chạy local hỗ trợ gom bundle, chấm điểm song song trên Gemini Web qua Chrome Extension & đẩy 1-click lên R2/Vercel |

### Lệnh phát triển, Sync & Build
- `pnpm dev`: Chạy Next.js dev server.
- `pnpm run build`: Kiểm tra TypeScript & Turbopack build production.
- `pnpm run sync-r2`: Đồng bộ tài liệu mới lên Cloudflare R2 + cập nhật `content_manifest.json` (Web & MCP tự nhận file mới sau tối đa 5 phút TTL mà không cần redeploy Vercel).
- `pnpm run sync-local` / `sync-market-data`: Đồng bộ giá, BCTC, báo cáo, dữ liệu cảng biển, quỹ mở.
- `Mo_Gemini_Scoring_Studio.bat`: Khởi động local server `http://localhost:3456` phục vụ quy trình chấm điểm cổ phiếu trên Gemini Web.

---

## 2. Kiến trúc hệ thống & Luồng dữ liệu

### 2.1 Sơ đồ kiến trúc tổng quan

```mermaid
flowchart TD
  subgraph Auth_VIP_Pay [1. Xác thực, Phân tầng VIP & Thanh toán SePay]
    USER[Nhà đầu tư] --> AUTH[Google OAuth signInWithIdToken / Email]
    AUTH --> SB[(Supabase Auth & Watchlist DB)]
    SB --> GUARD[lib/content-guard.ts + AuthGate]
    GUARD -->|Guest| T_GUEST[Giá, Tin tức, CBTT, Bộ lọc cơ bản]
    GUARD -->|Free Member| T_MEM[Kế hoạch KD, Quỹ mở, ĐHĐCĐ/BCTN có quota 25 mã/ngày, MCP 5 lượt/ngày]
    GUARD -->|VIP Member| T_VIP[Full BCTC 34 quý, Nghiên cứu AI, DWT cảng, quota 80 mã/ngày, MCP 45 lượt/ngày]
    SEPAY[SePay / Casso Ngân hàng] -->|Webhook nap ten_tai_khoan| PAY_EP[/api/payment/webhook]
    PAY_EP --> SB
    ADMIN[/admin Quản trị] --> VIP_API[/api/admin/vip & vip-grant] --> SB
  end

  subgraph R2_CDN [2. Cloudflare R2 CDN & Fallback]
    LOCAL_MD[content/bctc, bctn, agm, nghien_cuu_ai] -->|pnpm run sync-r2| R2[(Cloudflare R2 Bucket + content_manifest.json)]
    R2 -->|1. S3 Signed GET| R2_CLIENT[lib/r2-client.ts]
    R2 -->|2. R2 Dev / cdn.dulieudautu.com| R2_CLIENT
    GH[GitHub Raw CDN] -->|3. Fallback| R2_CLIENT
  end

  subgraph MCP_AI [3. Remote MCP Server - OAuth 2.0 PKCE S256]
    GEMINI[Gemini Web / Claude / ChatGPT / Grok] --> OAUTH[/.well-known/oauth-* & /oauth/*]
    OAUTH --> MCP_EP[/mcp & /api/mcp]
    MCP_EP --> TOOL1[tra_cuu_ho_so_tai_chinh]
    MCP_EP --> TOOL2[so_sanh_co_phieu]
    MCP_EP --> TOOL3[du_lieu_thi_truong_va_vi_mo]
    R2_CLIENT --> TOOL1
  end

  subgraph Market_Hubs [4. Giá Realtime & Hub Chuyên Ngành]
    SSI[SSI iBoard Cron] -->|0-1ms RAM/Disk| QUOTE_STORE[ssi_live_quotes & longlive_manifest]
    MONEY24[24hMoney + Entrade 1D] --> AI_SCORE[Nghiên cứu AI V1 / V2.5 Scoring]
    R2_CLIENT --> PAGE_STOCK[/stock/symbol & /nghien-cuu-ai]
    QUOTE_STORE --> PAGE_STOCK
    AI_SCORE --> PAGE_STOCK
  end

  subgraph Radar_Automation [5. Watchlist Radar & Scoring Studio]
    RADAR[unified_news_radar.py 6 nguồn + /api/cron/watchlist-news] -->|Khử trùng ngữ nghĩa| DISCORD[Discord Smartwatch Alerts]
    STUDIO[tools/gemini-scoring-studio + Chrome Ext] --> LOCAL_MD
  end
```

### 2.2 Kiến trúc Cloudflare R2 CDN (`lib/r2-client.ts`)
- Nhằm giữ Vercel Serverless Function nhỏ gọn (<50MB), `next.config.mjs` cấu hình `outputFileTracingExcludes` loại bỏ toàn bộ `content/**`, `data/financial_charts/**`, `data/valuation_history/**`, `data/evaluation_cache/**`, `data/price_history/**`, `data/*.db` khỏi bundle deploy.
- Thay vào đó, `lib/r2-client.ts` tự động làm mới `content_manifest.json` mỗi 5 phút (`MANIFEST_REFRESH_TTL_MS`) và đọc nội dung theo chuỗi fallback 4 tầng:
  1. **S3 Signed GET** trực tiếp tới Cloudflare R2 (vượt WAF khi gọi từ IP Vercel).
  2. **R2 Dev URL** (`R2_DEV_URL`).
  3. **R2 Custom Domain** (`https://cdn.dulieudautu.com`).
  4. **GitHub Raw CDN** (`GITHUB_RAW_BASE`).

### 2.3 Remote MCP Server & OAuth 2.0 (`/mcp`, `/api/mcp`)
- Hỗ trợ chuẩn **Streamable HTTP** (`WebStandardStreamableHTTPServerTransport`), **OAuth 2.0 PKCE S256** (`/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource`, `/oauth/register`, `/oauth/authorize`, `/oauth/token`).
- **3 Công cụ hợp nhất (`lib/mcp/server.ts`)**:
  1. `tra_cuu_ho_so_tai_chinh`: Trả về trọn bộ 360° cho 1 mã cổ phiếu (giá live, P/E, P/E thực tế sau Quỹ KTPL, P/B, ROE, cổ tức, RNAV, Thuyết minh BCTC Q3/2026 & Bán niên, BCTN 2025/2026, AGM 2026, Nghiên cứu AI, 10 tin CBTT mới nhất, giao dịch nội bộ, quỹ mở nắm giữ, và tự động đính kèm dữ liệu chuyên ngành nếu thuộc Cảng biển, XNK, Điện, Thủy sản).
  2. `so_sanh_co_phieu`: So sánh đối đầu 2–5 mã cổ phiếu (quy mô, định giá, P/E thực tế sau KTPL, sinh lời, nợ vay/tiền mặt, cổ tức, điểm AI 360°).
  3. `du_lieu_thi_truong_va_vi_mo`: Tra cứu 8 lĩnh vực tổng quan: `CANG_BIEN`, `XUAT_NHAP_KHAU`, `QUY_MO`, `NGANH_DIEN`, `THUY_SAN`, `VI_MO`, `HANG_HOA`, `SU_KIEN_THI_TRUONG`.
- **Quota & Chống cào qua MCP (`lib/rate-limiter.ts`, `app/mcp/route.ts`)**:
  - **Free Member**: Tối đa **5 lượt/24h**, tối đa **3 mã khác nhau/24h**.
  - **VIP Member**: Tối đa **45 lượt/24h**, tối đa **15 mã khác nhau/24h** (đủ phân tích sâu, chống cào hàng loạt).
  - **Admin (`trungnhat232@gmail.com`)**: Không giới hạn và tắt log Discord.
  - Phát hiện Scraper User-Agent hoặc vượt ngưỡng sẽ gửi cảnh báo tức thì về Discord kèm link `/admin` để thu hồi VIP.

### 2.4 Mô hình Định Giá Nghiên Cứu AI (`lib/nghien-cuu-ai-scoring.ts`)
- **Benchmark chuẩn**: Gửi tiết kiệm lãi kép **10,0%/năm = 100 điểm**.
- **Mô hình V1 (3 động cơ)**:
  - $\text{Điểm}(P) = [Y_{\text{div}}(P) + Y_{\text{ret}}(P) \times K_{\text{ROIC}} + R_{\text{SOTP}}(P)] \times G_{\text{Score}} \times 10$.
- **Mô hình V2 / V2.5 (5-Year Exit Value & Q&G Scorecard)**:
  - Dùng Tổng giá trị đích năm 5 (`fv5PerShare`, `defensiveFv5PerShare`), giá sàn kịch bản xấu (`bearFloorPrice`), xếp hạng chất lượng & quản trị **Q&G Grade (`A / B / C / F`, `qgScore` 0–10)** để tự động tính điểm, CAGR dự phóng, giá trị 100 triệu VNĐ sau 1Y/3Y/5Y và ngưỡng giá mua tối đa theo từng hạng.
- Điểm được tính lại **động theo giá khớp lệnh/đóng cửa từng ngày** (`lib/nghien-cuu-ai-live-prices.ts`: ưu tiên 24hMoney → Entrade 1D OHLCV → local history) kèm sparkline lịch sử 95 phiên và bảng so sánh biến động điểm theo ngày (`DailyScoreComparePanel`).

### 2.5 Bảo mật tầng Server, Anti-Scraping & SePay Payment
- **Server-side Content Stripping (`lib/content-guard.ts`)**: Không trả toàn văn/raw markdown của BCTC, BCTN, AGM, Nghiên cứu AI xuống HTML/API nếu người dùng chưa đạt quyền (`sanitize*Preview`, `strip*RawMarkdown`), tránh lộ dữ liệu qua View Source hoặc DevTools.
- **Web Document Quota (`checkWebDocumentQuota`)**: Free Member tối đa **25 mã khác nhau/24h**, VIP tối đa **80 mã khác nhau/24h** (Admin không giới hạn). Vượt ngưỡng sẽ chặn và gửi Discord alert.
- **Middleware (`middleware.ts`)**:
  - API nội bộ `/api/*` kiểm tra Origin/Referer (`verifyApiOriginAccess`), trả 403 cho script ngoài và redirect về UI nếu mở trực tiếp trên trình duyệt; rate limit **240 req/phút/IP** (miễn trừ `/api/admin/*`, `/api/auth/*`, `/api/analytics/*`, `/api/payment/*`, `/api/cron/*`, `/api/security/trap`).
  - `/stock/*` tách riêng prefetch (**300 req/phút/IP**) và truy cập thật (**90 req/phút/IP**).
  - Các trang web thông thường giới hạn **150 req/phút/IP** (bỏ qua prefetch & localhost).
- **Thanh toán tự động SePay/Casso (`/api/payment/webhook` & `/api/payment/status`)**:
  - Nhận webhook chuyển khoản ngân hàng chứa nội dung `nap <tên_tài_khoản>`, đối soát idempotency qua Upstash Redis (`sepay:tx:<id>`), khớp user trên Supabase (username / email prefix / `payment_code` / ID prefix) và cộng dồn ngày VIP tự động:
    - ≥ 95.000 đ → **30 ngày** (1 tháng)
    - ≥ 495.000 đ → **180 ngày** (6 tháng)
    - ≥ 890.000 đ → **365 ngày** (1 năm)

---

## 3. Danh mục Trang, API Routes & Công cụ

### 3.1 Pages (`app/`)

| Route | Loại | Mô tả hiện trạng |
|---|---|---|
| `/` (`app/page.tsx`) | Server (ISR 30m) | **Trang chủ**: Strip nổi bật (`FeaturedHighlightsStrip`) + Bảng điều khiển **Công Bố Thông Tin 3 Sàn** (HOSE, HNX, UPCoM — mặc định) & **Tin Tức Thị Trường** realtime, lọc theo Watchlist. |
| `/tin-tuc` (`app/tin-tuc/page.tsx`) | Server (ISR 15m) | **Cổng Tin Tức & Sự Kiện**: Tab Công bố 3 sàn, Tin thị trường 7 báo tài chính, Giao dịch nội bộ (Stockbiz), Tin Trung Quốc, Cảnh báo BCTC Q3, Bảng lọc Watchlist 7/14/30 ngày. |
| `/stock/[symbol]` (`app/stock/[symbol]/page.tsx`) | Server (async) | **Chi Tiết Cổ Phiếu 360°**: Header giá realtime & 12 KPI (`StockEvaluationHeader`), nút xuất AI 1-click (`AiExportButton`), biểu đồ TradingView, và thanh Tab docking: **BCTC** (`financials`), **Tổng Quan & Hồ Sơ** (`overview`), **GD Nội Bộ & Cổ Tức** (`dividends`), **Bài Viết & Sự Kiện** (`articles`), **Cộng Đồng** (`community`), **Báo Cáo Phân Tích** (`reports`), **ĐHĐCĐ** (`agm`), **BCTC Đầy Đủ & Chi Tiết** (`bctc` — Q3/2026, Bán niên 2026, 2025), **Báo Cáo Thường Niên** (`bctn`). *(Tab Charts & Peers tạm ẩn qua feature flags để tối ưu hiệu năng; `/ticker/[symbol]` và `/doanh-nghiep` điều hướng sang trang cổ phiếu).* |
| `/nghien-cuu-ai` & `/nghien-cuu-ai/[slug]` | Server (dynamic) | **Nghiên Cứu Chuyên Sâu AI**: 151 báo cáo phân tích định giá V1 & V2.5, chấm điểm lãi kép realtime theo giá ngày, sparkline lịch sử điểm, lọc hạng Q&G (`A/B/C/F`), bảng so sánh biến động điểm ngày. |
| `/bo-loc` (`app/bo-loc/page.tsx`) | Server | **Bộ Lọc Cổ Phiếu WiData**: Sàng lọc **1.567 mã** (HOSE, HNX, UPCoM) theo P/E, P/E điều chỉnh KTPL, P/B, ROE, biên LN, tăng trưởng, nợ vay, dòng tiền, RSI/biến động giá, lưu bộ lọc & công thức tỷ số tùy chỉnh. |
| `/tra-cuu` (`app/tra-cuu/page.tsx`) | Server | **Tra Cứu Thị Trường & Chỉ Số**: `LongLiveStockExplorer` hiển thị chỉ số VN-Index/VN30/HNX/UPCoM, bản đồ nhiệt & tra cứu nhanh 1.500+ mã. |
| `/thi-truong` (`app/thi-truong/page.tsx`) | Server | **Thị Trường & Vĩ Mô Thế Giới**: Chứng khoán thế giới, hàng hóa, tỷ giá, P/E-P/B VN-Index lịch sử từ 2005, dư nợ margin CTCK & thị phần môi giới HOSE. |
| `/vi-mo` (`app/vi-mo/page.tsx`) | Server (dynamic) | **Kinh Tế Vĩ Mô Việt Nam**: GDP thực/danh nghĩa, Cung tiền M2, Tín dụng, Đầu tư toàn xã hội, NSNN, PMI, IIP, CPI, XNK. |
| `/nganh` (`app/nganh/page.tsx`) | Server | **Bản Đồ Ngành ICB**: Phân tích 19 ngành cấp 2 & cấp 1 ICB (vốn hóa, lợi nhuận, định giá P/E, P/B, ROE, tùy chọn loại trừ mã nhiễu). |
| `/nganh-dien` (`app/nganh-dien/page.tsx`) | Server (dynamic) | **Hub Ngành Điện NSMO & EAV**: Giám sát **36 cổ phiếu điện**, giá thị trường SMP 48 chu kỳ, quan trắc **16 hồ thủy điện**, dự báo & KQKD Q3/Q4, P/E thực tế sau Quỹ KTPL. |
| `/thuy-san` (`app/thuy-san/page.tsx`) | Server | **Hub Thủy Sản & VASEP**: Số liệu xuất khẩu VASEP, giá nguyên liệu cá tra/tôm/nghêu hàng tuần, KQKD & dự báo 12 doanh nghiệp thủy sản. |
| `/cang-bien` + subpages | Server | **Hub Tình Báo Cảng Biển**: `/cang-bien` (KPI toàn quốc, bản đồ, 16 cảng vụ, 13 cổ phiếu cảng, 1.390+ nhật ký tàu gần nhất), `/cang/[ticker]` & `/cang-bien/co-phieu/[ticker]` (DWT cầu bến, YoY 12 tháng), `/cang-bien/tau` (tra cứu hồ sơ tàu), `/cang-bien/cuoc-van-tai` (BDI, WCI, BDTI, BCTI), `/cang-bien/nguon-du-lieu`. |
| `/xuat-nhap-khau` (`app/xuat-nhap-khau/page.tsx`) | Server | **Thống Kê XNK Hải Quan 7 Năm (2020–2026)**: Cán cân thương mại, ma trận 2.500+ dòng mặt hàng & hồ sơ XNK gắn theo mã cổ phiếu. |
| `/quy-mo` (`app/quy-mo/page.tsx`) | Server (dynamic) | **Quỹ Đầu Tư Mở (Smart Money)**: Bóc tách danh mục, NAV, hiệu suất và top cổ phiếu nắm giữ của **73 quỹ mở** (Dragon Capital, VinaCapital, VCBF, SSIAM...) — yêu cầu đăng nhập `member`. |
| `/bao-cao` & `/bao-cao/[slug]` | Client / Server | **Kho Báo Cáo Phân Tích**: 1.525 báo cáo doanh nghiệp CTCK, 456 báo cáo ngành, 162 báo cáo chuyên sâu + `DriveDocViewer` + `ReportAudioPlayer` (TTS). |
| `/danh-muc` (`app/danh-muc/page.tsx`) | Server | **Watchlist Cá Nhân**: Đồng bộ Supabase RLS, bảng compact 100+ mã, Bulk Import hàng loạt, ghi chú & giá mục tiêu. |
| `/ket-noi-mcp` (`app/ket-noi-mcp/page.tsx`) | Client | **Hướng Dẫn Kết Nối MCP**: Cấu hình Remote MCP (`https://www.dulieudautu.com/mcp`) cho Gemini Web, Claude, ChatGPT, Grok. |
| `/admin` (`app/admin/page.tsx`) | Client | **Trang Quản Trị Admin**: Thống kê user & traffic pageviews, xem Watchlist của từng user, kích hoạt/thu hồi VIP tức thì theo email, test gửi Discord Watchlist Alerts. |
| `/chinh-sach-bao-mat`, `/dieu-khoan`, `/lien-he` | Server | Các trang pháp lý & thông tin liên hệ chuẩn phục vụ OAuth & người dùng. |

*(Lưu ý: Trang `/dau-thau` cũ đã được **gỡ bỏ hoàn toàn** từ ngày 04/12/2026 ở commit `dc4f51a`.)*

### 3.2 Key API Routes (`app/api/`)

| Nhóm | Endpoints chính |
|---|---|
| **MCP & OAuth 2.0** | `/mcp`, `/api/mcp`, `/oauth/authorize`, `/oauth/register`, `/oauth/token`, `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource(/[...path])` |
| **Auth & Thanh toán** | `/auth/callback`, `/auth/google`, `/auth/google/callback`, `/api/auth/session`, `/api/payment/webhook` (SePay/Casso), `/api/payment/status` |
| **Admin & Analytics** | `/api/admin/overview`, `/api/admin/vip`, `/api/admin/vip-grant`, `/api/admin/user-watchlist`, `/api/admin/test-discord`, `/api/analytics/track`, `/api/cron/watchlist-news` |
| **Cổ phiếu & Tài liệu** | `/api/stock/[symbol]`, `.../live-quote`, `.../prices`, `.../profile`, `.../ratios`, `.../segments`, `.../consensus`, `.../insider`, `.../valuation-eps`, `.../valuation-history`, `.../bctc`, `.../bctn`, `.../agm`, `.../ai-bundle`, `.../articles`, `.../community`, `/api/financials/[symbol]`, `/api/business-plan/[symbol]`, `/api/peers`, `/api/stocks/lite`, `/api/screener/stocks` |
| **Nghiên cứu AI & Chat** | `/api/nghien-cuu-ai`, `/api/nghien-cuu-ai/[slug]`, `/api/ai-chat` (BYOK Gemini RAG) |
| **Báo cáo, Tin tức, Ngành** | `/api/disclosures`, `/api/news`, `/api/news/china`, `/api/news/insider-actions`, `/api/tin-tuc`, `/api/watchlist/feed`, `/api/bctc-alerts`, `/api/reports`, `/api/reports/company/[symbol]`, `/api/reports/industry`, `/api/reports/[id]/content`, `/api/reports/[id]/audio`, `/api/analyst-reports`, `/api/articles/*`, `/api/community/*`, `/api/nganh-dien`, `/api/funds`, `/api/customs-trade`, `/api/customs-trade/profile`, `/api/macro/[slug]`, `/api/market/*`, `/api/sync-market-data`, `/api/sync-funds`, `/api/security/trap` |

### 3.3 Công cụ & Scripts tự động (`tools/`, `scripts/`, `.github/workflows/`)
- **`tools/gemini-scoring-studio/`**: Studio tự động hóa local (`http://localhost:3456`) gồm `server.mjs`, `studio.html`, `scoring_parser.mjs`, `md_to_docx.py` và **Chrome Extension** (`chrome-extension/`) giúp gom bundle tài liệu từng mã, lấy giá live, điều phối hàng đợi chạy song song nhiều tab Gemini Web, parse block JSON `scoring-params` (V2.5), xuất `.md` + `.docx` vào Google Drive và đẩy 1-click lên R2/Vercel.
- **`scripts/unified_news_radar.py`**: Radar 6 nguồn bám sát Watchlist Supabase, lọc trùng ngữ nghĩa 5 lớp (`data/unified_news_cache.json`, cửa sổ 4 ngày), bắn tin Discord 1 dòng tối ưu cho smartwatch.
- **`scripts/sync-to-r2.mjs`**: Upload đồng bộ toàn bộ Markdown/JSON lên Cloudflare R2 và sinh `data/r2_content_manifest.json` + `content_manifest.json`.
- **GitHub Actions (`.github/workflows/`)**: `auto-refresh-drive.yml`, `bctc_cloud_monitor.yml`, `cbtt_cloud_monitor.yml`, `sync-analyst-reports.yml`, `sync-maritime.yml`, `sync-market-data.yml`, `unified_news_radar.yml`, `watchlist_news_discord.yml`.

---

## 4. Trạng thái tiến độ (Cập nhật 2026-12-13)

- [x] **Cloudflare R2 CDN & Tối ưu Vercel Bundle (<50MB)** (`lib/r2-client.ts`, `scripts/sync-to-r2.mjs`, 4.603 files trên R2 với S3 Signed GET + GitHub Raw fallback + manifest auto-refresh 5 phút).
- [x] **Kho Nghiên Cứu AI V1 & V2.5 + Gemini Scoring Studio**: 151 báo cáo phân tích chuyên sâu, tính điểm động theo giá ngày (24hMoney + Entrade), sparkline 95 phiên, Q&G Scorecard, tích hợp Chrome Extension + `server.mjs`.
- [x] **MCP Server Tinh Gọn 3 Tools + OAuth 2.0 PKCE S256**: Hoạt động với Gemini Web, Claude, ChatGPT, Grok; quota Free 5/ngày (3 mã) & VIP 45/ngày (15 mã); miễn trừ & tắt log Discord cho Admin.
- [x] **Thanh Toán VIP Tự Động SePay & Bảo Mật Server-Side**: Webhook `/api/payment/webhook` tự nâng cấp VIP; `lib/content-guard.ts` cắt nội dung VIP/Member trên server và giới hạn quota tải tài liệu 25/80 mã/24h.
- [x] **Đồng Bộ Giá Nội Bộ SSI iBoard (0–1ms)** (`lib/ssi-market-sync.ts`) cho ~1.520+ mã & 4 chỉ số thị trường.
- [x] **Radar Tin Tức & CBTT Hợp Nhất 6 Nguồn**: Hợp nhất 2 bot Discord cũ thành `unified_news_radar.py` + cron cloud 30 phút (`/api/cron/watchlist-news`).
- [x] **Mở Rộng Kho Dữ Liệu Q3/2026, BCTN 2025/2026, AGM 2026**: 1.229 files BCTC, 937 files AGM, 362 files BCTN, 151 files Nghiên cứu AI.

---

## 5. Nhật ký thay đổi kỹ thuật (Changelog)

> Ghi theo thứ tự mới → cũ. **Quy tắc (2026-08-15)**: chỉ cập nhật khi người dùng yêu cầu đích danh — thêm dòng mới vào đầu danh sách này.

| Timestamp | File(s) sửa | Nội dung thay đổi |
|---|---|---|
| 2026-12-13 | `GEMINI_CONTEXT.md` | **Đồng bộ toàn diện ngữ cảnh dự án (theo yêu cầu đích danh của người dùng để hỏi đáp trên Gemini Web Chat)**: Cập nhật kiến trúc Cloudflare R2 CDN (4.603 files), MCP tinh gọn 3 công cụ + OAuth PKCE S256 + quota 5/45 lượt, Kho Nghiên Cứu AI V2.5 (151 báo cáo) + Gemini Scoring Studio, SSI iBoard local RAM/disk quote store, Bảo mật Server-side `content-guard.ts` (quota 25/80 mã/24h), Thanh toán tự động SePay, Radar Discord 6 nguồn hợp nhất, gỡ bỏ trang `/dau-thau`, cập nhật đúng vai trò `/quy-mo` (73 Quỹ Mở) và toàn bộ danh mục trang/API mới nhất. |
| 2026-12-13 | `content/**` · `data/**` · `app/nghien-cuu-ai/**` · `app/admin/**` · `tools/gemini-scoring-studio/**` | **Mở rộng kho Nghiên cứu AI lên 151 báo cáo & BCTC Q3/2026**: Cập nhật thêm BCTC Q3/2026 (29 mã), BCTN & AGM NDC, bổ sung hàng loạt báo cáo chấm điểm AI mô hình V2/V2.5, đồng bộ `industry_reports_snapshot.json` (456 báo cáo ngành) & `company_reports_snapshot.json` (1.525 báo cáo doanh nghiệp), nâng cấp Admin Watchlist & Studio. Commits `9c22eec`, `5c5b594`, `26947be`. |
| 2026-12-11 → 2026-12-12 | `scripts/unified_news_radar.py` · `app/mcp/route.ts` · `lib/nghien-cuu-ai-scoring.ts` | **Hợp nhất Radar Watchlist 6 nguồn & Tối ưu MCP Admin**: Gộp 2 bot Discord thành 1 Radar 6 nguồn khử trùng ngữ nghĩa 5 lớp chuẩn smartwatch (`5e815d6`, `cfe6eaa`), miễn giới hạn MCP & tắt log Discord cho Admin (`d0ba85e`), đồng bộ 99→150 báo cáo AI lên R2 (`8a03081`). |
| 2026-12-08 → 2026-12-09 | `lib/ssi-market-sync.ts` · `lib/nghien-cuu-ai-scoring.ts` · `lib/nghien-cuu-ai-live-prices.ts` · `components/nghien-cuu-ai/**` | **Kiến trúc Giá SSI iBoard 0ms & Scoring V2.5 + Sparkline**: Đồng bộ giá SSI iBoard vào RAM/disk cục bộ (`4d1d995`), bổ sung module chấm điểm động theo ngày, sparkline lịch sử & timeline (`abab546`), sắp xếp kế hoạch KD năm mới nhất lên đầu (`83efe7c`). |
| 2026-12-05 → 2026-12-07 | `lib/content-guard.ts` · `lib/mcp/server.ts` · `app/api/payment/webhook/route.ts` · `app/api/cron/watchlist-news/route.ts` · `middleware.ts` | **Bảo mật Server-side, Tinh gọn MCP 3 Tools, SePay Auto-VIP & Discord Cloud Cron**: <br>1. `content-guard.ts` chặn lộ nội dung VIP/Member ở tầng server & đặt quota 25/80 mã/24h (`ec49080`).<br>2. Tinh gọn MCP còn 3 công cụ 360° tự động đính kèm dữ liệu ngành (`3a6e7ab`).<br>3. Tích hợp SePay auto VIP + Discord cảnh báo chống cào MCP (`8393ed3`, `0c0c7c5`).<br>4. Bổ sung cron cloud 30 phút Watchlist News & nút test Discord tại Admin (`ade85fe`, `d5942ee`). |
| 2026-12-02 → 2026-12-04 | `lib/r2-client.ts` · `scripts/sync-to-r2.mjs` · `next.config.mjs` · `app/page.tsx` | **Chuyển kho tài liệu lên Cloudflare R2 CDN & Nâng cấp Trang chủ**: Đưa toàn bộ Markdown/Charts lên Cloudflare R2 kèm S3 Signed GET + GitHub Raw fallback giảm bundle <50MB (`732ec24`, `bfe1859`, `387a56c`), nâng cấp trang chủ & tải ảnh biểu đồ, gỡ bỏ trang `/dau-thau` (`dc4f51a`). |
| 2026-11-27 → 2026-12-01 | `app/auth/google/**` · `lib/mcp/**` · `app/tin-tuc/**` · `app/nganh-dien/**` · `app/thuy-san/**` | **Google OAuth trực tiếp & Mở rộng Dữ liệu**: Tích hợp Google OAuth flow trực tiếp qua `signInWithIdToken` (`82a2f96`), tích hợp CBTT vào Tin Tức & nâng cấp MCP hàng hóa/XNK (`c567231`), tách module server-only tránh lỗi Turbopack `node:fs` (`d5efa8c`). |
| 2026-11-14 | `GEMINI_CONTEXT.md` | **Đồng bộ toàn diện ngữ cảnh dự án (lần trước)**: Cập nhật hệ thống MCP Server & OAuth 2.0, phân tầng VIP & AuthGate, các Hub ngành, danh mục Pages/APIs/Components và Status Checklist từ 2026-09-10 đến 2026-11-14. |
| 2026-11-12 → 2026-11-13 | `app/admin/page.tsx` · `app/api/admin/vip/route.ts` · `middleware.ts` · `components/stock/StockBctcReportView.tsx` | **Nâng cấp kích hoạt VIP Admin, tối ưu rate-limit prefetch & sửa lỗi BCTC**: Xây dựng API `/api/admin/vip`, tách bucket prefetch trong `middleware.ts`, sửa ReferenceError trong `StockBctcReportView`, thêm nút về trang chủ trên Admin. Push `9f7144c`, `ad5a504`, `e33106b`. |
| 2026-10-31 → 2026-11-10 | `lib/mcp/**` · `app/api/mcp/**` · `app/oauth/**` · `app/.well-known/**` · `app/api/payment/webhook/route.ts` | **Triển khai Remote MCP Server, OAuth 2.0 & Webhook thanh toán**: Xây dựng server MCP, RFC 8414/9728 OAuth, `VipUpgradeModal` và webhook nâng cấp VIP. Push `57685e2`, `65c36e2`, `e075d8f`. |
| 2026-09-03 → 2026-10-25 | `app/admin/**` · `app/nganh-dien/**` · `app/thuy-san/**` · `app/danh-muc/**` · `lib/live-quote-service.ts` | **Xây dựng Supabase Auth/Watchlist, Admin Analytics, Hub Điện/Thủy sản & Live Quote 24hMoney**: Hoàn thiện hệ sinh thái phân tích ngành, Watchlist SSR 0ms, Bot Radar BCTC Q3 và giá realtime. |
| 2026-08-29 → 2026-09-02 | `app/cang-bien/**` · `app/thi-truong/**` · `app/nganh/**` · `app/bo-loc/**` | **Triển khai Tình báo Cảng biển, Thị trường Vĩ mô, Bản đồ Ngành ICB & Bộ lọc WiData**: Nền tảng dữ liệu hàng hải, vĩ mô, ngành và bộ lọc cổ phiếu. |

---
*Cập nhật lần cuối: 2026-12-13 · Người duy trì: Nguyễn Trung Nhật (`trungnhat232@gmail.com`)*
