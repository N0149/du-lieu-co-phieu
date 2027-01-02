import fs from 'node:fs'
import path from 'node:path'
import { getStockByTicker, getLocalCoreCard } from '@/lib/longlivestock'
import { getStock, upside, marginOfSafety } from '@/lib/data'
import { getLocalFinancialStatements } from '@/lib/financial-statements-db'
import { fmtBillion, fmtNum, fmtPct, fmtPrice } from '@/lib/format'
import { ensureFreshR2Manifest, fetchR2Text, listR2KeysByPrefix } from './r2-client'

export interface AttachedStockDoc {
  filename: string
  category: string
  sizeKb: string
  rawMarkdown: string
}

export interface AiBundleResult {
  symbol: string
  companyName: string
  exchange: string
  sector: string
  updatedDate: string
  markdownContent: string
  compactPrompt: string
  attachedFiles: Array<{
    filename: string
    category: string
    sizeKb: string
  }>
  pdfLinks: Array<{
    title: string
    docType: string
    publishedAt: string
    url: string
  }>
  metrics: {
    price?: number
    rnav?: number
    pe?: number
    pb?: number
    dividendYield?: number
    marketCap?: number
  }
}

/** Chuẩn hóa số tiền về đơn vị Tỷ VNĐ */
function toBillion(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return '—'
  if (Math.abs(val) > 100_000_000) {
    const bil = val / 1_000_000_000
    return bil.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
  }
  return Number(val).toLocaleString('vi-VN', { maximumFractionDigits: 1 })
}

/** Trích xuất bảng tóm tắt KQKD các quý gần nhất */
export function formatQuarterKqkdTable(symbol: string): string {
  const quarter = getLocalFinancialStatements(symbol, 'quarter')
  if (!quarter || !quarter.fiscalDates || quarter.fiscalDates.length === 0) return ''

  const dates = quarter.fiscalDates.slice(-4)
  const dateHeaders = dates.map((d) => {
    const m = d.match(/(\d{4})-(\d{2})/)
    if (m) {
      const q = Math.ceil(parseInt(m[2]) / 3)
      return `Q${q}/${m[1].substring(2)}`
    }
    return d
  })
  const startIdx = quarter.fiscalDates.length - dates.length

  const targetKeywords = [
    { key: 'Doanh thu thuần', pattern: /doanh thu thuần|doanh thu bán hàng/i },
    { key: 'Lợi nhuận gộp', pattern: /lợi nhuận gộp/i },
    { key: 'LNTT', pattern: /lợi nhuận trước thuế/i },
    { key: 'LNST cổ đông mẹ', pattern: /cổ đông công ty mẹ|cổ đông mẹ/i },
  ]

  const rows: string[] = []
  rows.push(`| Chỉ tiêu KQKD (Tỷ VNĐ) | ${dateHeaders.join(' | ')} |`)
  rows.push(`|:---|${dateHeaders.map(() => '---:').join('|')}|`)

  for (const item of targetKeywords) {
    const match = quarter.kqkd.find((r) => item.pattern.test(r[0]))
    if (match) {
      const vals = dates.map((_, i) => toBillion(match[3 + startIdx + i] as number))
      rows.push(`| **${item.key}** | ${vals.join(' | ')} |`)
    }
  }

  return rows.join('\n')
}

/**
 * Quét toàn bộ tài liệu gốc (.md) trong hệ thống mang tên mã cổ phiếu đó:
 * - Thuyết minh BCTC Quý 3/2026
 * - Thuyết minh BCTC Bán Niên 2026
 * - Báo Cáo Thường Niên (BCTN 2025/2026)
 * - Tài liệu ĐHĐCĐ AGM 2026, 2025
 * - Nghiên cứu chuyên sâu AI & Định giá
 * Tuyệt đối chỉ đọc file có tên bắt đầu bằng mã cổ phiếu (${SYM}_ hoặc ${sym}-)
 */
