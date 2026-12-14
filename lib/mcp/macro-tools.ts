// ─────────────────────────────────────────────────────────────────────────────
// lib/mcp/macro-tools.ts
// Tra cứu Kinh tế Vĩ mô Việt Nam đầy đủ 100% như web /vi-mo nhưng tối ưu token:
//   - Đủ 17/17 chỉ tiêu, đủ toàn bộ dòng thành phần (không cắt 6 dòng)
//   - Hỗ trợ đủ khung thời gian (monthly / quarterly / yearly) & kiểu giá trị (value / yoy / qoq / both)
//   - Gộp gọn Giá trị + % YoY trong cùng 1 ô cho bảng <= 12 dòng (giảm ~45% token so với 2 bảng)
//   - Hỗ trợ lọc đúng vùng dữ liệu qua subMetric, periods, đa chỉ tiêu (<= 3), tìm tiếng Việt có dấu & từ đồng nghĩa
// ─────────────────────────────────────────────────────────────────────────────

import {
  getMacroCatalog,
  getMacroSummary,
  getMacroIndicator,
  formatMacroValue,
  type MacroChildMetric,
  type MacroDataset,
  type MacroRecord,
} from '@/lib/macro-service'

export type MacroTimeFrame = 'monthly' | 'quarterly' | 'yearly'
export type MacroValueType = 'value' | 'yoy' | 'qoq' | 'both'

export interface ViMoQueryOptions {
  query?: string
  timeFrame?: MacroTimeFrame
  valueType?: MacroValueType
  subMetric?: string
  periods?: number
}

const TF_LABELS: Record<string, string> = {
  monthly: 'Theo Tháng',
  quarterly: 'Theo Quý',
  yearly: 'Theo Năm',
}

const VT_LABELS: Record<string, string> = {
  value: 'Giá trị gốc',
  yoy: '% Tăng trưởng YoY',
  qoq: '% Tăng trưởng QoQ',
  both: 'Giá trị gốc (+% YoY)',
}

// Từ đồng nghĩa chuẩn hóa (đã bỏ dấu & đ -> d) ánh xạ tới 17 slug vĩ mô
const MACRO_ALIASES: Record<string, string[]> = {
  'dau-tu-toan-xh': [
    'von dau tu toan xa hoi',
    'dau tu toan xa hoi',
    'dau tu xa hoi',
    'vdt toan xa hoi',
    'vdt phat trien toan xa hoi',
    'von dau tu phat trien',
  ],
  'dau-tu-nsnn': [
    'von dau tu nsnn',
    'dau tu nsnn',
    'dau tu cong',
    'giai ngan dau tu cong',
    'ngan sach nha nuoc',
    'von ngan sach',
    'nsnn',
  ],
  'dang-ky-kd': [
    'dang ky kinh doanh',
    'dang ky kd',
    'doanh nghiep thanh lap moi',
    'thanh lap doanh nghiep',
    'giai the doanh nghiep',
    'dn thanh lap moi',
    'dn moi',
  ],
  'cung-tien': [
    'cung tien m2',
    'cung tien',
    'm2',
    'm1',
    'phuong tien thanh toan',
  ],
  'huy-dong': [
    'tien gui khach hang',
    'huy dong von',
    'huy dong',
    'tien gui ngan hang',
    'tien gui',
  ],
  'tin-dung': [
    'du no tin dung',
    'tin dung nen kinh te',
    'tang truong tin dung',
    'cho vay nen kinh te',
    'tin dung',
    'du no',
  ],
  'bom-hut-rong': [
    'bom hut rong sbv',
    'bom hut rong',
    'thi truong mo',
    'bom hut',
    'omo',
    'sbv',
    'thanh khoan nhnn',
  ],
  'gdp-thuc': [
    'gdp thuc',
    'tong san pham quoc noi',
    'tang truong gdp',
    'tang truong kinh te',
    'gdp',
  ],
  'gdp-danh-nghia': [
    'gdp danh nghia',
    'quy mo gdp',
    'gdp gia hien hanh',
  ],
  'pmi-san-xuat': [
    'pmi san xuat',
    'pmi',
    'nha quan tri mua hang',
  ],
  iip: [
    'chi so san xuat cong nghiep',
    'san xuat cong nghiep',
    'iip',
  ],
  'ban-le-hang-hoa-dich-vu': [
    'ban le hang hoa va dich vu',
    'ban le hang hoa dich vu',
    'tong muc ban le',
    'ban le',
    'tieu dung',
  ],
  'chi-so-gia-cpi': [
    'chi so gia tieu dung',
    'chi so gia cpi',
    'chi so gia',
    'lam phat',
    'cpi',
  ],
  'gia-tri-xuat-khau': [
    'gia tri xuat khau',
    'kim ngach xuat khau',
    'xuat khau',
  ],
  'gia-tri-nhap-khau': [
    'gia tri nhap khau',
    'kim ngach nhap khau',
    'nhap khau',
  ],
  'can-can-xuat-nhap-khau': [
    'can can thuong mai xnk',
    'can can thuong mai',
    'can can xuat nhap khau',
    'can can xnk',
    'xuat sieu',
    'nhap sieu',
  ],
  'no-chinh-phu': [
    'no chinh phu',
    'vay no chinh phu',
    'no cong',
    'tai khoa',
  ],
}

