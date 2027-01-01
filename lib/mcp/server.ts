// ─────────────────────────────────────────────────────────────────────────────
// lib/mcp/server.ts — Remote MCP Server for Google Gemini, Claude & ChatGPT
// Kiến trúc tinh gọn 5 công cụ tối ưu cho phân tích & chấm điểm doanh nghiệp sâu:
//   1. tra_cuu_ho_so_tai_chinh     — Trọn gói 360° cho 1 doanh nghiệp (BCTC, BCTN, AGM,
//                                    Nghiên cứu AI, Giá/PE/PB/ROE, CBTT, Giao dịch nội bộ,
//                                    Quỹ mở nắm giữ & tự động đính kèm chuyên ngành đặc thù)
//   2. so_sanh_co_phieu            — So sánh đối đầu 2-5 mã cổ phiếu
//   3. du_lieu_thi_truong_va_vi_mo — Tổng quan ngành (Cảng biển, XNK, Quỹ mở, Điện,
//                                    Thủy sản), Giá hàng hóa/cước tàu, Vĩ mô & CBTT thị trường
//   4. cham_diem_co_phieu          — Tầng 1 (VIP): Tra cứu điểm định giá cập nhật theo thị giá
//                                    hôm nay cho 111+ mã đã chấm sẵn (so sánh 1-5 mã)
//   5. tinh_diem_dinh_gia          — Tầng 2 (VIP): Hộp đen toán học 3 Động cơ Lãi kép (Quy trình
//                                    chuẩn V1) trên VPS cho mọi mã chưa chấm (100% dùng AI của khách)
// ─────────────────────────────────────────────────────────────────────────────

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { buildStockAiBundle } from '@/lib/ai-bundle-service'
import { getStock, upside } from '@/lib/data'
import { getEnrichedScreenerStocks, type ScreenerStockItem } from '@/lib/screener-data-service'
import { getBctnReportAsync } from '@/lib/bctn-service'
import { fmtBillion, fmtNum, fmtPct, fmtPrice } from '@/lib/format'
import {
  handleTier1ScoreLookup,
  handleTier2BlackBoxClassic,
  type McpCallerContext,
} from './scoring-tools'