export function getAttachedDocumentsForStock(tickerSymbol: string): AttachedStockDoc[] {
  const sym = tickerSymbol.toUpperCase().trim()
  const symLower = tickerSymbol.toLowerCase().trim()
  const docs: AttachedStockDoc[] = []
  const seenFilenames = new Set<string>()

  const targetDirs = [
    { dir: path.join(process.cwd(), 'content', 'bctc', 'BCTC_2026'), cat: 'Thuyết minh BCTC Năm 2026 (Kiểm toán)' },
    { dir: path.join(process.cwd(), 'content', 'bctc', 'Quy_4_2026'), cat: 'Thuyết minh BCTC Quý 4/2026' },
    { dir: path.join(process.cwd(), 'content', 'bctc', 'Quy_3_2026'), cat: 'Thuyết minh BCTC Quý 3/2026' },
    { dir: path.join(process.cwd(), 'content', 'bctc', 'Ban_Nien_2026'), cat: 'Thuyết minh BCTC Bán Niên 2026' },
    { dir: path.join(process.cwd(), 'content', 'bctc', 'BCTC_2025'), cat: 'Thuyết minh BCTC Năm 2025 (Kiểm toán)' },
    { dir: path.join(process.cwd(), 'content', 'agm', '2027'), cat: 'Tài liệu ĐHĐCĐ AGM 2027' },
    { dir: path.join(process.cwd(), 'content', 'agm', '2026'), cat: 'Tài liệu ĐHĐCĐ AGM 2026' },
    { dir: path.join(process.cwd(), 'content', 'agm', '2025'), cat: 'Tài liệu ĐHĐCĐ AGM 2025' },
    { dir: path.join(process.cwd(), 'content', 'nghien_cuu_ai'), cat: 'Nghiên cứu chuyên sâu AI & Định giá' },
  ]

  // Quét các thư mục Báo Cáo Thường Niên (content/bctn/{year})
  const bctnBase = path.join(process.cwd(), 'content', 'bctn')
  if (fs.existsSync(/*turbopackIgnore: true*/ bctnBase)) {
    try {
      const yearDirs = fs
        .readdirSync(/*turbopackIgnore: true*/ bctnBase)
        .filter((d) => !isNaN(Number(d)))
        .sort((a, b) => Number(b) - Number(a))
      for (const y of yearDirs) {
        targetDirs.push({
          dir: path.join(bctnBase, y),
          cat: `Báo Cáo Thường Niên Năm ${y} (BCTN)`,
        })
      }
    } catch {
      // ignore
    }
  }

  // Quét thêm thư mục BCTN ngoài nếu cấu hình qua biến môi trường EXTERNAL_BCTN_DIR (không hardcode ổ đĩa cục bộ)
  const externalBctnDir = process.env.EXTERNAL_BCTN_DIR?.trim()
  if (externalBctnDir && fs.existsSync(/*turbopackIgnore: true*/ externalBctnDir)) {
    targetDirs.push({
      dir: externalBctnDir,
      cat: 'Báo Cáo Thường Niên (BCTN)',
    })
  }

  for (const target of targetDirs) {
    if (!fs.existsSync(/*turbopackIgnore: true*/ target.dir)) continue
    try {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ target.dir)
      for (const f of files) {
        if (!f.endsWith('.md')) continue
        const fileKey = f.toUpperCase()
        if (seenFilenames.has(fileKey)) continue

        const u = f.toUpperCase()
        const l = f.toLowerCase()
        const matchUpper = u.startsWith(sym + '_') || u.startsWith(sym + '-') || u.startsWith(sym + '.')
        const matchLower = l.startsWith(symLower + '-') || l.startsWith(symLower + '_')
        if (matchUpper || matchLower) {
          const fullPath = path.join(/*turbopackIgnore: true*/ target.dir, f)
          const stat = fs.statSync(/*turbopackIgnore: true*/ fullPath)
          const content = fs.readFileSync(/*turbopackIgnore: true*/ fullPath, 'utf8')
          seenFilenames.add(fileKey)
          docs.push({
            filename: f,
            category: target.cat,
            sizeKb: (stat.size / 1024).toFixed(1),
            rawMarkdown: content,
          })
        }
      }
    } catch {
      // Bỏ qua lỗi đọc từng file
    }
  }

  return docs
}