// Các câu hỏi nhắm trực tiếp 1 dòng thành phần cụ thể -> tự thu gọn đúng vùng dữ liệu để tiết kiệm token
const SUB_METRIC_SHORTCUTS: Array<{
  phrase: string
  slug: string
  subMetric: string
  preferredValueType?: MacroValueType
}> = [
  { phrase: 'lam phat co ban', slug: 'chi-so-gia-cpi', subMetric: 'Lạm phát cơ bản', preferredValueType: 'yoy' },
  { phrase: 'no nuoc ngoai', slug: 'no-chinh-phu', subMetric: 'Nợ nước ngoài' },
  { phrase: 'no trong nuoc', slug: 'no-chinh-phu', subMetric: 'Nợ trong nước' },
  { phrase: 'tien gui dan cu', slug: 'huy-dong', subMetric: 'dân cư' },
  { phrase: 'tien gui to chuc', slug: 'huy-dong', subMetric: 'TCKT' },
  { phrase: 'von fdi', slug: 'dau-tu-toan-xh', subMetric: 'FDI' },
  { phrase: 'fdi', slug: 'dau-tu-toan-xh', subMetric: 'FDI' },
  { phrase: 'sbv bills', slug: 'bom-hut-rong', subMetric: 'SBV-Bills' },
  { phrase: 'tin phieu', slug: 'bom-hut-rong', subMetric: 'SBV-Bills' },
]

function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatCompactPeriod(header: string, timeFrame: string): string {
  if (!header) return ''
  const parts = header.split('-')
  let monthStr = ''
  let yearStr = ''

  if (parts.length === 2) {
    // MM-YYYY
    monthStr = parts[0]
    yearStr = parts[1]
  } else if (parts.length === 3) {
    // DD-MM-YYYY (vd bom-hut-rong: 01-11-2026)
    monthStr = parts[1]
    yearStr = parts[2]
  } else {
    return header
  }

  const m = parseInt(monthStr, 10)
  if (timeFrame === 'yearly') return yearStr
  if (timeFrame === 'quarterly' && !Number.isNaN(m)) {
    const q = m <= 3 ? 1 : m <= 6 ? 2 : m <= 9 ? 3 : 4
    return `Q${q}/${yearStr}`
  }
  if (timeFrame === 'monthly') {
    return `T${monthStr.padStart(2, '0')}/${yearStr}`
  }
  return header
}

function formatPctCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—'
  const sign = val > 0 ? '+' : ''
  const decimals = Math.abs(val) < 10 ? 2 : 1
  const formatted = new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(val)
  return `${sign}${formatted}%`
}

function flattenMetrics(ds: MacroDataset): MacroChildMetric[] {
  const out: MacroChildMetric[] = []
  const walk = (items: MacroChildMetric[] | undefined) => {
    if (!items) return
    for (const item of items) {
      out.push(item)
      if (item.child && item.child.length > 0) {
        walk(item.child)
      }
    }
  }
  for (const grp of ds.parent || []) {
    walk(grp.child)
  }
  return out
}

function getValidValueTypes(rec: MacroRecord, tf: string): string[] {
  const tfData = rec.datasets?.[tf]
  if (!tfData) return []
  return Object.entries(tfData)
    .filter(([, ds]) => Boolean(ds && ds.headers?.length > 0 && flattenMetrics(ds).length > 0))
    .map(([vt]) => vt)
}

function getValidTimeFrames(rec: MacroRecord): string[] {
  return Object.keys(rec.datasets || {}).filter((tf) => getValidValueTypes(rec, tf).length > 0)
}

function metricMatchKey(m: MacroChildMetric): { baseId: string; cleanName: string } {
  const baseId = (m.id || '').replace(/_(yoy|qoq|mom)$/i, '')
  const cleanName = normalizeVi((m.name || '').replace(/\s*\([^)]*\)\s*$/, ''))
  return { baseId, cleanName }
}