export function createDulieudautuMcpServer(
  callerCtx: McpCallerContext = { isVip: false, isAdmin: false }
) {
  const server = new McpServer({
    name: 'dulieudautu.com',
    version: '3.0.0',
  })

  // 1. Tool CHỦ LỰC: Trọn gói 360° cho 1 mã cổ phiếu cụ thể
  server.tool(
    'tra_cuu_ho_so_tai_chinh',
    'CÔNG CỤ CHÍNH để phân tích chuyên sâu 1 mã cổ phiếu. Chỉ cần gọi 1 LẦN DUY NHẤT sẽ tự động trả về đầy đủ: Thị giá hiện tại, P/E, P/E thực tế sau Quỹ KTPL, P/B, ROE, Cổ tức, RNAV, toàn bộ tài liệu gốc (Thuyết minh BCTC Q3/2026, BCTC Bán Niên, BCTN 2025/2026, ĐHĐCĐ AGM 2026, Nghiên cứu AI), 10 tin Công bố thông tin & Cổ tức mới nhất, Giao dịch nội bộ lãnh đạo, Dòng tiền Quỹ mở nắm giữ, và tự động đính kèm dữ liệu đặc thù ngành nếu mã thuộc Cảng biển (DWT/cầu bến), Xuất nhập khẩu, Ngành Điện hoặc Thủy sản.',
    {
      symbol: z
        .string()
        .min(3)
        .max(5)
        .describe('Mã cổ phiếu chứng khoán Việt Nam (ví dụ: HPG, GMD, MWG, FPT, VHC, REE, HAH, DRC)'),
      docType: z
        .enum(['TAT_CA', 'BCTC', 'BCTN', 'AGM', 'AI_RESEARCH'])
        .optional()
        .describe(
          'Loại tài liệu ưu tiên: "TAT_CA" (mặc định - đính kèm toàn bộ hồ sơ + tin tức + chuyên ngành), hoặc truyền đích danh "BCTC", "BCTN", "AGM", "AI_RESEARCH" để lọc gọn và đọc trọn vẹn đúng tài liệu cần thiết.'
        ),
    },
    async ({ symbol, docType = 'TAT_CA' }) => {
      try {
        const sym = symbol.toUpperCase().trim()

        // Trường hợp yêu cầu đích danh chỉ đọc riêng Báo Cáo Thường Niên
        if (docType === 'BCTN') {
          const bctn = await getBctnReportAsync(sym)
          if (bctn && bctn.hasReport) {
            const sectionsSummary = bctn.sections
              .map(
                (sec) =>
                  `- **${sec.shortTitle || sec.title}** (${(sec.rawMarkdown.length / 1024).toFixed(1)} KB${sec.tableCount > 0 ? `, ${sec.tableCount} bảng số liệu` : ''})`
              )
              .join('\n')

            const sectionsDetail = bctn.sections
              .map((sec) =>
                [
                  `================================================================================`,
                  `📖 [CHƯƠNG ${sec.number}]: ${sec.title}`,
                  `📁 Phân loại: ${sec.category.toUpperCase()} | ${(sec.rawMarkdown.length / 1024).toFixed(1)} KB`,
                  `================================================================================`,
                  sec.rawMarkdown,
                ].join('\n')
              )
              .join('\n\n')

            return {
              content: [
                {
                  type: 'text',
                  text: [
                    `# 📘 BÁO CÁO THƯỜNG NIÊN NĂM ${bctn.year}: ${sym}`,
                    `*${bctn.title}${bctn.subtitle ? ` — ${bctn.subtitle}` : ''}*`,
                    `\n**Thống kê báo cáo**: ${bctn.stats.sectionCount} chương mục | ${bctn.stats.tableCount} bảng số liệu | ${(bctn.stats.charCount / 1024).toFixed(0)} KB văn bản bóc tách`,
                    `\n### 📑 MỤC LỤC CÁC CHƯƠNG MỤC:`,
                    sectionsSummary,
                    `\n\n${sectionsDetail}`,
                  ].join('\n'),
                },
              ],
            }
          }
        }

        // Chạy song song gói tài liệu (lọc đúng docType nếu truyền BCTC / AGM / AI_RESEARCH) + bổ sung 360°
        const [{ buildStockAutoEnrichment }, bundle] = await Promise.all([
          import('./sector-tools'),
          buildStockAiBundle(sym, {
            docType,
            maxTotalChars: docType === 'TAT_CA' ? 160_000 : 220_000,
          }),
        ])
        const enrichment = await buildStockAutoEnrichment(sym).catch(() => '')

        const combined = enrichment
          ? `${enrichment}\n\n${bundle.markdownContent}`
          : bundle.markdownContent

        return {
          content: [
            {
              type: 'text',
              text: combined,
            },
          ],
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Không thể tổng hợp hồ sơ cho mã ${symbol}: ${msg}`,
            },
          ],
        }
      }
    }
  )

  // 2. Tool: So sánh đối đầu 2-5 mã cổ phiếu
  server.tool(
    'so_sanh_co_phieu',
    'So sánh đối đầu toàn diện từ 2 đến 5 mã cổ phiếu (cùng ngành hoặc khác ngành). Đối chiếu trực tiếp: Định giá (P/E, P/B, EPS, BVPS), Khả năng sinh lời (ROE, ROA, Biên LN gộp/ròng), Đòn bẩy & Sức khỏe tài chính (Nợ vay, Tiền mặt, D/E), Cổ tức, Tỷ lệ trích Quỹ KTPL, và Điểm AI 360.',
    {
      symbols: z
        .array(z.string().min(3).max(5))
        .min(2)
        .max(5)
        .describe('Danh sách từ 2 đến 5 mã cổ phiếu cần so sánh (ví dụ: ["HPG", "HSG", "NKG"] hoặc ["GMD", "HAH", "DVP"])'),
    },
    async ({ symbols }) => {
      try {
        const syms = symbols.map((s) => s.toUpperCase().trim())
        const allStocks = getEnrichedScreenerStocks()
        const stockMap = new Map(allStocks.map((st) => [st.ticker.toUpperCase(), st]))

        const matchedStocks: ScreenerStockItem[] = []
        for (const s of syms) {
          const found = stockMap.get(s)
          if (found) {
            matchedStocks.push(found)
          } else {
            const fallback = getStock(s)
            if (fallback) {
              matchedStocks.push({
                ticker: fallback.ticker,
                name: fallback.name,
                exchange: (fallback.exchange as any) || 'HOSE',
                sector: fallback.sector || '',
                icbL1: fallback.sector || '',
                icbL2: fallback.sector || '',
                price: fallback.marketPrice || null,
                marketCap: fallback.marketCap || null,
                pe: fallback.forwardPE || null,
                peAdjusted: null,
                pb: null,
                roe: null,
                roa: null,
                eps: null,
                bvps: null,
                div: null,
                dy: fallback.dividendYield || null,
                change1w: null,
                change1m: null,
                change3m: null,
                change6m: null,
                change1y: null,
                change3y: null,
                changeYtd: null,
                rsi14: null,
                volume20d: null,
                debtToEquity: null,
                netMargin: null,
                grossMargin: null,
                revGrowthYoY: null,
                profitGrowthYoY: null,
                capexGrowth: null,
                cashRatio: null,
                ktplRate: null,
                ktplVnd: null,
                score360: null,
                score360Rating: null,
                reportCount: 0,
                targetPrice: fallback.rnav || null,
                upside: upside(fallback),
                foreignRate: null,
                stateRate: null,
                isVN30: false,
                isPort: false,
              })
            }
          }
        }

        if (matchedStocks.length === 0) {
          return {
            content: [
              {
                type: 'text',
                text: `Không tìm thấy dữ liệu cho các mã cổ phiếu yêu cầu: ${syms.join(', ')}.`,
              },
            ],
          }
        }

        const headerTickers = matchedStocks.map((s) => `**${s.ticker}**`).join(' | ')
        const headerAlign = matchedStocks.map(() => ':---:').join('|')

        const row = (label: string, getter: (s: ScreenerStockItem) => string) => {
          return `| ${label} | ` + matchedStocks.map(getter).join(' | ') + ' |'
        }

        const lines: string[] = [
          `### BẢNG SO SÁNH ĐỐI ĐẦU: ${matchedStocks.map((s) => s.ticker).join(' VS ')}`,
          `\n#### 1. THÔNG TIN CHUNG & QUY MÔ`,
          `| Tiêu chí | ${headerTickers} |`,
          `|:---|${headerAlign}|`,
          row('Doanh nghiệp', (s) => s.name),
          row('Sàn niêm yết', (s) => s.exchange),
          row('Ngành nghề', (s) => s.sector || '—'),
          row('Thị giá (nghìn đồng)', (s) => (s.price ? fmtPrice(s.price) : '—')),
          row('Vốn hóa (tỷ VNĐ)', (s) => (s.marketCap ? fmtBillion(s.marketCap) : '—')),

          `\n#### 2. ĐỊNH GIÁ & TIỀM NĂNG TĂNG TRƯỞNG`,
          `| Tiêu chí | ${headerTickers} |`,
          `|:---|${headerAlign}|`,
          row('P/E (lần)', (s) => (s.pe != null ? fmtNum(s.pe, 1) + 'x' : '—')),
          row('P/E thực tế sau KTPL', (s) => (s.peAdjusted != null ? fmtNum(s.peAdjusted, 1) + 'x' : '—')),
          row('P/B (lần)', (s) => (s.pb != null ? fmtNum(s.pb, 1) + 'x' : '—')),
          row('EPS (VND)', (s) => (s.eps != null ? fmtNum(s.eps) : '—')),
          row('BVPS (VND)', (s) => (s.bvps != null ? fmtNum(s.bvps) : '—')),
          row('Giá MT CTCK (k)', (s) => (s.targetPrice != null ? fmtPrice(s.targetPrice) : '—')),
          row('Tiềm năng Upside', (s) => (s.upside != null ? fmtPct(s.upside) : '—')),

          `\n#### 3. KHẢ NĂNG SINH LỜI & HIỆU QUẢ VỐN`,
          `| Tiêu chí | ${headerTickers} |`,
          `|:---|${headerAlign}|`,
          row('ROE (%)', (s) => (s.roe != null ? fmtNum(s.roe, 1) + '%' : '—')),
          row('ROA (%)', (s) => (s.roa != null ? fmtNum(s.roa, 1) + '%' : '—')),
          row('Biên LN gộp (%)', (s) => (s.grossMargin != null ? fmtNum(s.grossMargin, 1) + '%' : '—')),
          row('Biên LN ròng (%)', (s) => (s.netMargin != null ? fmtNum(s.netMargin, 1) + '%' : '—')),
          row('Tăng trưởng DT YoY', (s) => (s.revGrowthYoY != null ? fmtPct(s.revGrowthYoY) : '—')),
          row('Tăng trưởng LNST YoY', (s) => (s.profitGrowthYoY != null ? fmtPct(s.profitGrowthYoY) : '—')),

          `\n#### 4. SỨC KHỎE TÀI CHÍNH & ĐÒN BẨY NỢ`,
          `| Tiêu chí | ${headerTickers} |`,
          `|:---|${headerAlign}|`,
          row('Tổng nợ vay (tỷ VNĐ)', (s) => (s.totalDebtQ != null ? fmtBillion(s.totalDebtQ) : '—')),
          row('Tổng tiền mặt & tiền gửi (tỷ VNĐ)', (s) => (s.totalCashQ != null ? fmtBillion(s.totalCashQ) : '—')),
          row('Tỷ lệ Nợ vay / VCSH (D/E)', (s) => (s.debtToEquity != null ? fmtNum(s.debtToEquity, 2) + 'x' : '—')),

          `\n#### 5. ĐÃI NGỘ CỔ ĐÔNG & ĐÁNH GIÁ 360°`,
          `| Tiêu chí | ${headerTickers} |`,
          `|:---|${headerAlign}|`,
          row('Tỷ suất cổ tức tiền mặt', (s) => (s.dy != null && s.dy > 0 ? fmtNum(s.dy, 1) + '%' : '—')),
          row('Trích Quỹ KTPL / LNST', (s) => (s.ktplRate != null ? fmtNum(s.ktplRate, 1) + '%' : '—')),
          row('Điểm AI 360°', (s) => (s.score360 != null ? `${s.score360}/10 (${s.score360Rating || ''})` : '—')),
        ]

        return {
          content: [{ type: 'text', text: lines.join('\n') }],
        }
      } catch (err: unknown) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Lỗi so sánh cổ phiếu: ${String(err)}` }],
        }
      }
    }
  )

  // 3. Tool: Dữ liệu Toàn Ngành, Dòng Tiền, Hàng Hóa, Khối Ngoại, Định Giá Ngành, Sự Kiện & Vĩ Mô
  server.tool(
    'du_lieu_thi_truong_va_vi_mo',
    'Tra cứu dữ liệu tổng quan toàn ngành, vĩ mô và thị trường (không phải phân tích 1 cổ phiếu): Cảng biển (sản lượng DWT, lượt tàu, cầu bến, giá cước), Xuất nhập khẩu Hải quan TCHQ (Cán cân XNK tách Tổng/FDI/Trong nước, 92 mặt hàng chính & 66 mặt hàng FDI gồm Trị giá USD/%YoY/Sản lượng/Đơn giá bình quân, 64 Tỉnh/Thành phố, 644 hồ sơ chuỗi giá trị DN + tự động gắn số liệu TCHQ thực tế cho mã Tier A), 70+ Quỹ mở (khẩu vị & hiệu suất), Ngành Điện, Ngành Thủy sản, Kinh tế Vĩ mô Việt Nam (đầy đủ 17 chỉ tiêu chi tiết theo ngành/nhóm con: Tín dụng, Cung tiền M2, Huy động, OMO SBV, GDP thực/danh nghĩa, CPI & lạm phát cơ bản, PMI, IIP, Bán lẻ, Đầu tư công NSNN, Vốn đầu tư toàn XH/FDI, Đăng ký DN, XNK, Nợ Chính phủ — hỗ trợ chọn đúng khung Tháng/Quý/Năm, Giá trị/% YoY/% QoQ, lọc dòng subMetric & số kỳ periods), 52 Hàng hóa Thế giới & Trong nước (Năng lượng, Thép/HRC/Than cốc, Phân bón Urea/Hóa chất NaOH/Nhựa PVC, Kim loại, Nông sản/Đường/Cà phê/Sữa, Dệt may Sợi Cotton/Polyester/PTA/Heo hơi/Cao su, Cước tàu BDI/WCI — hỗ trợ lọc theo ngành/mặt hàng hoặc mã CP hưởng lợi), Dòng tiền Khối ngoại 3 sàn & Thanh khoản VN-Index (mua/bán ròng 1D/5D/20D/60D, Top 10 mã mua/bán ròng, room ngoại, GTGD so với MA20), Định giá & KQKD 19 Ngành ICB (P/E, P/B, P/S hiện tại vs trung vị 1Y/3Y/5Y/10Y, tăng trưởng DT/LNST toàn ngành), và Công bố thông tin / Giao dịch nội bộ toàn thị trường.',
    {
      linhVuc: z
        .enum([
          'CANG_BIEN',
          'XUAT_NHAP_KHAU',
          'QUY_MO',
          'NGANH_DIEN',
          'THUY_SAN',
          'VI_MO',
          'HANG_HOA',
          'KHOI_NGOAI',
          'DINH_GIA_NGANH',
          'SU_KIEN_THI_TRUONG',
        ])
        .describe(
          'Lĩnh vực cần tra cứu: CANG_BIEN, XUAT_NHAP_KHAU, QUY_MO, NGANH_DIEN, THUY_SAN, VI_MO, HANG_HOA (52 hàng hóa), KHOI_NGOAI (khối ngoại 3 sàn & thanh khoản VN-Index), DINH_GIA_NGANH (P/E, P/B & KQKD 19 ngành ICB), hoặc SU_KIEN_THI_TRUONG.'
        ),
      symbol: z
        .string()
        .max(20)
        .optional()
        .describe('Mã cổ phiếu hoặc mã quỹ tùy chọn (vd: GMD, HAH, VHC, HPG, DPM, STK, FPT, REE, DCDS). Với HANG_HOA lọc các hàng hóa tác động trực tiếp tới mã; với KHOI_NGOAI kiểm tra dòng tiền ngoại; với DINH_GIA_NGANH xem định giá ngành chứa mã đó; với XUAT_NHAP_KHAU trả hồ sơ chuỗi giá trị DN + TCHQ.'),
      query: z
        .string()
        .max(120)
        .optional()
        .describe(
          'Từ khóa lọc hoặc chỉ tiêu (hỗ trợ tối đa 3 mục cách nhau dấu phẩy). VD cho VI_MO: "tin-dung", "gdp-thuc", "cung-tien, huy-dong". VD cho HANG_HOA: "dệt may", "phân bón", "thép", "urea, sợi cotton", "brent, vàng". VD cho DINH_GIA_NGANH: "ngân hàng", "bất động sản", "chứng khoán", "thép". VD cho KHOI_NGOAI: "HOSE", "HNX", "UPCOM". VD khác: "CO_TUC", "NOI_BO", "thủy điện".'
        ),
      timeFrame: z
        .enum(['monthly', 'quarterly', 'yearly'])
        .optional()
        .describe('Dùng cho VI_MO & XUAT_NHAP_KHAU: chọn khung thời gian "monthly" (Theo Tháng), "quarterly" (Theo Quý), hoặc "yearly" (Theo Năm). Bỏ trống để dùng khung mặc định.'),
      valueType: z
        .enum(['value', 'yoy', 'qoq', 'both'])
        .optional()
        .describe('Dùng cho VI_MO: chọn "value" (Giá trị gốc), "yoy" (% Tăng trưởng YoY), "qoq" (% Tăng trưởng QoQ), hoặc "both" (gộp gọn Giá trị + % YoY trong cùng 1 bảng). Bỏ trống để hệ thống tự tối ưu gọn token.'),
      subMetric: z
        .string()
        .max(80)
        .optional()
        .describe('Dùng cho VI_MO (lọc dòng con trong bảng lớn: "xây dựng, thương mại", "chế biến, chế tạo", "lạm phát cơ bản") hoặc XUAT_NHAP_KHAU (lọc hướng/khối/kỳ: "xuất khẩu", "nhập khẩu", "fdi", "kỳ 15 ngày") để tiết kiệm tối đa token.'),
      periods: z
        .number()
        .int()
        .min(1)
        .max(30)
        .optional()
        .describe('Dùng cho VI_MO & XUAT_NHAP_KHAU: số kỳ lịch sử gần nhất cần lấy (mặc định 12 kỳ; truyền 24–30 để lấy chuỗi lịch sử dài hơn).'),
    },
    async ({ linhVuc, symbol, query, timeFrame, valueType, subMetric, periods }) => {
      try {
        const { handleMarketDomainQuery } = await import('./sector-tools')
        const text = await handleMarketDomainQuery({
          linhVuc,
          symbol,
          query,
          timeFrame,
          valueType,
          subMetric,
          periods,
        })
        return {
          content: [{ type: 'text', text }],
        }
      } catch (err: unknown) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Lỗi tra cứu dữ liệu thị trường/vĩ mô (${linhVuc}): ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
        }
      }
    }
  )

  // 4. Tool TẦNG 1 (VIP): Tra cứu điểm định giá độc quyền cập nhật theo thị giá hôm nay (1–5 mã)
  server.tool(
    'cham_diem_co_phieu',
    'CÔNG CỤ ĐẦU TIÊN CẦN GỌI khi người dùng hỏi chấm điểm, xếp hạng hoặc so sánh điểm định giá cổ phiếu (hỗ trợ 1 đến 5 mã). Tự động tra kho nghiên cứu đã chấm sẵn của dulieudautu.com và tính lại điểm động chính xác theo thị giá trực tiếp hôm nay, kèm SOTP chuẩn hóa, giá mục tiêu 150đ/200đ, bảng nhạy G-Score cá nhân và mô phỏng lãi kép 100 triệu đồng. Nếu mã chưa có trong kho chấm sẵn, hệ thống sẽ hướng dẫn AI đọc hồ sơ qua `tra_cuu_ho_so_tai_chinh` và gửi số liệu kế toán thô vào `tinh_diem_dinh_gia`. (Đặc quyền Hội viên VIP).',
    {
      symbol: z
        .string()
        .min(2)
        .max(6)
        .optional()
        .describe('1 mã cổ phiếu cần tra điểm hôm nay (VD: "MWG", "DRI", "LHG", "GMD").'),
      symbols: z
        .array(z.string().min(2).max(6))
        .min(1)
        .max(5)
        .optional()
        .describe('Danh sách 2–5 mã cổ phiếu cần so sánh ma trận điểm định giá ngang hàng (VD: ["DRI", "LHG", "DPR"]).'),
      customGScore: z
        .number()
        .min(0)
        .max(1.2)
        .optional()
        .describe('Tùy chọn hệ số quản trị G-Score theo đánh giá cá nhân của người dùng (từ 0.00 đến 1.20). Bỏ trống để dùng mức mặc định của báo cáo.'),
    },
    async ({ symbol, symbols, customGScore }) => {
      try {
        const text = await handleTier1ScoreLookup({ symbol, symbols, customGScore }, callerCtx)
        return {
          content: [{ type: 'text', text }],
        }
      } catch (err: unknown) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Lỗi tra cứu điểm cổ phiếu: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
        }
      }
    }
  )

  // 5. Tool TẦNG 2 (VIP): Hộp đen Toán học Quy trình cũ (3 Động cơ Lãi kép) chạy trên VPS
  server.tool(
    'tinh_diem_dinh_gia',
    'Động cơ tính điểm định giá độc quyền (Black-Box Engine — 3 Động cơ Lãi kép, Benchmark gửi tiết kiệm 10%/năm = 100 điểm) chạy trên máy chủ dulieudautu.com dành cho mã cổ phiếu CHƯA có trong kho `cham_diem_co_phieu` hoặc khi cần chấm lại với giả định mới. Quy trình: AI đọc BCTC/BCTN/AGM qua `tra_cuu_ho_so_tai_chinh`, phân tích cơ bản 5 trụ cột (chất lượng lợi nhuận, tiền mặt ròng, tài sản ẩn/liên kết, nghĩa vụ đất đai/CPH 2 lớp, quản trị & bên liên quan) và gửi các số liệu kế toán đầu vào thô vào công cụ này. Máy chủ sẽ tự động tính P/E Lõi Thực Tế, Điểm Phòng thủ (Cấp 1), Điểm Xếp hạng Chuẩn hóa (Cấp 2), Điểm Mở khóa Toàn diện (Cấp 3), Vùng giá 150đ/200đ, Bảng nhạy G-Score cá nhân và Bảng mô phỏng lãi kép 100 triệu đồng. (Đặc quyền Hội viên VIP).',
    {
      symbol: z
        .string()
        .min(2)
        .max(6)
        .describe('Mã cổ phiếu cần chấm điểm (VD: "HPG", "FPT", "VNM").'),
      currentPriceK: z
        .number()
        .positive()
        .optional()
        .describe('Thị giá hiện tại (nghìn VNĐ/cp, VD: 28.5 cho 28.500đ). Bỏ trống để máy chủ tự lấy thị giá live hôm nay.'),
      currentSharesMillion: z
        .number()
        .positive()
        .optional()
        .describe('Số lượng cổ phiếu đang lưu hành hiện tại (triệu CP). Bỏ trống để máy chủ tự tra cứu.'),
      annualCashDividendVnd: z
        .number()
        .min(0)
        .describe('Cổ tức tiền mặt dự kiến hàng năm (VNĐ/cp, VD: 2000 cho 2.000đ/cp; ghi 0 nếu không chia cổ tức tiền mặt).'),
      projectedNetProfitBillion: z
        .number()
        .min(0)
        .describe('LNST Hợp nhất dự phóng hàng năm (tỷ VNĐ) — dùng tính Earnings Yield thực tế (đã loại phần bất thường một lần).'),
      coreNetProfitExInterestBillion: z
        .number()
        .optional()
        .describe('LNST cốt lõi dự phóng đã trừ lãi tiền gửi ròng (tỷ VNĐ, tùy chọn) — dùng tính P/E Lõi Thực Tế.'),
      kRoicTier: z
        .enum(['HIGH_GROWTH', 'SOLID_COMPOUNDER', 'LOW_IDLE_CASH'])
        .describe(
          'Phân nhóm hiệu quả tái đầu tư lợi nhuận giữ lại: HIGH_GROWTH (ROE/ROIC > 20%, tăng trưởng lợi nhuận 2 chữ số), SOLID_COMPOUNDER (ROIC 12–20%, tài sản tạo dòng tiền vững chắc như nhà xưởng KCN đất sạch), LOW_IDLE_CASH (chủ yếu gửi ngân hàng lãi thấp 4–6% hoặc đầu tư kém hiệu quả).'
        ),
      proposedKRoic: z
        .number()
        .min(0.5)
        .max(1.2)
        .optional()
        .describe('Hệ số hiệu quả tái đầu tư đề xuất (0.50 – 1.20, tùy chọn; máy chủ sẽ kiểm soát theo khung phân nhóm).'),
      netCashBillion: z
        .number()
        .describe('Tiền mặt ròng Net Cash = (Tiền + TĐ tiền + ĐTTC ngắn hạn HTM) - Tổng nợ vay ngắn & dài hạn (tỷ VNĐ; số âm nếu Net Debt).'),
      liquidAssociatesBillion: z
        .number()
        .min(0)
        .optional()
        .describe('Giá trị hợp lý danh mục công ty liên kết / đầu tư thanh khoản trả cổ tức đều (tỷ VNĐ, mặc định 0).'),
      pendingLandNetRnavBillion: z
        .number()
        .min(0)
        .optional()
        .describe('Net RNAV quỹ đất dự án chờ khai thác sau khi đã trừ nghĩa vụ đất đai 2 lớp: nộp NSNN & GPMB/hạ tầng (tỷ VNĐ, mặc định 0).'),
      sotpNormalizedBillion: z
        .number()
        .min(0)
        .optional()
        .describe('Tổng giá trị SOTP Chuẩn hóa toàn doanh nghiệp sau khi nhân trọng số thực thi W_catalyst (tỷ VNĐ, tùy chọn nếu đã truyền sotpNormalizedPerShareK).'),
      sotpNormalizedPerShareK: z
        .number()
        .min(0)
        .optional()
        .describe('Giá trị SOTP Chuẩn hóa trên mỗi cổ phiếu (nghìn VNĐ/cp, VD: 42.5 cho 42.500đ/cp).'),
      fullRnavPerShareK: z
        .number()
        .min(0)
        .optional()
        .describe('Giá trị RNAV Cơ sở toàn diện trên mỗi cổ phiếu khi tháo gỡ 100% pháp lý dự án (nghìn VNĐ/cp, dùng cho Cấp độ 3 Mở khóa Toàn diện).'),
      gScore: z
        .number()
        .min(0)
        .max(1.2)
        .optional()
        .describe('Hệ số Quản trị & Bảo toàn vốn G-Score theo đánh giá cá nhân của người dùng (0.00 đến 1.20; mặc định 1.00).'),
      governanceNote: z
        .string()
        .max(300)
        .optional()
        .describe('Ghi chú ngắn 1–2 câu về giao dịch bên liên quan, lịch sử cổ tức tiền mặt, pha loãng ESOP.'),
    },
    async (args) => {
      try {
        const text = await handleTier2BlackBoxClassic(args, callerCtx)
        return {
          content: [{ type: 'text', text }],
        }
      } catch (err: unknown) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Lỗi tính điểm định giá cho ${args.symbol}: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
        }
      }
    }
  )

  return server
}
