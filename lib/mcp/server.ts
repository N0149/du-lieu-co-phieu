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
//   5. tinh_diem_dinh_gia_v3       — Tầng 2 (VIP): Hộp đen toán học V3.0 trên VPS cho mọi mã
//                                    chưa chấm (100% dùng AI của khách đọc BCTC, khóa kín công thức)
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
  handleTier2BlackBoxV3,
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
        .describe('Loại tài liệu ưu tiên: "TAT_CA" (mặc định - đính kèm toàn bộ hồ sơ + tin tức + chuyên ngành), hoặc "BCTN" nếu chỉ muốn đọc riêng Báo Cáo Thường Niên.'),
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

        // Mặc định: Chạy song song gói tài liệu gốc + bổ sung 360° (giá live, PE/PB, CBTT, nội bộ, quỹ mở, đặc thù ngành)
        const [{ buildStockAutoEnrichment }, bundle] = await Promise.all([
          import('./sector-tools'),
          buildStockAiBundle(sym),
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

  // 3. Tool: Dữ liệu Toàn Ngành, Dòng Tiền, Hàng Hóa, Sự Kiện Thị Trường & Kinh Tế Vĩ Mô
  server.tool(
    'du_lieu_thi_truong_va_vi_mo',
    'Tra cứu dữ liệu tổng quan toàn ngành, vĩ mô và thị trường (không phải phân tích 1 cổ phiếu): Cảng biển (sản lượng DWT, lượt tàu, cầu bến, giá cước), Xuất nhập khẩu Hải quan TCHQ (Cán cân XNK tách Tổng/FDI/Trong nước, 92 mặt hàng chính & 66 mặt hàng FDI gồm Trị giá USD/%YoY/Sản lượng/Đơn giá bình quân, 64 Tỉnh/Thành phố, 644 hồ sơ chuỗi giá trị DN + tự động gắn số liệu TCHQ thực tế cho mã Tier A), 69 Quỹ mở (khẩu vị & hiệu suất), Ngành Điện, Ngành Thủy sản, Kinh tế Vĩ mô Việt Nam (đầy đủ 17 chỉ tiêu chi tiết theo ngành/nhóm con: Tín dụng, Cung tiền M2, Huy động, OMO SBV, GDP thực/danh nghĩa, CPI & lạm phát cơ bản, PMI, IIP, Bán lẻ, Đầu tư công NSNN, Vốn đầu tư toàn XH/FDI, Đăng ký DN, XNK, Nợ Chính phủ — hỗ trợ chọn đúng khung Tháng/Quý/Năm, Giá trị/% YoY/% QoQ, lọc dòng subMetric & số kỳ periods để tiết kiệm token), Giá hàng hóa thế giới & Cước tàu BDI/WCI, và Công bố thông tin / Giao dịch nội bộ toàn thị trường.',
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
          'SU_KIEN_THI_TRUONG',
        ])
        .describe(
          'Lĩnh vực cần tra cứu: CANG_BIEN, XUAT_NHAP_KHAU, QUY_MO, NGANH_DIEN, THUY_SAN, VI_MO, HANG_HOA, hoặc SU_KIEN_THI_TRUONG.'
        ),
      symbol: z
        .string()
        .max(20)
        .optional()
        .describe('Mã cổ phiếu hoặc mã quỹ tùy chọn (vd: GMD, HAH, VHC, HPG, DPM, REE, DCDS, VEOF). Với XUAT_NHAP_KHAU sẽ trả hồ sơ chuỗi giá trị DN kèm bảng số liệu Hải quan TCHQ thực tế của mặt hàng liên quan. Bỏ trống để xem tổng quan cả ngành/thị trường.'),
      query: z
        .string()
        .max(120)
        .optional()
        .describe(
          'Từ khóa lọc hoặc chỉ tiêu (hỗ trợ tối đa 3 mục cách nhau dấu phẩy). VD cho VI_MO: "tin-dung", "dư nợ tín dụng", "gdp-thuc", "cung-tien, huy-dong, tin-dung". VD cho XUAT_NHAP_KHAU: "thủy sản", "sắt thép, phôi thép", "phân bón", "fdi điện thoại", "Bắc Ninh", "top tỉnh", "top xuất khẩu". VD khác: "CO_TUC", "NOI_BO", "thủy điện".'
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
    'CÔNG CỤ ĐẦU TIÊN CẦN GỌI khi người dùng hỏi chấm điểm, xếp hạng hoặc so sánh điểm định giá cổ phiếu (hỗ trợ 1 đến 5 mã). Tự động tra kho nghiên cứu đã chấm sẵn của dulieudautu.com và tính lại điểm động chính xác theo thị giá trực tiếp hôm nay, kèm giá mục tiêu 5 năm, giá mua tối đa (140đ/180đ), bảng nhạy G-Score (0.70/0.85/1.00) và mô phỏng 100 triệu đồng. Nếu mã chưa có trong kho chấm sẵn, hệ thống sẽ hướng dẫn AI đọc hồ sơ qua `tra_cuu_ho_so_tai_chinh` và gửi số liệu kế toán thô vào `tinh_diem_dinh_gia_v3`. (Đặc quyền Hội viên VIP).',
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
        .describe('Danh sách 2–5 mã cổ phiếu cần so sánh bảng điểm định giá ngang hàng (VD: ["DRI", "LHG", "DPR"]).'),
      customGScore: z
        .number()
        .min(0)
        .max(1.2)
        .optional()
        .describe('Tùy chọn mức hệ số quản trị G-Score theo khẩu vị người dùng (0.70, 0.85 hoặc 1.00). Bỏ trống để dùng mức mặc định của báo cáo.'),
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

  // 5. Tool TẦNG 2 (VIP): Hộp đen Toán học V3.0 chạy trên VPS cho các mã chưa chấm sẵn
  server.tool(
    'tinh_diem_dinh_gia_v3',
    'Động cơ tính điểm định giá độc quyền (Black-Box Engine) chạy trên máy chủ dulieudautu.com dành cho mã cổ phiếu CHƯA có trong kho `cham_diem_co_phieu` hoặc khi cần chấm lại với giả định mới. Quy trình: AI đọc BCTC/BCTN/AGM qua `tra_cuu_ho_so_tai_chinh`, phân tích cơ bản và bóc tách các số liệu kế toán thô (LNST lõi đã trừ Quỹ KTPL & loại lãi tiền gửi/liên kết tách riêng, cổ tức tiền mặt 5 năm, tiền mặt ròng tự do, tài sản ngoài lõi, giá sàn kịch bản xấu, mức quản trị) rồi gửi vào công cụ này. Máy chủ sẽ tự động chạy toàn bộ hệ thống chấm điểm độc quyền và trả về Điểm Gốc, Điểm Xếp Hạng Cuối Cùng, Giá Mục Tiêu 5 Năm, Giá Mua Tối Đa, Bảng nhạy G-Score và Bảng mô phỏng 100 triệu đồng. (Đặc quyền Hội viên VIP).',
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
      year5DilutedSharesMillion: z
        .number()
        .positive()
        .optional()
        .describe('Số lượng cổ phiếu pha loãng dự kiến Năm 5 nếu có ESOP / phát hành thêm (triệu CP). Mặc định bằng số CP hiện tại.'),
      businessProfile: z
        .enum([
          'SUPER_GROWTH',
          'QUALITY_GROWTH_DEFENSIVE',
          'SLOW_GROWTH_DIVIDEND',
          'CYCLICAL_TURNAROUND',
        ])
        .describe(
          'Phân nhóm mô hình kinh doanh: SUPER_GROWTH (tăng trưởng mạnh ROIC cao), QUALITY_GROWTH_DEFENSIVE (tăng trưởng khá/phòng thủ chất lượng/KCN/cảng/hạ tầng tốt), SLOW_GROWTH_DIVIDEND (tăng trưởng chậm/bò sữa cổ tức), hoặc CYCLICAL_TURNAROUND (chu kỳ hàng hóa/xây lắp biên mỏng/tái cấu trúc).'
        ),
      proposedExitPe: z
        .number()
        .positive()
        .optional()
        .describe('P/E lõi hợp lý Năm 5 dự kiến (tùy chọn; máy chủ sẽ tự động kiểm định kỷ luật theo nhóm ngành).'),
      yearlyCoreNpatBillion: z
        .array(z.number())
        .length(5)
        .optional()
        .describe('Chuỗi LNST lõi thực thuộc cổ đông từng năm Năm 1 -> Năm 5 (tỷ VNĐ) — đã trừ Quỹ KTPL, đã loại thu nhập bất thường, lãi tiền gửi ròng & lãi liên kết tách riêng ngoài lõi.'),
      coreNpatYear5Billion: z
        .number()
        .describe('LNST lõi thực thuộc cổ đông dự phóng Năm 5 (tỷ VNĐ) — đã trừ Quỹ KTPL và chống tính trùng tài sản ngoài lõi. Với nhóm chu kỳ phải dùng mức chuẩn hóa xuyên chu kỳ, không dùng đỉnh chu kỳ.'),
      defensiveCoreNpatYear5Billion: z
        .number()
        .optional()
        .describe('LNST lõi Năm 5 ở kịch bản phòng thủ thận trọng (tỷ VNĐ, tùy chọn).'),
      annualCashDividendsVnd: z
        .array(z.number().min(0))
        .min(1)
        .max(5)
        .describe('Cổ tức tiền mặt dự kiến trước thuế từng năm Năm 1 -> Năm 5 (đơn vị: VNĐ/cp, VD: [1500, 1500, 2000, 2000, 2500]). Nếu không trả cổ tức ghi [0, 0, 0, 0, 0].'),
      year5FreeNetCashBillion: z
        .number()
        .describe('Tiền mặt ròng tự do dự kiến cuối Năm 5 (tỷ VNĐ, sau đối soát dòng tiền FCF - Capex mở rộng - Cổ tức - nghĩa vụ CPH/KTPL). Số dương = Net Cash tự do (đã trừ tiền người mua trả trước bị khóa); số âm = còn Net Debt (đã cộng lãi vay quá hạn treo).'),
      excessIdleCashIncreaseBillion: z
        .number()
        .min(0)
        .optional()
        .describe('Phần tiền mặt dư thừa tăng thêm trong 5 năm bị đọng nhàn rỗi không tái đầu tư ROIC cao và không chia cổ tức (tỷ VNĐ). Mặc định 0.'),
      cashDragSeverity: z
        .enum(['NONE', 'MODERATE', 'SEVERE'])
        .optional()
        .describe('Mức độ tồn đọng tiền mặt kém hiệu quả (NONE: chia cổ tức tốt/tái đầu tư hiệu quả; MODERATE: giữ tiền dư thừa khá lớn; SEVERE: bẫy tiền mặt lãi cao cổ tức rất thấp).'),
      nonCoreAssetsYear5WeightedBillion: z
        .number()
        .min(0)
        .describe('Tổng giá trị Tài sản ngoài lõi chuẩn hóa Năm 5 đã nhân xác suất thực thi (tỷ VNĐ: cổ phần công ty liên kết tách riêng khỏi LNST lõi, quỹ đất/dự án sạch sau nghĩa vụ đất đai 2 lớp). Ghi 0 nếu không có.'),
      bullExtraCatalystBillion: z
        .number()
        .min(0)
        .optional()
        .describe('Giá trị mở khóa thêm ở Kịch bản Tích cực Cấp độ 3 nếu dự án/quỹ đất/catalyst hoàn thành toàn phần (tỷ VNĐ, tùy chọn).'),
      bearCaseFloorPriceK: z
        .number()
        .positive()
        .optional()
        .describe('Giá sàn kịch bản xấu ngắn hạn 12–18 tháng (nghìn VNĐ/cp, giả lập LNST lõi giảm 25–35% hoặc về đáy chu kỳ, tài sản ẩn tính 0đ).'),
      governanceTier: z
        .enum(['KNOCKOUT', 'WEAK_FLAWS', 'GOOD_AVERAGE', 'EXCELLENT'])
        .describe(
          'Mức thẩm định quản trị đối với cổ đông nhỏ lẻ: KNOCKOUT (gian lận BCTC/rút ruột/pha loãng ác ý lặp lại/nguy cơ vỡ nợ thực sự), WEAK_FLAWS (có vết lớn: chậm cổ tức, KTPL >15–20%, công nợ kẹt >30% VCSH, đầu tư ngoài ngành thua lỗ), GOOD_AVERAGE (làm ăn thật ổn định, còn điểm trừ nhẹ KTPL 10–15% hoặc giữ tiền thụ động), EXCELLENT (minh bạch xuất sắc, cổ tức đều đúng hẹn, KTPL <10%, không pha loãng).'
        ),
      governanceNote: z
        .string()
        .max(300)
        .optional()
        .describe('Tóm tắt 1–2 câu căn cứ pháp y từ BCTC/AGM cho mức quản trị đã chọn.'),
      isCyclicalMidCycleNormalized: z
        .boolean()
        .optional()
        .describe('Xác nhận đã chuẩn hóa lợi nhuận xuyên chu kỳ nếu doanh nghiệp thuộc nhóm chu kỳ.'),
    },
    async (args) => {
      try {
        const text = await handleTier2BlackBoxV3(args, callerCtx)
        return {
          content: [{ type: 'text', text }],
        }
      } catch (err: unknown) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Lỗi tính điểm định giá V3 cho ${args.symbol}: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
        }
      }
    }
  )

  return server
}