// Cache nhẹ danh mục tên dòng của 17 chỉ tiêu theo updatedAt để tìm sub-row fallback < 0.1ms
let cachedRowIndex: {
  updatedAt: string
  entries: Array<{ slug: string; rowName: string; rowNorm: string }>
} | null = null

function getMacroRowIndex(updatedAt: string, slugs: string[]) {
  if (cachedRowIndex && cachedRowIndex.updatedAt === updatedAt) {
    return cachedRowIndex.entries
  }
  const entries: Array<{ slug: string; rowName: string; rowNorm: string }> = []
  for (const slug of slugs) {
    const rec = getMacroIndicator(slug)
    if (!rec) continue
    const tf = rec.meta.defaultTimeFrame
    const vt = rec.meta.defaultValueType
    const ds = rec.datasets?.[tf]?.[vt]
    if (!ds) continue
    const seen = new Set<string>()
    for (const m of flattenMetrics(ds)) {
      const rn = normalizeVi(m.name)
      if (rn && !seen.has(rn)) {
        seen.add(rn)
        entries.push({ slug, rowName: m.name.trim(), rowNorm: rn })
      }
    }
    // Bổ sung các dòng chỉ có trong yoy (vd: Lạm phát cơ bản của CPI)
    const yoyDs = rec.datasets?.[tf]?.['yoy']
    if (yoyDs && vt !== 'yoy') {
      for (const m of flattenMetrics(yoyDs)) {
        const rn = normalizeVi(m.name)
        if (rn && !seen.has(rn)) {
          seen.add(rn)
          entries.push({ slug, rowName: m.name.trim(), rowNorm: rn })
        }
      }
    }
  }
  cachedRowIndex = { updatedAt, entries }
  return entries
}

interface ParsedHints {
  cleanQuery: string
  inferredTimeFrame?: MacroTimeFrame
  inferredValueType?: MacroValueType
}

function extractNaturalHints(raw: string): ParsedHints {
  // Giữ nguyên dấu phẩy / chấm phẩy để không làm mất ranh giới câu hỏi nhiều chỉ tiêu
  let norm = raw
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s,;-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  let inferredTimeFrame: MacroTimeFrame | undefined
  let inferredValueType: MacroValueType | undefined

  if (/\b(theo nam|hang nam|cac nam|yearly)\b/.test(norm)) {
    inferredTimeFrame = 'yearly'
    norm = norm.replace(/\b(theo nam|hang nam|cac nam|yearly)\b/g, ' ')
  } else if (/\b(theo quy|hang quy|cac quy|quarterly)\b/.test(norm)) {
    inferredTimeFrame = 'quarterly'
    norm = norm.replace(/\b(theo quy|hang quy|cac quy|quarterly)\b/g, ' ')
  } else if (/\b(theo thang|hang thang|cac thang|monthly)\b/.test(norm)) {
    inferredTimeFrame = 'monthly'
    norm = norm.replace(/\b(theo thang|hang thang|cac thang|monthly)\b/g, ' ')
  }

  if (/\b(qoq|so voi quy truoc|theo quy truoc)\b/.test(norm)) {
    inferredValueType = 'qoq'
    norm = norm.replace(/\b(qoq|so voi quy truoc|theo quy truoc)\b/g, ' ')
  } else if (/\b(yoy|so voi cung ky|cung ky)\b/.test(norm)) {
    inferredValueType = 'both'
    norm = norm.replace(/\b(yoy|so voi cung ky|cung ky)\b/g, ' ')
  }

  return {
    cleanQuery: norm.replace(/\s+/g, ' ').trim(),
    inferredTimeFrame,
    inferredValueType,
  }
}

interface ResolvedTarget {
  slug: string
  autoSubMetric?: string
  preferredValueType?: MacroValueType
}

