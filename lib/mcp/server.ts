// ─────────────────────────────────────────────────────────────────────────────
// lib/mcp/server.ts — Remote MCP Server for Google Gemini, Claude & ChatGPT
// Kiến trúc tinh gọn 3 công cụ tối ưu cho phân tích doanh nghiệp sâu:
//   1. tra_cuu_ho_so_tai_chinh     — Trọn gói 360° cho 1 doanh nghiệp (BCTC, BCTN, AGM,
//                                    Nghiên cứu AI, Giá/PE/PB/ROE, CBTT, Giao dịch nội bộ,
//                                    Quỹ mở nắm giữ & tự động đính kèm chuyên ngành đặc thù)
//   2. so_sanh_co_phieu            — So sánh đối đầu 2-5 mã cổ phiếu
//   3. du_lieu_thi_truong_va_vi_mo — Tổng quan ngành (Cảng biển, XNK, Quỹ mở, Điện,
//                                    Thủy sản), Giá hàng hóa/cước tàu, Vĩ mô & CBTT thị trường
// ─────────────────────────────────────────────────────────────────────────────

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { buildStockAiBundle } from '@/lib/ai-bundle-service'
import { getStock, upside } from '@/lib/data'
import { getEnrichedScreenerStocks, type ScreenerStockItem } from '@/lib/screener-data-service'
import { getBctnReportAsync } from '@/lib/bctn-service'
import { fmtBillion, fmtNum, fmtPct, fmtPrice } from '@/lib/format'

export function createDulieudautuMcpServer() {
  const server = new McpServer({
    name: 'dulieudautu.com',
    version: '2.0.0',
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
    'Tra cứu dữ liệu tổng quan toàn ngành, vĩ mô và thị trường (không phải phân tích 1 cổ phiếu): Cảng biển (sản lượng DWT, lượt tàu, cầu bến, giá cước), Xuất nhập khẩu Hải quan, 69 Quỹ mở (khẩu vị & hiệu suất), Ngành Điện, Ngành Thủy sản, Kinh tế Vĩ mô Việt Nam (GDP, CPI, PMI, Tín dụng, Cung tiền), Giá hàng hóa thế giới & Cước tàu BDI/WCI, và Công bố thông tin / Giao dịch nội bộ toàn thị trường.',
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
        .describe('Mã cổ phiếu hoặc mã quỹ tùy chọn (vd: GMD, HAH, VHC, REE, DCDS, VEOF). Bỏ trống để xem tổng quan cả ngành/thị trường.'),
      query: z
        .string()
        .max(60)
        .optional()
        .describe('Từ khóa lọc hoặc slug chỉ tiêu vĩ mô tùy chọn (vd: "gdp-thuc", "chi-so-gia-cpi", "tin-dung", "pmi-san-xuat", "CO_TUC", "NOI_BO", "thủy điện").'),
    },
    async ({ linhVuc, symbol, query }) => {
      try {
        const { handleMarketDomainQuery } = await import('./sector-tools')
        const text = await handleMarketDomainQuery({ linhVuc, symbol, query })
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

  return server
}