function classifyR2Category(key: string): string {
  if (key.startsWith('content/bctc/BCTC_2026/')) return 'Thuyết minh BCTC Năm 2026 (Kiểm toán)'
  if (key.startsWith('content/bctc/Quy_4_2026/')) return 'Thuyết minh BCTC Quý 4/2026'
  if (key.startsWith('content/bctc/Quy_3_2026/')) return 'Thuyết minh BCTC Quý 3/2026'
  if (key.startsWith('content/bctc/Ban_Nien_2026/')) return 'Thuyết minh BCTC Bán Niên 2026'
  if (key.startsWith('content/bctc/BCTC_2025/')) return 'Thuyết minh BCTC Năm 2025 (Kiểm toán)'
  if (key.startsWith('content/bctc/')) return 'Thuyết minh BCTC'
  const bctnMatch = key.match(/^content\/bctn\/(\d+)\//)
  if (bctnMatch) return `Báo Cáo Thường Niên Năm ${bctnMatch[1]} (BCTN)`
  const agmMatch = key.match(/^content\/agm\/(\d+)\//)
  if (agmMatch) return `Tài liệu ĐHĐCĐ AGM ${agmMatch[1]}`
  if (key.startsWith('content/nghien_cuu_ai/')) return 'Nghiên cứu chuyên sâu AI & Định giá'
  return 'Tài liệu doanh nghiệp'
}

export async function getAttachedDocumentsForStockAsync(tickerSymbol: string): Promise<AttachedStockDoc[]> {
  const sym = tickerSymbol.toUpperCase().trim()
  const symLower = tickerSymbol.toLowerCase().trim()
  const docs = getAttachedDocumentsForStock(sym)
  const seenFilenames = new Set(docs.map((d) => d.filename.toUpperCase()))

  await ensureFreshR2Manifest()
  const r2Keys = listR2KeysByPrefix('content/').filter((k) => {
    if (!k.endsWith('.md')) return false
    const f = path.basename(k)
    if (seenFilenames.has(f.toUpperCase())) return false
    const u = f.toUpperCase()
    const l = f.toLowerCase()
    return (
      u.startsWith(sym + '_') ||
      u.startsWith(sym + '-') ||
      u.startsWith(sym + '.') ||
      l.startsWith(symLower + '-') ||
      l.startsWith(symLower + '_')
    )
  })

  if (r2Keys.length > 0) {
    const fetched = await Promise.all(
      r2Keys.map(async (key) => {
        const content = await fetchR2Text(key)
        if (!content) return null
        const filename = path.basename(key)
        return {
          filename,
          category: classifyR2Category(key),
          sizeKb: (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1),
          rawMarkdown: content,
        } as AttachedStockDoc
      })
    )
    for (const item of fetched) {
      if (item && !seenFilenames.has(item.filename.toUpperCase())) {
        seenFilenames.add(item.filename.toUpperCase())
        docs.push(item)
      }
    }
  }

  return docs
}

export type AiBundleDocType = 'TAT_CA' | 'BCTC' | 'BCTN' | 'AGM' | 'AI_RESEARCH'

export interface AiBundleOptions {
  docType?: AiBundleDocType
  maxTotalChars?: number
}

function matchesDocType(doc: AttachedStockDoc, docType: AiBundleDocType): boolean {
  if (docType === 'TAT_CA') return true
  const cat = doc.category.toUpperCase()
  if (docType === 'BCTC') return cat.includes('BCTC')
  if (docType === 'BCTN') return cat.includes('BCTN') || cat.includes('THƯỜNG NIÊN')
  if (docType === 'AGM') return cat.includes('AGM') || cat.includes('ĐHĐCĐ')
  if (docType === 'AI_RESEARCH') return cat.includes('NGHIÊN CỨU')
  return true
}

/**
 * Hàm chính: Tạo gói dữ liệu AI đính kèm trực tiếp các tài liệu bóc tách của mã cổ phiếu
 * Mô phỏng trải nghiệm kéo thả/đính kèm trực tiếp file vào khung chat Gemini
 */
export async function buildStockAiBundle(
  tickerSymbol: string,
  options: AiBundleOptions = {}
): Promise<AiBundleResult> {
  const sym = tickerSymbol.toUpperCase().trim()
  const docType: AiBundleDocType = options.docType || 'TAT_CA'
  const maxTotalChars = options.maxTotalChars ?? (docType === 'TAT_CA' ? 180_000 : 240_000)
  const todayStr = new Date().toLocaleDateString('vi-VN')

  // 1. Dữ liệu thông tin cơ bản & định giá từ cơ sở dữ liệu
  const manifestStock = getStockByTicker(sym)
  const legacyStock = getStock(sym)
  const coreCard = getLocalCoreCard(sym)
  const companyProfile = coreCard?.snippet || coreCard?.subtitle || ''

  const companyName = manifestStock?.n || legacyStock?.name || sym
  const exchange = manifestStock?.e || legacyStock?.exchange || 'HOSE/HNX/UPCOM'
  const sector = manifestStock?.s || legacyStock?.sector || 'Chưa phân loại'

  const marketPrice = legacyStock?.marketPrice ?? (manifestStock?.px != null ? manifestStock.px : undefined)
  const rnav = legacyStock?.rnav
  const mos = legacyStock ? marginOfSafety(legacyStock) : undefined
  const up = legacyStock ? upside(legacyStock) : undefined
  const pe = legacyStock?.forwardPE ?? (manifestStock?.pe != null ? manifestStock.pe : undefined)
  const pb = manifestStock?.pb != null ? manifestStock.pb : undefined
  const divYield = legacyStock?.dividendYield ?? (manifestStock?.dy != null ? manifestStock.dy : undefined)
  const marketCap = legacyStock?.marketCap ?? (manifestStock?.cap != null ? manifestStock.cap : undefined)

  const quarterKqkdTable = formatQuarterKqkdTable(sym)

  // 2. Quét chính xác các tài liệu mang tên mã cổ phiếu đó (Local -> R2 CDN fallback) & lọc theo docType
  const allDocs = await getAttachedDocumentsForStockAsync(sym)
  const attachedDocs = docType === 'TAT_CA' ? allDocs : allDocs.filter((d) => matchesDocType(d, docType))

  // 3. Danh sách tài liệu đính kèm
  const availableOtherNote =
    docType !== 'TAT_CA' && attachedDocs.length === 0 && allDocs.length > 0
      ? `\n\n> **Các tài liệu khác hiện có cho ${sym}**: ${allDocs.map((d) => `${d.filename} (${d.category})`).join(', ')}. Hãy gọi lại với \`docType: "TAT_CA"\` hoặc đúng loại tài liệu tương ứng.`
      : ''

  const docListSummary =
    attachedDocs.length > 0
      ? attachedDocs.map((d, i) => `${i + 1}. 📄 **${d.filename}** (${d.category} · ${d.sizeKb} KB)`).join('\n')
      : `_Hệ thống hiện chưa có tài liệu bóc tách văn bản (.md) khớp loại **${docType}** cho mã ${sym}._${availableOtherNote}`

  // 4. Nội dung chi tiết từng file đính kèm (có trần dung lượng chống tràn context AI)
  let remainingBudget = maxTotalChars
  const docSections = attachedDocs
    .map((doc, idx) => {
      const docsLeft = Math.max(1, attachedDocs.length - idx)
      const perDocBudget = Math.max(12_000, Math.floor(remainingBudget / docsLeft))
      let body = doc.rawMarkdown
      let truncatedNote = ''

      if (remainingBudget <= 0) {
        body = ''
        truncatedNote = `\n_[Tài liệu này được lược gọn để tối ưu bộ nhớ ngữ cảnh AI. Hãy gọi lại \`tra_cuu_ho_so_tai_chinh(symbol="${sym}", docType="...")\` với đúng loại \`BCTC\`, \`BCTN\`, \`AGM\` hoặc \`AI_RESEARCH\` để đọc trọn vẹn.]_`
      } else if (body.length > perDocBudget && body.length > remainingBudget) {
        const cutLen = Math.min(remainingBudget, perDocBudget)
        body = body.slice(0, cutLen)
        truncatedNote = `\n\n_[... Đã rút gọn phần cuối tài liệu ${doc.filename} (${doc.sizeKb} KB) để không vượt giới hạn phản hồi AI. Gọi lại với \`docType\` cụ thể (\`BCTC\` / \`BCTN\` / \`AGM\` / \`AI_RESEARCH\`) để đọc trọn vẹn tài liệu này.]_`
      }

      remainingBudget = Math.max(0, remainingBudget - body.length)

      return [
        `================================================================================`,
        `📎 [TÀI LIỆU ĐÍNH KÈM ${idx + 1}/${attachedDocs.length}]: ${doc.filename}`,
        `📁 Phân loại: ${doc.category} (${doc.sizeKb} KB)`,
        `================================================================================`,
        body + truncatedNote,
      ].join('\n')
    })
    .join('\n\n')

  // 5. Ghép thành Markdown hoàn chỉnh như đính kèm file vào khung chat
  const bundleMarkdown = `# 📎 TÀI LIỆU ĐÍNH KÈM TỰ ĐỘNG CHO MÃ CỔ PHIẾU: ${sym} - ${companyName}
*Nguồn dữ liệu bóc tách: [dulieudautu.com](https://dulieudautu.com) · Cập nhật: ${todayStr}*

## 📂 DANH MỤC TÀI LIỆU ĐÃ ĐÍNH KÈM VÀO PHIÊN CHAT (${attachedDocs.length} tài liệu tìm thấy):
${docListSummary}

${docSections ? `\n${docSections}\n` : ''}

================================================================================
📊 TỔNG QUAN DOANH NGHIỆP & CHỈ SỐ CỐT LÕI: ${sym} (${companyName})
================================================================================
- **Mã cổ phiếu**: ${sym} | **Sàn niêm yết**: ${exchange} | **Ngành**: ${sector}
${companyProfile ? `- **Mô tả doanh nghiệp**: ${companyProfile}` : ''}
- **Thị giá hiện tại**: ${marketPrice != null ? fmtPrice(marketPrice) + ' nghìn VNĐ' : '—'}
- **Vốn hóa thị trường**: ${marketCap != null ? fmtBillion(marketCap) + ' tỷ VNĐ' : '—'}
- **Định giá P/E**: ${pe != null ? fmtNum(pe, 1) + 'x' : '—'} | **P/B**: ${pb != null ? fmtNum(pb, 1) + 'x' : '—'} | **Tỷ suất cổ tức tiền mặt**: ${divYield != null ? fmtNum(divYield, 1) + '%' : '—'}
${rnav != null ? `- **Định giá RNAV (Tài sản ngầm)**: ${fmtPrice(rnav)} nghìn VNĐ (Dư địa tăng: ${up != null ? fmtPct(up, 0) : '—'}, Biên an toàn MOS: ${mos != null ? fmtPct(mos, 0) : '—'})` : ''}

${quarterKqkdTable ? `\n### Bảng Tóm Tắt KQKD Các Quý Gần Nhất:\n${quarterKqkdTable}\n` : ''}

================================================================================
🎯 HƯỚNG DẪN TRẢ LỜI CHO AI (SYSTEM PROMPT):
1. **Trả lời đúng trọng tâm**: Trả lời trực tiếp câu hỏi của người dùng dựa trên các tài liệu đính kèm bên trên.
2. **Nếu người dùng hỏi về tài liệu**: Liệt kê rõ các tài liệu tìm thấy ở mục "DANH MỤC TÀI LIỆU ĐÃ ĐÍNH KÈM" và tóm lược ngắn gọn nội dung của từng file. Nếu chưa có file BCTC thì nêu rõ chỉ có tài liệu BCTN hay AGM (hoặc ngược lại).
3. **Nếu người dùng yêu cầu chấm điểm / phân tích**:
   - Đánh giá chất lượng kinh doanh & dòng tiền từ BCTC.
   - Đánh giá Ban Lãnh đạo & tính minh bạch với cổ đông nhỏ lẻ từ tài liệu AGM (đặc biệt là tỷ lệ trích Quỹ khen thưởng phúc lợi KTPL và thảo luận ĐHĐCĐ).
   - Đánh giá chiến lược dài hạn, kế hoạch sản xuất kinh doanh, cơ cấu ban điều hành và định hướng phát triển bền vững ESG từ Báo Cáo Thường Niên (BCTN).
   - Đưa ra kết luận và chấm điểm định giá tổng kết theo thang điểm chuẩn hóa:
     * Quy chuẩn: Benchmark lãi suất gửi tiết kiệm 10%/năm = 100 điểm.
     * Điểm ≥ 200: Siêu Hấp Dẫn (Cơ hội đầu tư xuất sắc, biên an toàn cao).
     * 150 - 200: Khả Quan (Doanh nghiệp tốt, định giá hợp lý).
     * 100 - 150: Theo Dõi (Bình thường hoặc cần chiết khấu thêm).
     * < 100: Kém Hấp Dẫn (Rủi ro cao hoặc định giá quá đắt).
`

  // 6. Compact prompt cho giao diện web
  const compactPrompt = `Bạn là Chuyên gia Phân tích Tài chính Cấp cao (CFA). Dưới đây là hồ sơ dữ liệu tài chính của mã **${sym} (${companyName})** từ dulieudautu.com:

- Mã: ${sym} (${exchange}) - Ngành: ${sector}
- Thị giá: ${marketPrice != null ? fmtPrice(marketPrice) : '—'}k | Vốn hóa: ${marketCap != null ? fmtBillion(marketCap) : '—'} tỷ | P/E: ${pe != null ? fmtNum(pe, 1) + 'x' : '—'} | Cổ tức: ${divYield != null ? fmtNum(divYield, 1) + '%' : '—'}
- Số tài liệu đính kèm tìm thấy: ${attachedDocs.length} tài liệu (${attachedDocs.map((d) => d.filename).join(', ') || 'Chưa có file .md'})
${quarterKqkdTable ? `\n${quarterKqkdTable}\n` : ''}

YÊU CẦU PHÂN TÍCH & CHẤM ĐIỂM:
Hãy giúp tôi phân tích chi tiết mã ${sym} và chấm điểm định giá theo thang điểm chuẩn (Benchmark 10% = 100đ).`

  return {
    symbol: sym,
    companyName,
    exchange,
    sector,
    updatedDate: todayStr,
    markdownContent: bundleMarkdown,
    compactPrompt,
    attachedFiles: attachedDocs.map((d) => ({
      filename: d.filename,
      category: d.category,
      sizeKb: d.sizeKb,
    })),
    pdfLinks: [],
    metrics: {
      price: marketPrice ?? undefined,
      rnav: rnav ?? undefined,
      pe: pe ?? undefined,
      pb: pb ?? undefined,
      dividendYield: divYield ?? undefined,
      marketCap: marketCap ?? undefined,
    },
  }
}