function resolveMacroTargets(
  rawQuery: string,
  summaryItems: Array<{ slug: string; name: string; group: string }>,
  updatedAt: string
): ResolvedTarget[] {
  const parts = rawQuery
    .split(/[,;]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3)

  const results: ResolvedTarget[] = []
  const seenSlugs = new Set<string>()
  const addTarget = (t: ResolvedTarget) => {
    if (!seenSlugs.has(t.slug) && results.length < 3) {
      seenSlugs.add(t.slug)
      results.push(t)
    }
  }

  const allSlugs = summaryItems.map((s) => s.slug)

  for (const part of parts) {
    const partNorm = normalizeVi(part)
    if (!partNorm) continue
    const partSlug = partNorm.replace(/\s+/g, '-')

    // 1. Khớp đích danh slug
    const exactSlug = summaryItems.find((it) => it.slug === partSlug)
    if (exactSlug) {
      addTarget({ slug: exactSlug.slug })
      continue
    }

    // 2. Khớp shortcut dòng con đặc thù (vd: "lam phat co ban", "no nuoc ngoai", "von fdi")
    const shortcut = SUB_METRIC_SHORTCUTS.find(
      (s) => partNorm === s.phrase || partNorm.includes(s.phrase)
    )
    if (shortcut) {
      addTarget({
        slug: shortcut.slug,
        autoSubMetric: shortcut.subMetric,
        preferredValueType: shortcut.preferredValueType,
      })
      continue
    }

    // 3. Khớp từ điển alias (ưu tiên cụm khớp dài nhất để "gdp danh nghia" thắng "gdp")
    let bestAliasSlug: string | null = null
    let bestAliasLen = 0
    for (const [slug, aliases] of Object.entries(MACRO_ALIASES)) {
      for (const alias of aliases) {
        const isWordBoundaryMatch =
          partNorm === alias ||
          ` ${partNorm} `.includes(` ${alias} `) ||
          (alias.length >= 4 && partNorm.includes(alias))
        if (isWordBoundaryMatch && alias.length > bestAliasLen) {
          bestAliasLen = alias.length
          bestAliasSlug = slug
        }
      }
    }
    if (bestAliasSlug) {
      addTarget({ slug: bestAliasSlug })
      continue
    }

    // 4. Khớp tên chỉ tiêu hoặc 1 phần slug
    const byNameOrSlug = summaryItems.find((it) => {
      const nameNorm = normalizeVi(it.name)
      const slugSpace = it.slug.replace(/-/g, ' ')
      return (
        nameNorm.includes(partNorm) ||
        partNorm.includes(nameNorm) ||
        it.slug.includes(partSlug) ||
        slugSpace.includes(partNorm)
      )
    })
    if (byNameOrSlug) {
      addTarget({ slug: byNameOrSlug.slug })
      continue
    }

    // 5. Khớp theo tên Nhóm (vd: "he thong ngan hang", "dau tu", "giao dich quoc te")
    const byGroup = summaryItems.filter((it) => {
      const grpNorm = normalizeVi(it.group)
      return grpNorm.includes(partNorm) || partNorm.includes(grpNorm)
    })
    if (byGroup.length > 0) {
      for (const g of byGroup.slice(0, 3)) {
        addTarget({ slug: g.slug })
      }
      continue
    }

    // 6. Fallback: Quét toàn bộ tên dòng con trong 17 file để tìm đúng vùng dữ liệu
    if (partNorm.length >= 3) {
      const rowIndex = getMacroRowIndex(updatedAt, allSlugs)
      const matchedRows = rowIndex.filter((e) => e.rowNorm.includes(partNorm))
      if (matchedRows.length > 0) {
        const uniqueSlugs = Array.from(new Set(matchedRows.map((m) => m.slug))).slice(0, 2)
        for (const s of uniqueSlugs) {
          addTarget({ slug: s, autoSubMetric: part })
        }
      }
    }
  }

  return results
}

function filterRowsBySubMetric(
  rows: MacroChildMetric[],
  subMetricQuery: string
): { filtered: MacroChildMetric[]; matchedCount: number } {
  const fullNorm = normalizeVi(subMetricQuery)
  if (!fullNorm) return { filtered: rows, matchedCount: rows.length }

  // Ưu tiên khớp nguyên cụm trước (tránh tách nhầm dấu phẩy bên trong tên ngành như "chế biến, chế tạo")
  const hasFullMatch = rows.some((r) => normalizeVi(r.name).includes(fullNorm))
  const terms = hasFullMatch
    ? [fullNorm]
    : subMetricQuery
        .split(/[,;]+/)
        .map((t) => normalizeVi(t))
        .filter(Boolean)

  if (terms.length === 0) return { filtered: rows, matchedCount: rows.length }

  const selectedIndices = new Set<number>()
  let matchedCount = 0

  for (let i = 0; i < rows.length; i++) {
    const rNorm = normalizeVi(rows[i].name)
    const isMatch = terms.some((t) => rNorm.includes(t))
    if (isMatch) {
      matchedCount++
      selectedIndices.add(i)
      // Nếu là dòng cha, kèm luôn các dòng con trực tiếp ngay bên dưới nó để đủ cơ cấu
      const parentLvl = rows[i].level ?? 1
      for (let j = i + 1; j < rows.length; j++) {
        const childLvl = rows[j].level ?? parentLvl
        if (childLvl <= parentLvl) break
        if (childLvl === parentLvl + 1) {
          selectedIndices.add(j)
        }
      }
    }
  }

  if (matchedCount === 0) {
    return { filtered: [], matchedCount: 0 }
  }

  // Luôn giữ dòng tổng đầu tiên (index 0) để AI có mẫu số đối chiếu tỷ trọng
  selectedIndices.add(0)

  const filtered = rows.filter((_, idx) => selectedIndices.has(idx))
  return { filtered, matchedCount }
}

function renderIndicatorSection(
  rec: MacroRecord,
  opts: {
    requestedTimeFrame?: MacroTimeFrame
    requestedValueType?: MacroValueType
    effectiveSubMetric?: string
    requestedPeriods?: number
    isMultiIndicator: boolean
  }
): string {
  const validTFs = getValidTimeFrames(rec)
  if (validTFs.length === 0) {
    return `Chưa có dữ liệu chi tiết cho chỉ tiêu **${rec.meta.name}** (\`${rec.meta.slug}\`).`
  }

  // 1. Chọn khung thời gian
  let tf = rec.meta.defaultTimeFrame
  let fallbackNote = ''
  if (opts.requestedTimeFrame) {
    if (validTFs.includes(opts.requestedTimeFrame)) {
      tf = opts.requestedTimeFrame
    } else {
      fallbackNote = ` *(Chỉ tiêu này không có dữ liệu ${TF_LABELS[opts.requestedTimeFrame] || opts.requestedTimeFrame}; hiển thị ${TF_LABELS[tf] || tf})*`
    }
  }
  if (!validTFs.includes(tf)) {
    tf = validTFs[0]
  }

  const validVTs = getValidValueTypes(rec, tf)
  const hasValue = validVTs.includes('value')
  const hasYoy = validVTs.includes('yoy')

  // 2. Xác định dataset chính để đếm dòng & lọc subMetric trước khi quyết định gộp value+yoy
  const primaryVtForRows =
    opts.requestedValueType && opts.requestedValueType !== 'both' && validVTs.includes(opts.requestedValueType)
      ? opts.requestedValueType
      : validVTs.includes(rec.meta.defaultValueType)
        ? rec.meta.defaultValueType
        : validVTs[0]

  const primaryDs = rec.datasets[tf][primaryVtForRows]
  const allPrimaryRows = flattenMetrics(primaryDs)

  // Nếu có cả value & yoy và định dùng 'both', gộp thêm các dòng chỉ xuất hiện ở yoy (vd: Lạm phát cơ bản)
  const buildCombinedRowList = (): {
    rows: Array<{
      name: string
      level?: number
      valMetric?: MacroChildMetric
      yoyMetric?: MacroChildMetric
    }>
    baseHeaders: string[]
    yoyHeaderIdxMap: Map<string, number>
  } => {
    const vDs = rec.datasets[tf]['value']
    const yDs = rec.datasets[tf]['yoy']
    const vRows = flattenMetrics(vDs)
    const yRows = flattenMetrics(yDs)

    const yById = new Map<string, MacroChildMetric>()
    const yByName = new Map<string, MacroChildMetric>()
    for (const ym of yRows) {
      const k = metricMatchKey(ym)
      if (k.baseId) yById.set(k.baseId, ym)
      if (k.cleanName) yByName.set(k.cleanName, ym)
    }

    const usedYoy = new Set<MacroChildMetric>()
    const combined: Array<{
      name: string
      level?: number
      valMetric?: MacroChildMetric
      yoyMetric?: MacroChildMetric
    }> = []

    for (const vm of vRows) {
      const k = metricMatchKey(vm)
      const matchedY = (k.baseId && yById.get(k.baseId)) || yByName.get(k.cleanName)
      if (matchedY) usedYoy.add(matchedY)
      combined.push({
        name: vm.name,
        level: vm.level,
        valMetric: vm,
        yoyMetric: matchedY,
      })
    }

    for (const ym of yRows) {
      if (!usedYoy.has(ym)) {
        combined.push({
          name: ym.name,
          level: ym.level,
          yoyMetric: ym,
        })
      }
    }

    const yoyHeaderIdxMap = new Map<string, number>()
    ;(yDs.headers || []).forEach((h, idx) => yoyHeaderIdxMap.set(h, idx))

    return { rows: combined, baseHeaders: vDs.headers || [], yoyHeaderIdxMap }
  }

  // Kiểm tra lọc subMetric trên tập dòng đầy đủ (gồm cả dòng chỉ có ở yoy nếu có)
  let previewRowCount = allPrimaryRows.length
  if (opts.effectiveSubMetric) {
    const tempRows =
      hasValue && hasYoy
        ? buildCombinedRowList().rows.map((r) => ({
            id: r.valMetric?.id || r.yoyMetric?.id || '',
            name: r.name,
            level: r.level,
            data: [],
          }))
        : allPrimaryRows
    const testFilter = filterRowsBySubMetric(tempRows, opts.effectiveSubMetric)
    if (testFilter.matchedCount === 0) {
      const availableNames = tempRows.map((r) => r.name.trim()).join(' | ')
      return [
        `### 🏛️ ${rec.meta.name} (\`${rec.meta.slug}\`) — Không tìm thấy dòng khớp \`${opts.effectiveSubMetric}\``,
        `- **Các dòng hiện có (${tempRows.length})**: ${availableNames}`,
        `> Truyền chính xác tên dòng vào \`subMetric\` hoặc bỏ \`subMetric\` để xem toàn bộ bảng.`,
      ].join('\n')
    }
    previewRowCount = testFilter.filtered.length
  }

  // 3. Quyết định chế độ hiển thị valueType (ưu tiên vừa đủ vừa tiết kiệm token)
  let renderMode: MacroValueType
  if (opts.requestedValueType) {
    if (opts.requestedValueType === 'both') {
      renderMode = hasValue && hasYoy ? 'both' : (primaryVtForRows as MacroValueType)
    } else if (validVTs.includes(opts.requestedValueType)) {
      renderMode = opts.requestedValueType
    } else {
      renderMode = primaryVtForRows as MacroValueType
      fallbackNote += ` *(Không có kiểu ${VT_LABELS[opts.requestedValueType] || opts.requestedValueType} cho khung ${TF_LABELS[tf] || tf}; hiển thị ${VT_LABELS[renderMode] || renderMode})*`
    }
  } else if (rec.meta.defaultValueType === 'value' && hasValue && hasYoy && previewRowCount <= 12) {
    // Bảng nhỏ/vừa hoặc đã lọc subMetric -> tự động gộp Giá trị (+%YoY) gọn trong 1 bảng duy nhất!
    renderMode = 'both'
  } else {
    renderMode = primaryVtForRows as MacroValueType
  }

  // 4. Chuẩn bị danh sách dòng và headers thực tế
  const isCombined = renderMode === 'both' && hasValue && hasYoy
  const activeDs = isCombined ? rec.datasets[tf]['value'] : rec.datasets[tf][renderMode]
  const allHeaders = activeDs.headers || []
  const totalPeriods = allHeaders.length

  // Chọn số kỳ tối ưu token
  let periodCount: number
  if (opts.requestedPeriods) {
    periodCount = Math.min(Math.max(1, opts.requestedPeriods), totalPeriods)
  } else if (opts.isMultiIndicator) {
    periodCount = Math.min(8, totalPeriods)
  } else if (opts.effectiveSubMetric && previewRowCount <= 6) {
    // Đã lọc đúng vài dòng -> xuất đủ 100% lịch sử luôn vì cực nhẹ!
    periodCount = totalPeriods
  } else if (totalPeriods <= 14) {
    periodCount = totalPeriods
  } else {
    periodCount = Math.min(12, totalPeriods)
  }

  const selectedHeaders = allHeaders.slice(0, periodCount)
  const formattedHeaders = selectedHeaders.map((h) => formatCompactPeriod(h, tf))

  // 5. Render từng dòng với thụt lề phân cấp gọn gàng
  const tableRows: string[] = []
  let totalRowCount = 0
  let shownRowCount = 0

  if (isCombined) {
    const { rows: combinedAll, yoyHeaderIdxMap } = buildCombinedRowList()
    totalRowCount = combinedAll.length

    let rowsToRender = combinedAll
    if (opts.effectiveSubMetric) {
      const dummyList: MacroChildMetric[] = combinedAll.map((r, i) => ({
        id: String(i),
        name: r.name,
        level: r.level,
        data: [],
      }))
      const { filtered } = filterRowsBySubMetric(dummyList, opts.effectiveSubMetric)
      const keepIdx = new Set(filtered.map((f) => Number(f.id)))
      rowsToRender = combinedAll.filter((_, idx) => keepIdx.has(idx))
    }

    shownRowCount = rowsToRender.length
    const minLevel = Math.min(...rowsToRender.map((r) => r.level ?? 1))

    for (const row of rowsToRender) {
      const depth = Math.max(0, (row.level ?? minLevel) - minLevel)
      const prefix = depth > 0 ? `${'· '.repeat(depth)}` : ''
      const label = depth === 0 ? `**${row.name.trim()}**` : `${prefix}${row.name.trim()}`

      const cells = selectedHeaders.map((hdr, idx) => {
        const vVal = row.valMetric?.data?.[idx]?.[1]
        const yIdx = yoyHeaderIdxMap.get(hdr)
        const yVal = yIdx !== undefined ? row.yoyMetric?.data?.[yIdx]?.[1] : undefined

        const hasV = vVal !== null && vVal !== undefined && !Number.isNaN(vVal)
        const hasY = yVal !== null && yVal !== undefined && !Number.isNaN(yVal)

        if (hasV && hasY) return `${formatMacroValue(vVal)} (${formatPctCompact(yVal)})`
        if (hasV) return formatMacroValue(vVal)
        if (hasY) return formatPctCompact(yVal)
        return '—'
      })

      tableRows.push(`| ${label} | ${cells.join(' | ')} |`)
    }
  } else {
    const flatAll = flattenMetrics(activeDs)
    totalRowCount = flatAll.length
    const rowsToRender = opts.effectiveSubMetric
      ? filterRowsBySubMetric(flatAll, opts.effectiveSubMetric).filtered
      : flatAll

    shownRowCount = rowsToRender.length
    const minLevel = Math.min(...rowsToRender.map((r) => r.level ?? 1))
    const isPctMode = renderMode === 'yoy' || renderMode === 'qoq'

    for (const row of rowsToRender) {
      const depth = Math.max(0, (row.level ?? minLevel) - minLevel)
      const prefix = depth > 0 ? `${'· '.repeat(depth)}` : ''
      const label = depth === 0 ? `**${row.name.trim()}**` : `${prefix}${row.name.trim()}`

      const cells = selectedHeaders.map((_, idx) => {
        const rawVal = row.data?.[idx]?.[1]
        return isPctMode ? formatPctCompact(rawVal) : formatMacroValue(rawVal)
      })

      tableRows.push(`| ${label} | ${cells.join(' | ')} |`)
    }
  }

  // 6. Metadata gọn nhẹ giúp AI biết chính xác đơn vị & các lát cắt khác nếu cần hỏi thêm
  const unitLabel =
    renderMode === 'yoy'
      ? '% YoY'
      : renderMode === 'qoq'
        ? '% QoQ'
        : renderMode === 'both'
          ? `${rec.meta.unit} (kèm % YoY)`
          : rec.meta.unit

  const oldestPeriod = formatCompactPeriod(allHeaders[allHeaders.length - 1], tf)
  const latestPeriod = formatCompactPeriod(allHeaders[0], tf)
  const tfChoices = validTFs.join('/')
  const vtChoices = hasValue && hasYoy ? `${validVTs.join('/')}/both` : validVTs.join('/')

  const metaBits = [
    `**Nhóm**: ${rec.meta.group}`,
    `**Khung**: ${TF_LABELS[tf] || tf}`,
    `**Kiểu**: ${VT_LABELS[renderMode] || renderMode}`,
    `**Đơn vị**: ${unitLabel}`,
    `**Phạm vi**: ${periodCount}/${totalPeriods} kỳ (${formattedHeaders[formattedHeaders.length - 1]} → ${latestPeriod})`,
  ]
  if (opts.effectiveSubMetric) {
    metaBits.push(`**Đã lọc**: ${shownRowCount}/${totalRowCount} dòng theo \`${opts.effectiveSubMetric}\``)
  } else {
    metaBits.push(`**Đủ**: ${shownRowCount}/${totalRowCount} dòng`)
  }

  const hints: string[] = []
  if (periodCount < totalPeriods) {
    hints.push(`truyền \`periods: ${totalPeriods}\` để xem trọn lịch sử từ ${oldestPeriod}`)
  }
  if (validTFs.length > 1 || validVTs.length > 1) {
    hints.push(`tùy chọn khác: \`timeFrame\`: ${tfChoices} | \`valueType\`: ${vtChoices}`)
  }
  if (!opts.effectiveSubMetric && totalRowCount > 12) {
    hints.push(`dùng \`subMetric\` để lọc nhanh 1 dòng cụ thể`)
  }

  return [
    `## 🏛️ ${rec.meta.name} (\`${rec.meta.slug}\`)${fallbackNote}`,
    `- ${metaBits.join(' | ')}`,
    `\n| Chỉ tiêu | ${formattedHeaders.join(' | ')} |`,
    `|:---|${formattedHeaders.map(() => ':---:').join('|')}|`,
    ...tableRows,
    hints.length > 0 ? `\n*Mở rộng: ${hints.join(' • ')}.*` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function handleViMo(opts: ViMoQueryOptions): Promise<string> {
  const summary = getMacroSummary()
  const catalog = getMacroCatalog()

  if (!summary || !summary.summary?.length) {
    return 'Chưa có dữ liệu Kinh tế Vĩ mô trên server.'
  }

  const rawQuery = (opts.query || '').trim()
  const rawSubMetric = (opts.subMetric || '').trim() || undefined

  if (rawQuery) {
    const hints = extractNaturalHints(rawQuery)
    const effectiveTimeFrame = opts.timeFrame || hints.inferredTimeFrame
    const effectiveValueType = opts.valueType || hints.inferredValueType
    const searchStr = hints.cleanQuery || rawQuery

    const targets = resolveMacroTargets(searchStr, summary.summary, summary.updatedAt)

    if (targets.length > 0) {
      const isMulti = targets.length > 1
      const renderedSections: string[] = []

      for (const target of targets) {
        const rec = getMacroIndicator(target.slug)
        if (!rec) continue
        renderedSections.push(
          renderIndicatorSection(rec, {
            requestedTimeFrame: effectiveTimeFrame,
            requestedValueType: effectiveValueType || target.preferredValueType,
            effectiveSubMetric: rawSubMetric || target.autoSubMetric,
            requestedPeriods: opts.periods,
            isMultiIndicator: isMulti,
          })
        )
      }

      if (renderedSections.length > 0) {
        renderedSections.push('*Nguồn: Tổng cục Thống kê (GSO), NHNN & dulieudautu.com.*')
        return renderedSections.join('\n\n')
      }
    }
  }

  // Không có query hoặc không khớp -> trả bảng tổng hợp 17 chỉ tiêu vĩ mô gọn nhẹ
  const catMap = new Map((catalog?.indicators || []).map((c) => [c.slug, c]))
  const rows = summary.summary.map((it) => {
    const meta = catMap.get(it.slug)
    const periodFmt = it.latestPeriod
      ? formatCompactPeriod(it.latestPeriod, it.defaultTimeFrame)
      : '—'
    const valFmt =
      it.defaultValueType === 'yoy'
        ? formatPctCompact(it.latestValue)
        : formatMacroValue(it.latestValue, it.unit)
    const caps = meta
      ? `${meta.supportedTimeFrames.map((t) => (t === 'monthly' ? 'T' : t === 'quarterly' ? 'Q' : 'N')).join('/')} · ${meta.supportedValueTypes.join('/')}`
      : '—'
    return `| **${it.name}** (\`${it.slug}\`) | ${it.group} | ${periodFmt} | **${valFmt}** | ${caps} |`
  })

  const notFoundHeader = rawQuery
    ? `> Không tìm thấy chỉ tiêu vĩ mô khớp \`${rawQuery}\`. Dưới đây là danh mục đầy đủ **${summary.total} chỉ tiêu** để chọn chính xác:\n\n`
    : ''

  return [
    `${notFoundHeader}# 🏛️ BẢNG TỔNG HỢP KINH TẾ VĨ MÔ VIỆT NAM (${summary.total} chỉ tiêu)`,
    `| Chỉ tiêu (slug) | Nhóm | Kỳ mới nhất | Giá trị mới nhất | Hỗ trợ (Khung · Kiểu) |`,
    `|:---|:---|:---:|:---:|:---:|`,
    ...rows,
    `\n> **Cách tra cứu chi tiết tiết kiệm token**: Truyền \`query\` (1 hoặc tối đa 3 slug cách nhau bởi dấu phẩy, vd \`"tin-dung"\`, \`"cung-tien, huy-dong, tin-dung"\`, \`"gdp-thuc"\`, \`"chi-so-gia-cpi"\`), kết hợp tùy chọn \`timeFrame\` (\`monthly\`/\`quarterly\`/\`yearly\`), \`valueType\` (\`value\`/\`yoy\`/\`qoq\`/\`both\`), \`subMetric\` (lọc đúng dòng con trong bảng lớn như GDP/IIP/CPI/Tín dụng) và \`periods\` (mặc định 12, tối đa 30 để lấy đủ toàn bộ lịch sử).`,
  ].join('\n')
}
