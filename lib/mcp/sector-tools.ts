// lib/mcp/sector-tools.ts
// 1. handleMarketDomainQuery: Xử lý tool toàn ngành / vĩ mô / hàng hóa / sự kiện toàn thị trường.
// 2. buildStockAutoEnrichment: Tự động đính kèm dữ liệu sống (giá, P/E, P/B, ROE, CBTT, giao dịch nội bộ,
//    quỹ mở, và dữ liệu chuyên ngành tương ứng nếu mã thuộc Cảng biển / XNK / Điện / Thủy sản)
//    vào tool tra_cuu_ho_so_tai_chinh chỉ trong 1 lần gọi.

import fs from 'node:fs'
import path from 'node:path'

export type MarketDomain =
  | 'CANG_BIEN'
  | 'XUAT_NHAP_KHAU'
  | 'QUY_MO'
  | 'NGANH_DIEN'
  | 'THUY_SAN'
  | 'VI_MO'
  | 'HANG_HOA'
  | 'KHOI_NGOAI'
  | 'DINH_GIA_NGANH'
  | 'SU_KIEN_THI_TRUONG'

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ])
}

/**
 * Tự động tổng hợp bổ sung 360° cho 1 mã cổ phiếu (cực nhẹ, ~2-4 KB, chỉ gắn chuyên ngành nếu mã có dữ liệu):
 * - Thị giá mới nhất, P/E, P/E thực tế (sau KTPL), P/B, ROE, ROA, Cổ tức, Điểm AI 360
 * - Top 10 Công bố thông tin, Lịch cổ tức & Sự kiện gần nhất
 * - Giao dịch nội bộ của lãnh đạo / cổ đông lớn
 * - Danh sách Quỹ mở đang nắm giữ mã này (nếu có)
 * - Chuyên ngành đặc thù (Cảng biển DWT / Hải quan XNK / Nhà máy Điện / Thủy sản) nếu mã có dữ liệu
 */
export async function buildStockAutoEnrichment(tickerSymbol: string): Promise<string> {
  const sym = tickerSymbol.toUpperCase().trim()
  const sections: string[] = []

  const [
    liveQuoteRes,
    screenerRes,
    disclosuresRes,
    insiderRes,
    fundsRes,
    maritimeRes,
    customsRes,
    powerRes,
    seafoodRes,
  ] = await Promise.allSettled([
    withTimeout(
      import('@/lib/live-quote-service').then((m) => m.getLiveStockQuote(sym)),
      1200,
      null
    ),
    import('@/lib/screener-data-service').then((m) =>
      m.getEnrichedScreenerStocks().find((s) => s.ticker.toUpperCase() === sym) || null
    ),
    import('@/lib/disclosures').then((m) => m.getDisclosuresBySymbol(sym, 20)),
    withTimeout(
      import('@/lib/insider-actions-service').then((m) =>
        m.getInsiderActions({ symbol: sym, limit: 8 })
      ),
      2000,
      []
    ),
    import('@/lib/fund-service').then((m) => m.getFundsSnapshot()),
    import('@/lib/maritime').then((m) => ({
      intel: m.getStockIntel(sym),
      summary: m.getDashboardSummary(),
      formatDWT: m.formatDWT,
    })),
    import('@/lib/customs-profiles').then((m) => m.getCustomsDriverProfile(sym)),
    import('@/lib/nganh-dien-data').then(
      (m) => m.POWER_STOCKS.find((p) => p.ticker.toUpperCase() === sym) || null
    ),
    import('@/lib/thuy-san-data').then(
      (m) => m.SEAFOOD_STOCKS.find((s) => s.ticker.toUpperCase() === sym) || null
    ),
  ])

  // 1. Bảng chỉ số định giá & thị giá live (ưu tiên live quote + screener enriched)
  const liveQuote = liveQuoteRes.status === 'fulfilled' ? liveQuoteRes.value : null
  const sc = screenerRes.status === 'fulfilled' ? screenerRes.value : null
  if (liveQuote || sc) {
    const priceVal = liveQuote?.priceK ?? sc?.price ?? null
    const chgStr =
      liveQuote && typeof liveQuote.changePercent === 'number'
        ? ` (${liveQuote.changePercent >= 0 ? '+' : ''}${liveQuote.changePercent.toFixed(2)}%${liveQuote.tradingDate ? ` • ${liveQuote.tradingDate}` : ''})`
        : ''
    const parts: string[] = [
      `================================================================================`,
      `💹 DỮ LIỆU THỊ TRƯỜNG, ĐỊNH GIÁ & CHỈ SỐ TÀI CHÍNH CẬP NHẬT: ${sym}`,
      `================================================================================`,
      `- **Thị giá hiện tại**: ${priceVal != null ? `${priceVal.toLocaleString('vi-VN')} nghìn VNĐ${chgStr}` : '—'}${sc?.marketCap != null ? ` | **Vốn hóa**: ${Math.round(sc.marketCap).toLocaleString('vi-VN')} tỷ VNĐ` : ''}`,
      `- **Định giá**: P/E ${sc?.pe != null ? `${sc.pe.toFixed(1)}x` : '—'} | **P/E thực tế (sau KTPL)**: ${sc?.peAdjusted != null ? `${sc.peAdjusted.toFixed(1)}x` : '—'} | P/B ${sc?.pb != null ? `${sc.pb.toFixed(2)}x` : '—'} | Cổ tức tiền mặt ${sc?.dy != null ? `${sc.dy.toFixed(1)}%` : '—'}`,
      `- **Hiệu quả & An toàn**: ROE ${sc?.roe != null ? `${sc.roe.toFixed(1)}%` : '—'} | ROA ${sc?.roa != null ? `${sc.roa.toFixed(1)}%` : '—'} | Biên LN gộp ${sc?.grossMargin != null ? `${sc.grossMargin.toFixed(1)}%` : '—'} | Biên LN ròng ${sc?.netMargin != null ? `${sc.netMargin.toFixed(1)}%` : '—'}`,
      `- **Quản trị & Điểm số**: Tỷ lệ trích Quỹ KTPL ${sc?.ktplRate != null ? `${sc.ktplRate.toFixed(1)}%` : '—'} | Điểm đánh giá 360: ${sc?.score360 != null ? `${sc.score360}/10${sc.score360Rating ? ` (${sc.score360Rating})` : ''}` : '—'}${sc?.upside != null ? ` | Dư địa tăng ước tính: ${sc.upside >= 0 ? '+' : ''}${sc.upside.toFixed(1)}%` : ''}`,
    ]
    sections.push(parts.join('\n'))
  }

  // 1b. Tín hiệu Sớm Trước BCTC (Nowcast 4 ngành thực địa: Cảng biển / Điện / Thủy sản / Hải quan)
  try {
    const { getStockNowcast } = await import('@/lib/nowcast-service')
    const nowcast = getStockNowcast(sym)
    if (nowcast) {
      const mLines = nowcast.metrics.map(
        (m) => `- **${m.label}**: ${m.value}${m.sub ? ` (${m.sub})` : ''}`
      )
      sections.push(
        [
          `================================================================================`,
          `📡 TÍN HIỆU SỚM TRƯỚC BCTC (NOWCAST · ${nowcast.domainLabel.toUpperCase()}): ${sym}`,
          `================================================================================`,
          `- **Xu hướng (${nowcast.periodLabel})**: **${nowcast.verdictLabel}** — ${nowcast.headline}`,
          `- **Diễn giải**: ${nowcast.subline}`,
          ...mLines,
          ...(nowcast.caveat ? [`- **Lưu ý dữ liệu**: ${nowcast.caveat}`] : []),
          `- **Nguồn thực địa**: ${nowcast.sourceLabel}${nowcast.updatedLabel ? ` (${nowcast.updatedLabel})` : ''}`,
        ].join('\n')
      )
    }
  } catch {}

  // 1c. Radar Dòng tiền Thông minh 90 ngày (CTCK Target Revision + 73 Quỹ Mở + Giao dịch Nội bộ)
  try {
    const { getSmartMoneyRadar } = await import('@/lib/smart-money-radar')
    const priceVnd = liveQuote?.priceK != null ? liveQuote.priceK * 1000 : sc?.price != null ? sc.price * 1000 : null
    const radar = getSmartMoneyRadar(sym, sym, priceVnd)
    if (radar) {
      sections.push(
        [
          `================================================================================`,
          `◎ RADAR DÒNG TIỀN THÔNG MINH 90 NGÀY: ${sym} — ${radar.overallLabel.toUpperCase()}`,
          `================================================================================`,
          `- **CTCK Target Revision (90N)**: ${radar.broker.headline}${radar.broker.detail ? ` (${radar.broker.detail})` : ''}`,
          `- **Vị thế 73 Quỹ Mở**: ${radar.funds.headline}${radar.funds.detail ? ` — ${radar.funds.detail}` : ''}`,
          `- **Giao dịch Nội bộ & CĐL (90N)**: ${radar.insiders.headline}${radar.insiders.detail ? ` — ${radar.insiders.detail}` : ''}`,
        ].join('\n')
      )
    }
  } catch {}

  // 2. Công bố thông tin, Cổ tức & Sự kiện doanh nghiệp mới nhất
  const disclosures = disclosuresRes.status === 'fulfilled' ? disclosuresRes.value : []
  if (disclosures && disclosures.length > 0) {
    const recentItems = disclosures.slice(0, 10).map((it, idx) => {
      const badge = it.doc_type_label || it.doc_type || 'CBTT'
      return `${idx + 1}. [${it.published_at}] **(${badge})** ${it.title}`
    })
    sections.push(
      [
        `================================================================================`,
        `📰 CÔNG BỐ THÔNG TIN, CỔ TỨC & SỰ KIỆN MỚI NHẤT CỦA ${sym} (${recentItems.length} tin gần nhất)`,
        `================================================================================`,
        ...recentItems,
      ].join('\n')
    )
  }

  // 3. Giao dịch nội bộ lãnh đạo & cổ đông lớn
  const insiderItems = insiderRes.status === 'fulfilled' ? insiderRes.value : []
  if (insiderItems && insiderItems.length > 0) {
    const rows = insiderItems.slice(0, 8).map(
      (it) =>
        `| ${it.date} | ${it.name} (${it.position}) | **${it.transaction}** | ${it.sharesFormatted} cp${it.estimatedValue ? ` (~${it.estimatedValue.toFixed(1)} tỷ)` : ''} |`
    )
    sections.push(
      [
        `================================================================================`,
        `👤 GIAO DỊCH NỘI BỘ LÃNH ĐẠO & CỔ ĐÔNG LỚN: ${sym}`,
        `================================================================================`,
        `| Ngày | Người thực hiện & Chức vụ | Loại giao dịch | Khối lượng |`,
        `|:---|:---|:---|:---|`,
        ...rows,
      ].join('\n')
    )
  } else if (disclosures && disclosures.length > 0) {
    const insiderDisc = disclosures
      .filter((d) => d.doc_type === 'GIAO_DICH_NOI_BO')
      .slice(0, 5)
    if (insiderDisc.length > 0) {
      sections.push(
        [
          `### 👤 Tin Giao dịch nội bộ gần nhất (${sym}):`,
          ...insiderDisc.map((d) => `- [${d.published_at}] ${d.title}`),
        ].join('\n')
      )
    }
  }

  // 4. Dòng tiền 69 Quỹ mở đang nắm giữ mã này (chỉ gắn nếu có >= 1 quỹ nắm)
  const fundsSnap = fundsRes.status === 'fulfilled' ? fundsRes.value : null
  if (fundsSnap?.funds?.length) {
    const holders = fundsSnap.funds
      .map((f) => {
        const h = (f.holdings || []).find((it) => it.symbol.toUpperCase() === sym)
        return h ? { code: f.code, issuer: f.issuer, weight: h.weight } : null
      })
      .filter((x): x is { code: string; issuer: string; weight: number } => x !== null)
      .sort((a, b) => b.weight - a.weight)

    if (holders.length > 0) {
      const avgWeight = holders.reduce((s, h) => s + h.weight, 0) / holders.length
      const top5 = holders
        .slice(0, 5)
        .map((h) => `${h.code} (${h.weight.toFixed(2)}%)`)
        .join(', ')
      sections.push(
        `### 💼 Dòng tiền Quỹ mở nắm giữ ${sym}:\n- Có **${holders.length}/${fundsSnap.fundsCount} quỹ mở** công bố nắm giữ (tỷ trọng TB **${avgWeight.toFixed(2)}%** • cập nhật ${fundsSnap.formattedDate}).\n- Top quỹ nắm lớn nhất: ${top5}.`
      )
    }
  }

  // 5. Smart Auto-Attach theo ngành đặc thù (chỉ gắn khi mã thực sự có dữ liệu ngành đó)
  const maritime = maritimeRes.status === 'fulfilled' ? maritimeRes.value : null
  if (maritime?.intel) {
    const intel = maritime.intel
    const monthly = intel.free?.monthly || []
    const last12 = monthly.slice(-12).reverse()
    const monthlyMap = new Map(monthly.map((m) => [m.ym, m]))
    const rows = last12.map((m) => {
      const calls = (m.in || 0) + (m.out || 0)
      const dwt = (m.dwt_in || 0) + (m.dwt_out || 0)
      const [yStr, moStr] = (m.ym || '').split('-')
      const prev = yStr && moStr ? monthlyMap.get(`${Number(yStr) - 1}-${moStr}`) : undefined
      const prevDwt = prev ? (prev.dwt_in || 0) + (prev.dwt_out || 0) : 0
      const yoy =
        prevDwt > 0 && dwt > 0
          ? `${(((dwt - prevDwt) / prevDwt) * 100 >= 0 ? '+' : '')}${(((dwt - prevDwt) / prevDwt) * 100).toFixed(1)}%`
          : '—'
      return `| ${m.ym} | ${calls} lượt | ${dwt > 0 ? maritime.formatDWT(dwt) : '—'} | ${yoy} |`
    })
    const recentCalls = (maritime.summary?.recent_port_calls || [])
      .filter((c: any) => String(c.stock_ticker || '').toUpperCase() === sym)
      .slice(0, 5)
      .map(
        (c: any) =>
          `- [${c.call_date || '—'}] Tàu **${c.vessel_name || '—'}** (${c.dwt ? maritime.formatDWT(c.dwt) : '—'}) tại ${c.berth_name || '—'}`
      )
    sections.push(
      [
        `================================================================================`,
        `⚓ DỮ LIỆU VẬN HÀNH CẢNG BIỂN ĐẶC THÙ: ${sym} (${intel.name})`,
        `================================================================================`,
        `- **Khu vực**: ${intel.region || 'Việt Nam'} | **Cầu bến (${(intel.berths || []).length})**: ${(intel.berths || []).join(', ') || '—'}`,
        intel.scope_note ? `- **Phạm vi**: ${intel.scope_note}` : '',
        `| Tháng | Số lượt tàu | Tổng DWT | Tăng trưởng DWT YoY |`,
        `|:---|:---:|:---:|:---:|`,
        ...rows,
        ...(recentCalls.length > 0 ? [`**5 chuyến tàu cập cảng gần nhất:**`, ...recentCalls] : []),
      ]
        .filter(Boolean)
        .join('\n')
    )
  }

  const customsProf = customsRes.status === 'fulfilled' ? customsRes.value : null
  if (customsProf) {
    const segs = (customsProf.segments || [])
      .slice(0, 6)
      .map((s: any) => `- **${s.ten}**: ${String(s.chitiet || '').replace(/<[^>]+>/g, '')}`)
      .join('\n')
    const mkts = (customsProf.markets || [])
      .slice(0, 6)
      .map((m: any) => `- ${String(m).replace(/<[^>]+>/g, '')}`)
      .join('\n')
    const drivers = (customsProf.drivers || [])
      .slice(0, 5)
      .map((d: any) => `- ${String(d).replace(/<[^>]+>/g, '')}`)
      .join('\n')
    let pulseLine = ''
    try {
      const { getCompactStockCustomsPulse } = await import('./customs-tools')
      pulseLine = getCompactStockCustomsPulse(sym) || ''
    } catch {}
    sections.push(
      [
        `### 🚢 Hồ sơ Xuất nhập khẩu & Hải quan (${sym}):`,
        `- **Ngành hàng**: ${customsProf.nganh || '—'} | **Thị trường chủ lực**: ${customsProf.main_market || '—'}`,
        pulseLine,
        segs ? `**Mảng sản phẩm:**\n${segs}` : '',
        mkts ? `**Thị trường trọng điểm:**\n${mkts}` : '',
        drivers ? `**Động lực & Thuế quan:**\n${drivers}` : '',
        customsProf.no_data ? `- **Lưu ý dữ liệu TCHQ**: ${String(customsProf.no_data).replace(/<[^>]+>/g, '')}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    )
  }

  const powerStock = powerRes.status === 'fulfilled' ? powerRes.value : null
  if (powerStock) {
    const plants = powerStock.powerPlants
      .slice(0, 10)
      .map(
        (pl) =>
          `| ${pl.name} | ${pl.type} | ${pl.capacityMW} MW | ${pl.estSellingPrice ? `${pl.estSellingPrice.toLocaleString('vi-VN')} đ/kWh` : pl.pricingType || '—'} |`
      )
    sections.push(
      [
        `### ⚡ Dữ liệu đặc thù Ngành Điện (${sym}):`,
        `- **Phân loại**: ${powerStock.category} | **Tổng công suất**: ${powerStock.totalCapacityMW.toLocaleString('vi-VN')} MW | **Cơ chế giá**: ${powerStock.pricingMechanism}`,
        `- **Tín hiệu NSMO/EAV**: ${powerStock.q3Forecast.nsmoEavSignal}`,
        `| Nhà máy | Loại hình | Công suất | Giá bán / Cơ chế |`,
        `|:---|:---|:---:|:---|`,
        ...plants,
      ].join('\n')
    )
  }

  const seafoodStock = seafoodRes.status === 'fulfilled' ? seafoodRes.value : null
  if (seafoodStock) {
    const mkts = seafoodStock.keyMarkets
      .map(
        (m) =>
          `- **${m.market}** (${m.share}% tỷ trọng, ${m.growthYoY >= 0 ? '+' : ''}${m.growthYoY}% YoY — ${m.status}): ${m.note}`
      )
      .join('\n')
    sections.push(
      [
        `### 🐟 Dữ liệu đặc thù Ngành Thủy sản (${sym}):`,
        `- **Nhóm sản phẩm**: ${seafoodStock.category} (${seafoodStock.mainProducts.join(', ')}) | **Tự chủ vùng nuôi**: ${seafoodStock.farmingAutonomy.rate}`,
        `- **Tín hiệu VASEP**: ${seafoodStock.q3Forecast.vasepSignal}`,
        mkts,
      ].join('\n')
    )
  }

  return sections.join('\n\n')
}

export async function handleMarketDomainQuery(params: {
  linhVuc: MarketDomain
  symbol?: string
  query?: string
  timeFrame?: 'monthly' | 'quarterly' | 'yearly'
  valueType?: 'value' | 'yoy' | 'qoq' | 'both'
  subMetric?: string
  periods?: number
}): Promise<string> {
  const { linhVuc } = params
  const sym = params.symbol?.trim().toUpperCase() || ''
  const q = params.query?.trim() || ''

  switch (linhVuc) {
    case 'CANG_BIEN':
      return handleCangBien(sym)
    case 'XUAT_NHAP_KHAU': {
      const { handleXuatNhapKhau } = await import('./customs-tools')
      return handleXuatNhapKhau({
        symbol: sym,
        query: q,
        timeFrame: params.timeFrame,
        valueType: params.valueType,
        subMetric: params.subMetric,
        periods: params.periods,
      })
    }
    case 'QUY_MO':
      return handleQuyMo(sym || q.toUpperCase(), q)
    case 'NGANH_DIEN':
      return handleNganhDien(sym, q)
    case 'THUY_SAN':
      return handleThuySan(sym, q)
    case 'VI_MO': {
      const { handleViMo } = await import('./macro-tools')
      return handleViMo({
        query: q || sym,
        timeFrame: params.timeFrame,
        valueType: params.valueType,
        subMetric: params.subMetric,
        periods: params.periods,
      })
    }
    case 'HANG_HOA':
      return handleHangHoa(sym, q)
    case 'KHOI_NGOAI':
      return handleKhoiNgoai(sym, q, params.periods)
    case 'DINH_GIA_NGANH':
      return handleDinhGiaNganh(sym, q)
    case 'SU_KIEN_THI_TRUONG':
      return handleSuKienThiTruong(sym, q)
    default:
      return 'Lĩnh vực không hợp lệ. Vui lòng chọn một trong: CANG_BIEN, XUAT_NHAP_KHAU, QUY_MO, NGANH_DIEN, THUY_SAN, VI_MO, HANG_HOA, KHOI_NGOAI, DINH_GIA_NGANH, SU_KIEN_THI_TRUONG.'
  }
}

// 1. CẢNG BIỂN & VẬN TẢI BIỂN
async function handleCangBien(sym: string): Promise<string> {
  const {
    getStockIntel,
    getAllStocksIntel,
    getDashboardSummary,
    getFreightRates,
    formatDWT,
    formatCalls,
  } = await import('@/lib/maritime')

  const summary = getDashboardSummary()

  if (sym) {
    const intel = getStockIntel(sym)
    if (!intel) {
      const available = Object.keys(getAllStocksIntel()).join(', ')
      return `Không tìm thấy dữ liệu vận hành cảng biển cho mã **${sym}**.\nCác mã cảng biển đang theo dõi: **${available || 'GMD, HAH, PHP, DVP, VSC, SGP, PDN, CDN...'}**.`
    }

    const monthly = intel.free?.monthly || []
    const last12 = monthly.slice(-12).reverse()
    const monthlyMap = new Map(monthly.map((m) => [m.ym, m]))

    const monthRows = last12.map((m) => {
      const totalCalls = (m.in || 0) + (m.out || 0)
      const totalDwt = (m.dwt_in || 0) + (m.dwt_out || 0)
      const [yStr, moStr] = (m.ym || '').split('-')
      const prevYm = yStr && moStr ? `${Number(yStr) - 1}-${moStr}` : ''
      const prev = prevYm ? monthlyMap.get(prevYm) : undefined
      const prevDwt = prev ? (prev.dwt_in || 0) + (prev.dwt_out || 0) : 0
      const yoyStr =
        prevDwt > 0 && totalDwt > 0
          ? `${(((totalDwt - prevDwt) / prevDwt) * 100 >= 0 ? '+' : '')}${(((totalDwt - prevDwt) / prevDwt) * 100).toFixed(1)}%`
          : '—'
      return `| ${m.ym} | ${totalCalls} (Vào ${m.in || 0} / Ra ${m.out || 0}) | ${totalDwt > 0 ? formatDWT(totalDwt) : '—'} | ${yoyStr} |`
    })

    const berths = intel.berths || []
    const recentCalls = (summary?.recent_port_calls || [])
      .filter((c: any) => String(c.stock_ticker || '').toUpperCase() === sym)
      .slice(0, 10)
      .map(
        (c: any) =>
          `| ${c.call_date || '—'} | ${c.vessel_name || '—'} | ${c.dwt ? formatDWT(c.dwt) : '—'} | ${c.berth_name || '—'} |`
      )

    const lines = [
      `# ⚓ DỮ LIỆU VẬN HÀNH CẢNG BIỂN: ${intel.ticker} — ${intel.name}`,
      `- **Khu vực**: ${intel.region || 'Việt Nam'} | **Phân loại**: ${intel.pure_play ? 'Cảng thuần' : intel.category === 'fleet' ? 'Đội tàu' : 'Đa cảng'}`,
      intel.scope_note ? `- **Phạm vi dữ liệu**: ${intel.scope_note}` : '',
      berths.length > 0 ? `- **Cầu bến quản lý (${berths.length})**: ${berths.join(', ')}` : '',
      `\n### 📊 Sản lượng tàu & DWT 12 tháng gần nhất:`,
      `| Tháng | Lượt tàu (Vào/Ra) | Tổng trọng tải (DWT) | Tăng trưởng DWT YoY |`,
      `|:---|:---:|:---:|:---:|`,
      ...(monthRows.length > 0 ? monthRows : ['| — | Chưa có dữ liệu theo tháng | — | — |']),
    ]

    if (recentCalls.length > 0) {
      lines.push(
        `\n### 🚢 10 chuyến tàu cập cảng gần nhất của ${sym}:`,
        `| Ngày | Tên tàu | Trọng tải DWT | Cầu bến |`,
        `|:---|:---|:---:|:---|`,
        ...recentCalls
      )
    }

    lines.push(`\n*Nguồn: Tình báo Hàng hải dulieudautu.com (từ 15 Cảng vụ Hàng hải Việt Nam).*`)
    return lines.filter(Boolean).join('\n')
  }

  const allStocks = getAllStocksIntel()
  const kpis = summary?.kpis
  const stockRows = Object.values(allStocks).map((st) => {
    const monthly = st.free?.monthly || []
    const latest = monthly[monthly.length - 1]
    const calls = latest ? (latest.in || 0) + (latest.out || 0) : 0
    const dwt = latest ? (latest.dwt_in || 0) + (latest.dwt_out || 0) : 0
    return `| **${st.ticker}** | ${st.name} | ${st.region || 'VN'} | ${(st.berths || []).length} bến | ${latest?.ym || '—'}: ${calls} lượt (${dwt > 0 ? formatDWT(dwt) : '—'}) |`
  })

  const freight = getFreightRates()
  const freightRows = freight?.indices
    ? Object.values(freight.indices).map((ind: any) => {
        const chg = ind.change_val > 0 ? `+${ind.change_val}` : String(ind.change_val)
        return `| **${ind.name} (${ind.symbol})** | ${ind.latest_value} ${ind.unit || 'pts'} | ${chg} (${ind.change_pct}%) | ${ind.latest_date} |`
      })
    : []

  const lines = [
    `# ⚓ TỔNG QUAN TÌNH BÁO CẢNG BIỂN VIỆT NAM`,
    kpis
      ? `- **Quy mô theo dõi**: ${kpis.total_port_authorities || 15} Cảng vụ | **30 ngày gần nhất**: ${formatCalls(kpis.total_calls_30d || 0)} • ${formatDWT(kpis.total_dwt_30d || 0)}`
      : '',
    `\n### 📋 Danh sách doanh nghiệp Cảng biển niêm yết (${stockRows.length} mã):`,
    `| Mã | Doanh nghiệp | Khu vực | Cầu bến | Tháng gần nhất |`,
    `|:---|:---|:---|:---:|:---|`,
    ...stockRows,
  ]

  if (freightRows.length > 0) {
    lines.push(
      `\n### 🌊 Chỉ số cước vận tải biển quốc tế:`,
      `| Chỉ số | Giá trị | Biến động | Cập nhật |`,
      `|:---|:---:|:---:|:---:|`,
      ...freightRows
    )
  }

  lines.push(`\n> **Gợi ý**: Truyền thêm \`symbol\` (vd: \`"GMD"\`, \`"PHP"\`, \`"HAH"\`, \`"DVP"\`) để xem bảng DWT 12 tháng, YoY và lịch tàu cập bến chi tiết.`)
  return lines.filter(Boolean).join('\n')
}

// 2. XUẤT NHẬP KHẨU HẢI QUAN -> Đã tách sang lib/mcp/customs-tools.ts (đầy đủ Cán cân FDI/Trong nước, 92 mặt hàng, 64 tỉnh/thành & 644 hồ sơ DN)

// 3. QUỸ MỞ & DÒNG TIỀN SMART MONEY
async function handleQuyMo(symUpper: string, rawQuery: string): Promise<string> {
  const { getFundsSnapshot } = await import('@/lib/fund-service')
  const snap = await getFundsSnapshot()

  if (symUpper) {
    const matchedFund = snap.funds.find(
      (f) => f.code.toUpperCase() === symUpper || f.name.toUpperCase().includes(symUpper)
    )
    if (matchedFund) {
      const holdRows = (matchedFund.holdings || [])
        .slice(0, 12)
        .map(
          (h, idx) =>
            `| ${idx + 1} | **${h.symbol}** | ${h.name || '—'} | ${h.industry || '—'} | ${h.weight.toFixed(2)}% |`
        )
      return [
        `# 💼 QUỸ ĐẦU TƯ MỞ: ${matchedFund.code} — ${matchedFund.name}`,
        `- **Công ty quản lý**: ${matchedFund.issuer} | **Loại quỹ**: ${matchedFund.category} | **NAV (${matchedFund.navDate})**: ${matchedFund.nav.toLocaleString('vi-VN')} đ`,
        `- **Hiệu suất**: YTD ${matchedFund.ytdReturn != null ? `${matchedFund.ytdReturn.toFixed(2)}%` : '—'} | 1 Năm ${matchedFund.return1Y != null ? `${matchedFund.return1Y.toFixed(2)}%` : '—'} | 3 Năm ${matchedFund.return3Y != null ? `${matchedFund.return3Y.toFixed(2)}%` : '—'}`,
        matchedFund.aumBillionVnd ? `- **Quy mô AUM**: ~${matchedFund.aumBillionVnd.toLocaleString('vi-VN')} tỷ VNĐ` : '',
        `\n### Top cổ phiếu nắm giữ:`,
        `| # | Mã | Doanh nghiệp | Ngành | Tỷ trọng |`,
        `|:---:|:---|:---|:---|:---:|`,
        ...(holdRows.length > 0 ? holdRows : ['| — | Chưa công bố danh mục chi tiết | — | — | — |']),
      ]
        .filter(Boolean)
        .join('\n')
    }

    const holdingFunds = snap.funds
      .map((f) => {
        const h = (f.holdings || []).find((it) => it.symbol.toUpperCase() === symUpper)
        return h ? { fund: f, weight: h.weight } : null
      })
      .filter((x): x is { fund: (typeof snap.funds)[number]; weight: number } => x !== null)
      .sort((a, b) => b.weight - a.weight)

    if (holdingFunds.length > 0) {
      const avgWeight =
        holdingFunds.reduce((sum, x) => sum + x.weight, 0) / holdingFunds.length
      const rows = holdingFunds.slice(0, 15).map(
        (x, i) =>
          `| ${i + 1} | **${x.fund.code}** | ${x.fund.issuer} | ${x.weight.toFixed(2)}% | ${x.fund.ytdReturn != null ? `${x.fund.ytdReturn.toFixed(1)}%` : '—'} |`
      )
      return [
        `# 💼 DÒNG TIỀN QUỸ MỞ NẮM GIỮ MÃ ${symUpper}`,
        `- **Số lượng quỹ mở đang nắm giữ**: **${holdingFunds.length}/${snap.fundsCount}** quỹ | **Tỷ trọng TB**: **${avgWeight.toFixed(2)}%** *(cập nhật ${snap.formattedDate})*`,
        `\n| # | Mã quỹ | Công ty QLQ | Tỷ trọng ${symUpper} | Lợi nhuận YTD |`,
        `|:---:|:---|:---|:---:|:---:|`,
        ...rows,
      ].join('\n')
    }

    return `Không tìm thấy quỹ mở nào công bố nắm giữ top đầu mã **${rawQuery || symUpper}** (trong ${snap.fundsCount} quỹ mở cập nhật ${snap.formattedDate}).`
  }

  const stockRows = snap.topStocks.slice(0, 15).map(
    (s) =>
      `| ${s.rank} | **${s.symbol}** | ${s.name || '—'} | ${s.industry} | ${s.fundCount} quỹ | ${s.avgWeight.toFixed(2)}% |`
  )
  const indRows = snap.topIndustries.slice(0, 8).map(
    (ind) => `| ${ind.rank} | **${ind.industry}** | ${ind.fundCount} quỹ | ${ind.avgWeight.toFixed(2)}% |`
  )
  const topYtd = [...snap.funds]
    .filter((f) => f.category === 'equity' && f.ytdReturn != null)
    .sort((a, b) => (b.ytdReturn ?? -999) - (a.ytdReturn ?? -999))
    .slice(0, 8)
    .map(
      (f, i) =>
        `| ${i + 1} | **${f.code}** | ${f.issuer} | ${f.ytdReturn?.toFixed(2)}% | ${f.return1Y != null ? `${f.return1Y.toFixed(2)}%` : '—'} |`
    )

  return [
    `# 💼 KHẨU VỊ ${snap.fundsCount} QUỸ ĐẦU TƯ MỞ VIỆT NAM (Cập nhật ${snap.formattedDate})`,
    `\n### 🏆 Top 15 cổ phiếu được các Quỹ mở nắm giữ nhiều nhất:`,
    `| # | Mã | Doanh nghiệp | Ngành | Số quỹ giữ | Tỷ trọng TB |`,
    `|:---:|:---|:---|:---|:---:|:---:|`,
    ...stockRows,
    `\n### 🏭 Top 8 nhóm ngành dẫn đầu tỷ trọng quỹ:`,
    `| # | Nhóm ngành | Số quỹ | Tỷ trọng TB |`,
    `|:---:|:---|:---:|:---:|`,
    ...indRows,
    `\n### 🚀 Top 8 Quỹ cổ phiếu hiệu suất YTD cao nhất:`,
    `| # | Mã quỹ | Công ty QLQ | YTD | 1 Năm |`,
    `|:---:|:---|:---|:---:|:---:|`,
    ...topYtd,
    `\n> **Gợi ý**: Truyền thêm \`symbol\` là mã cổ phiếu (vd \`"MWG"\`, \`"FPT"\`) hoặc mã quỹ (vd \`"DCDS"\`, \`"VEOF"\`) để soi chi tiết.`,
  ].join('\n')
}

// 4. NGÀNH ĐIỆN (đọc live từ getPowerDashboardBundle — 40 mã + NSMO + NOAA ENSO)
async function handleNganhDien(sym: string, query: string): Promise<string> {
  const { getPowerDashboardBundle } = await import('@/lib/nganh-dien-live-service')
  const bundle = await getPowerDashboardBundle()
  const stocks = bundle.stocks

  if (sym) {
    const st = stocks.find((p) => p.ticker.toUpperCase() === sym)
    if (!st) {
      return `Không tìm thấy mã **${sym}** trong danh mục Ngành Điện.\nCác mã đang theo dõi: **${stocks.map((p) => p.ticker).join(', ')}**.`
    }

    const plantRows = st.powerPlants.slice(0, 12).map(
      (pl) =>
        `| **${pl.name}** | ${pl.type} | ${pl.capacityMW} MW | ${pl.location} | ${pl.estSellingPrice ? `${pl.estSellingPrice.toLocaleString('vi-VN')} đ/kWh` : pl.pricingType || '—'} |`
    )

    return [
      `# ⚡ HỒ SƠ NGÀNH ĐIỆN: ${st.ticker} — ${st.name} (${st.exchange})`,
      `- **Nhóm**: ${st.category} | **Tổng công suất**: **${st.totalCapacityMW.toLocaleString('vi-VN')} MW**`,
      `- **Định giá live**: Thị giá ${st.currentPrice}k | Vốn hóa ${st.marketCap.toLocaleString('vi-VN')} tỷ | P/E ${st.pe}x | **P/E thực tế (sau KTPL)**: ${st.peAdjusted}x | P/B ${st.pb}x | Cổ tức ${st.dividendYield}%${st.grossMarginPct != null ? ` | Biên gộp ${st.grossMarginPct}%` : ''}`,
      `- **Cơ chế giá**: ${st.pricingMechanism}`,
      `- **Điều độ NSMO (${bundle.systemSummary.operatingDate || 'Mới nhất'})**: Pmax ${bundle.systemSummary.pMaxMW.toLocaleString('vi-VN')} MW · SMP TB ${bundle.smpMeta.avgDaySmp != null ? `${bundle.smpMeta.avgDaySmp.toLocaleString('vi-VN')} đ/kWh` : '—'} (${bundle.smpMeta.liveCyclesCount}/48 chu kỳ)${bundle.ensoOni?.latest ? ` · NOAA ENSO ${bundle.ensoOni.phaseVi} (ONI ${bundle.ensoOni.latest.anom > 0 ? '+' : ''}${bundle.ensoOni.latest.anom}°C)` : ''}`,
      `- **Kênh theo dõi**: ${st.eavTrackingChannel} • ${st.nsmoTrackingChannel}`,
      `\n### 🏭 Danh mục nhà máy điện (${st.powerPlants.length} nhà máy):`,
      `| Nhà máy | Loại hình | Công suất | Vị trí | Giá bán / Cơ chế |`,
      `|:---|:---|:---:|:---|:---|`,
      ...plantRows,
      `\n### 📈 Kết quả BCTC kỳ gần nhất (${st.q3Forecast.periodLabel || 'Q3/2026'}): **${st.q3Forecast.rating}**`,
      `- **Doanh thu**: ${st.q3Forecast.revenueEst} tỷ (${st.q3Forecast.revenueGrowthYoY >= 0 ? '+' : ''}${st.q3Forecast.revenueGrowthYoY}% YoY) | **LNST công ty mẹ**: ${st.q3Forecast.profitEst} tỷ (${st.q3Forecast.profitGrowthYoY >= 0 ? '+' : ''}${st.q3Forecast.profitGrowthYoY}% YoY)`,
      `- **Tín hiệu NSMO/EAV**: ${st.q3Forecast.nsmoEavSignal}`,
      st.q3Forecast.drivers.length > 0 ? `- **Động lực**: ${st.q3Forecast.drivers.join('; ')}` : '',
      st.q3Forecast.headwinds.length > 0 ? `- **Rủi ro**: ${st.q3Forecast.headwinds.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  let list = stocks
  if (query) {
    const qLower = query.toLowerCase()
    const filtered = stocks.filter(
      (p) =>
        p.category.toLowerCase().includes(qLower) ||
        p.name.toLowerCase().includes(qLower) ||
        p.powerPlants.some((pl) => pl.type.toLowerCase().includes(qLower))
    )
    if (filtered.length > 0) list = filtered
  }

  const rows = list.map(
    (p) =>
      `| **${p.ticker}** | ${p.category} | ${p.totalCapacityMW} MW | ${p.peAdjusted}x | ${p.dividendYield}% | ${p.q3Forecast.profitEst} tỷ (${p.q3Forecast.profitGrowthYoY >= 0 ? '+' : ''}${p.q3Forecast.profitGrowthYoY}%) | ${p.q3Forecast.rating} |`
  )

  return [
    `# ⚡ TỔNG QUAN DOANH NGHIỆP NGÀNH ĐIỆN (${list.length} mã · NSMO ${bundle.systemSummary.operatingDate || ''})`,
    `- **Hệ thống NSMO**: Pmax **${bundle.systemSummary.pMaxMW.toLocaleString('vi-VN')} MW** · Sản lượng ngày **${bundle.systemSummary.totalGenerationMillionKWh.toLocaleString('vi-VN')} tr kWh** · SMP TB **${bundle.smpMeta.avgDaySmp != null ? `${bundle.smpMeta.avgDaySmp.toLocaleString('vi-VN')} đ/kWh` : '—'}** (${bundle.smpMeta.liveCyclesCount}/48 chu kỳ thực, ${bundle.smpMeta.zeroPriceCyclesCount} chu kỳ 0đ)`,
    bundle.ensoOni?.latest
      ? `- **NOAA ENSO ONI (${bundle.ensoOni.latest.label})**: **${bundle.ensoOni.latest.anom > 0 ? '+' : ''}${bundle.ensoOni.latest.anom}°C — ${bundle.ensoOni.phaseVi}**`
      : '',
    `\n| Mã | Phân loại | Công suất | P/E thực tế | Cổ tức | LNST kỳ gần nhất | Đánh giá |`,
    `|:---|:---|:---:|:---:|:---:|:---:|:---|`,
    ...rows,
    `\n> **Gợi ý**: Truyền thêm \`symbol\` (vd: \`"REE"\`, \`"POW"\`, \`"PC1"\`, \`"NT2"\`, \`"VSH"\`, \`"QTP"\`) để xem chi tiết từng nhà máy điện & giá bán.`,
  ]
    .filter(Boolean)
    .join('\n')
}

// 5. NGÀNH THỦY SẢN (đọc live từ getLiveSeafoodBundle — 14 mã + Hải quan + FX + Drewry WCI)
async function handleThuySan(sym: string, query: string): Promise<string> {
  const { getLiveSeafoodBundle } = await import('@/lib/thuy-san-server')
  const bundle = await getLiveSeafoodBundle()
  const stocks = bundle.stocks
  const usdVnd = bundle.fxRates.find((f) => f.id === 'VND_USD')

  if (sym) {
    const st = stocks.find((s) => s.ticker.toUpperCase() === sym)
    if (!st) {
      return `Không tìm thấy mã **${sym}** trong danh mục Ngành Thủy sản.\nCác mã đang theo dõi: **${stocks.map((s) => s.ticker).join(', ')}**.`
    }

    const mktRows = st.keyMarkets.map(
      (m) =>
        `| **${m.market}** | ${m.share}% | ${m.growthYoY >= 0 ? '+' : ''}${m.growthYoY}% | ${m.status} | ${m.note} |`
    )

    return [
      `# 🐟 HỒ SƠ NGÀNH THỦY SẢN: ${st.ticker} — ${st.name} (${st.exchange})`,
      `- **Nhóm sản phẩm**: ${st.category} (${st.mainProducts.join(', ')})`,
      `- **Định giá live (${bundle.priceUpdatedLabel})**: Thị giá ${st.currentPrice}k | Vốn hóa ${st.marketCap.toLocaleString('vi-VN')} tỷ | P/E ${st.pe}x | **P/E thực tế (sau KTPL)**: ${st.peAdjusted ?? st.pe}x | P/B ${st.pb}x | Cổ tức ${st.dividendYield ?? 0}%${st.grossMarginPct != null ? ` | Biên gộp ${st.grossMarginPct}%` : ''}`,
      `- **Tự chủ vùng nuôi**: ${st.farmingAutonomy.rate}${st.farmingAutonomy.areaHa ? ` (${st.farmingAutonomy.areaHa} ha)` : ''} — ${st.farmingAutonomy.description}`,
      `- **Vĩ mô ngành**: XK Hải quan ${bundle.macroOverview.periodLabel} đạt **${bundle.macroOverview.totalExportBillionUSD} tỷ USD** (${bundle.macroOverview.growthYtdYoY >= 0 ? '+' : ''}${bundle.macroOverview.growthYtdYoY}% YoY)${bundle.wciFreight?.latestValue ? ` · Drewry WCI **$${bundle.wciFreight.latestValue.toLocaleString('en-US')}/FEU**` : ''}${usdVnd ? ` · USD/VND **${usdVnd.price}**` : ''}`,
      `\n### 🌍 Cơ cấu thị trường xuất khẩu:`,
      `| Thị trường | Tỷ trọng | Tăng trưởng YoY | Trạng thái | Ghi chú |`,
      `|:---|:---:|:---:|:---:|:---|`,
      ...mktRows,
      `\n### 📈 Kết quả BCTC kỳ gần nhất (${st.q3Forecast.periodLabel || bundle.latestPeriodLabel} — **${st.q3Forecast.rating}**):`,
      `- **Kỳ trước (${st.q2Actual.periodLabel || 'Q2'})**: DT ${st.q2Actual.revenue} tỷ | LNST mẹ ${st.q2Actual.netProfit} tỷ (${st.q2Actual.growthYoY >= 0 ? '+' : ''}${st.q2Actual.growthYoY}% YoY)`,
      `- **Kỳ mới nhất (${st.q3Forecast.periodLabel || bundle.latestPeriodLabel})**: DT ${st.q3Forecast.revenueEst} tỷ (${st.q3Forecast.revenueGrowthYoY >= 0 ? '+' : ''}${st.q3Forecast.revenueGrowthYoY}% YoY) | LNST mẹ ${st.q3Forecast.profitEst} tỷ (${st.q3Forecast.profitGrowthYoY >= 0 ? '+' : ''}${st.q3Forecast.profitGrowthYoY}% YoY)`,
      `- **Tín hiệu VASEP**: ${st.q3Forecast.vasepSignal}`,
      st.q3Forecast.drivers.length > 0 ? `- **Động lực**: ${st.q3Forecast.drivers.join('; ')}` : '',
      st.q3Forecast.headwinds.length > 0 ? `- **Rủi ro**: ${st.q3Forecast.headwinds.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }

  let list = stocks
  if (query) {
    const qLower = query.toLowerCase()
    const filtered = stocks.filter(
      (s) =>
        s.category.toLowerCase().includes(qLower) ||
        s.name.toLowerCase().includes(qLower)
    )
    if (filtered.length > 0) list = filtered
  }

  const rows = list.map(
    (s) =>
      `| **${s.ticker}** | ${s.category} | ${s.peAdjusted ?? s.pe}x | ${s.grossMarginPct != null ? `${s.grossMarginPct}%` : '—'} | ${s.farmingAutonomy.rate} | ${s.q3Forecast.profitEst} tỷ (${s.q3Forecast.profitGrowthYoY >= 0 ? '+' : ''}${s.q3Forecast.profitGrowthYoY}%) | ${s.q3Forecast.rating} |`
  )

  return [
    `# 🐟 TỔNG QUAN DOANH NGHIỆP THỦY SẢN (${list.length} mã · ${bundle.bctcSourceLabel})`,
    `- **Xuất khẩu Hải quan (${bundle.macroOverview.periodLabel})**: **${bundle.macroOverview.totalExportBillionUSD} tỷ USD** (${bundle.macroOverview.growthYtdYoY >= 0 ? '+' : ''}${bundle.macroOverview.growthYtdYoY}% YoY) · ${bundle.macroOverview.monthLabel}: **${bundle.macroOverview.latestMonthExportBillionUSD} tỷ USD** (${bundle.macroOverview.latestMonthGrowthYoY >= 0 ? '+' : ''}${bundle.macroOverview.latestMonthGrowthYoY}% YoY)`,
    `- **Đầu vào & Logistics**: ${bundle.wciFreight?.latestValue ? `Drewry WCI **$${bundle.wciFreight.latestValue.toLocaleString('en-US')}/FEU** (${bundle.wciFreight.latestDate || ''})` : 'WCI —'}${usdVnd ? ` · USD/VND **${usdVnd.price}**` : ''}`,
    `\n| Mã | Phân nhóm | P/E thực | Biên gộp | Tự chủ nuôi | LNST ${bundle.latestPeriodLabel} | Triển vọng |`,
    `|:---|:---|:---:|:---:|:---:|:---:|:---|`,
    ...rows,
    `\n> **Gợi ý**: Truyền thêm \`symbol\` (vd: \`"VHC"\`, \`"ANV"\`, \`"FMC"\`, \`"IDI"\`, \`"MPC"\`) để xem chi tiết thị trường xuất khẩu & tín hiệu VASEP.`,
  ].join('\n')
}

// 6. KINH TẾ VĨ MÔ VIỆT NAM -> Đã tách sang lib/mcp/macro-tools.ts (đầy đủ 17 chỉ tiêu & tối ưu token)

// 7. GIÁ 52 HÀNG HÓA THẾ GIỚI & TRONG NƯỚC + CƯỚC VẬN TẢI BIỂN (đồng bộ data/commodities_snapshot.json)
function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`
}

function fmtPriceNum(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString('en-US')
  if (Math.abs(v) >= 10) return v.toFixed(2)
  return v.toFixed(3)
}

function normalizeSearchText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim()
}

async function handleHangHoa(sym: string, query: string): Promise<string> {
  const [{ getCommoditiesSnapshot }, { COMMODITY_CATEGORIES }] = await Promise.all([
    import('@/lib/commodities-service'),
    import('@/lib/commodities-config'),
  ])

  const snap = getCommoditiesSnapshot()
  const items = snap.items || []
  if (items.length === 0) {
    return 'Chưa có dữ liệu bảng giá hàng hóa (data/commodities_snapshot.json trống).'
  }

  const catLabelMap = new Map(COMMODITY_CATEGORIES.map((c) => [c.id, c]))
  const updatedStr = snap.updatedAt ? snap.updatedAt.slice(0, 16).replace('T', ' ') : '—'

  // Lọc theo mã cổ phiếu hưởng lợi / chịu áp lực chi phí (hoặc mã hàng hóa)
  if (sym) {
    const matched = items.filter(
      (it) =>
        it.beneficiaryStocks.includes(sym) ||
        it.costPressureStocks.includes(sym) ||
        it.symbol.toUpperCase() === sym ||
        it.id.toUpperCase() === sym
    )
    if (matched.length > 0) {
      const rows = matched.map((it) => {
        const role = it.beneficiaryStocks.includes(sym)
          ? 'Hưởng lợi (đầu ra)'
          : it.costPressureStocks.includes(sym)
            ? 'Áp lực chi phí (đầu vào)'
            : 'Chỉ số trực tiếp'
        return `| **${it.nameVi}** (${it.exchange}) | ${fmtPriceNum(it.price)} ${it.unit} | ${fmtPct(it.pct1d)} | ${fmtPct(it.pct1w)} | ${fmtPct(it.pct1m)} | ${fmtPct(it.pctYtd)} | ${fmtPct(it.pct1y)} | ${role} |`
      })
      const notes = matched
        .slice(0, 6)
        .map((it) => `- **${it.nameVi}**: ${it.impactNote}`)
      return [
        `# 🌐 HÀNG HÓA TÁC ĐỘNG TRỰC TIẾP TỚI MÃ ${sym} (${matched.length} mặt hàng • cập nhật ${updatedStr})`,
        `| Mặt hàng | Giá mới nhất | 1D | 1W | 1M | YTD | 1Y | Chiều tác động |`,
        `|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---|`,
        ...rows,
        `\n### Ghi chú cơ chế tác động:`,
        ...notes,
        `\n*Nguồn: dulieudautu.com/hang-hoa (Yahoo Finance, SHFE/DCE/ZCE/INE EastMoney, Baltic Exchange, Drewry WCI).*`,
      ].join('\n')
    }
  }

  // Lọc theo từ khóa nhóm hàng / mặt hàng (hỗ trợ nhiều từ khóa phân tách bởi dấu phẩy)
  if (query) {
    const tokens = query
      .split(',')
      .map((t) => normalizeSearchText(t))
      .filter(Boolean)
      .slice(0, 3)

    const matched = items.filter((it) => {
      const catMeta = catLabelMap.get(it.category)
      const haystack = normalizeSearchText(
        `${it.id} ${it.symbol} ${it.nameVi} ${it.nameEn} ${it.exchange} ${catMeta?.label || ''} ${catMeta?.shortLabel || ''} ${it.beneficiaryStocks.join(' ')} ${it.costPressureStocks.join(' ')}`
      )
      return tokens.some((tok) => haystack.includes(tok))
    })

    if (matched.length > 0) {
      const rows = matched.slice(0, 25).map((it) => {
        const stocks = it.beneficiaryStocks.slice(0, 4).join(', ') || '—'
        return `| **${it.nameVi}** | ${fmtPriceNum(it.price)} ${it.unit} | ${fmtPct(it.pct1d)} | ${fmtPct(it.pct1w)} | ${fmtPct(it.pct1m)} | ${fmtPct(it.pctYtd)} | ${fmtPct(it.pct1y)} | ${stocks} | ${it.latestDate || '—'} |`
      })
      const notes = matched
        .slice(0, 5)
        .map((it) => `- **${it.nameVi}** (${it.exchange}): ${it.impactNote}`)
      return [
        `# 🌐 BẢNG GIÁ HÀNG HÓA LỌC THEO "${query}" (${matched.length}/${items.length} mặt hàng • cập nhật ${updatedStr})`,
        `| Mặt hàng | Giá hiện tại | 1D | 1W | 1M | YTD | 1Y | CP hưởng lợi | Ngày |`,
        `|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---|:---:|`,
        ...rows,
        `\n### Tác động lên doanh nghiệp niêm yết VN:`,
        ...notes,
        `\n*Nguồn: dulieudautu.com/hang-hoa.*`,
      ].join('\n')
    }
  }

  // Tổng quan toàn bộ 52 mặt hàng chia theo 7 nhóm ngành hàng hóa
  const sections: string[] = [
    `# 🌐 BẢNG GIÁ ${items.length} HÀNG HÓA THẾ GIỚI & CƯỚC VẬN TẢI BIỂN (Cập nhật ${updatedStr})`,
  ]
  for (const cat of COMMODITY_CATEGORIES) {
    const groupItems = items.filter((it) => it.category === cat.id && it.price != null)
    if (groupItems.length === 0) continue
    sections.push(`\n## ${cat.label} (${groupItems.length} mặt hàng)`)
    sections.push(`| Mặt hàng | Giá | 1D | 1M | YTD | 1Y | CP VN liên quan |`)
    sections.push(`|:---|:---:|:---:|:---:|:---:|:---:|:---|`)
    for (const it of groupItems) {
      const stocks = it.beneficiaryStocks.slice(0, 4).join(', ') || '—'
      sections.push(
        `| **${it.nameVi}** | ${fmtPriceNum(it.price)} ${it.unit} | ${fmtPct(it.pct1d)} | ${fmtPct(it.pct1m)} | ${fmtPct(it.pctYtd)} | ${fmtPct(it.pct1y)} | ${stocks} |`
      )
    }
  }
  sections.push(
    `\n> **Mẹo tra cứu sâu**: Truyền \`symbol\` (vd: \`"HPG"\`, \`"STK"\`, \`"DPM"\`, \`"GVR"\`, \`"GAS"\`) để xem đúng các hàng hóa tác động lên mã đó, hoặc \`query\` (vd: \`"dệt may"\`, \`"phân bón"\`, \`"thép"\`, \`"cước"\`).`,
    `*Nguồn: dulieudautu.com/hang-hoa (Yahoo Finance, SHFE/DCE/ZCE/INE, Baltic Exchange, Drewry WCI).*`
  )
  return sections.join('\n')
}

// 7b. DÒNG TIỀN KHỐI NGOẠI 3 SÀN & THANH KHOẢN VN-INDEX
async function handleKhoiNgoai(sym: string, query: string, periods?: number): Promise<string> {
  const { getForeignFlowData } = await import('@/lib/foreign-flow-service')
  const snap = await withTimeout(getForeignFlowData(), 4000, null)
  if (!snap) {
    return 'Chưa có dữ liệu dòng tiền khối ngoại (snapshot chưa được khởi tạo).'
  }

  const fmtBn = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`
  const s = snap.summary
  const qUpper = query.toUpperCase()
  const floorKey: 'HOSE' | 'HNX' | 'UPCOM' = qUpper.includes('HNX')
    ? 'HNX'
    : qUpper.includes('UPCOM')
      ? 'UPCOM'
      : 'HOSE'

  const nDays = Math.max(5, Math.min(30, periods || 10))
  const floorHist = (snap.history?.[floorKey] || []).slice(-nDays).reverse()
  const liqHist = (snap.liquidity || []).slice(-nDays).reverse()
  const latestLiq = liqHist[0]

  const lines: string[] = [
    `# 🌍 DÒNG TIỀN KHỐI NGOẠI 3 SÀN & THANH KHOẢN VN-INDEX (Ngày ${snap.asOf})`,
    `### 1. Tổng hợp Giao dịch Khối ngoại (đơn vị: Tỷ VNĐ)`,
    `- **HOSE phiên ${snap.asOf}**: Mua **${s.hoseBuy1d.toFixed(1)}** tỷ | Bán **${s.hoseSell1d.toFixed(1)}** tỷ | **Ròng: ${fmtBn(s.hoseNet1d)} tỷ**`,
    `- **Lũy kế ròng HOSE**: 5 phiên **${fmtBn(s.hoseNet5d)} tỷ** | 20 phiên **${fmtBn(s.hoseNet20d)} tỷ** | 60 phiên **${fmtBn(s.hoseNet60d)} tỷ**`,
    `- **HNX 1D**: ${fmtBn(s.hnxNet1d)} tỷ | **UPCOM 1D**: ${fmtBn(s.upcomNet1d)} tỷ | **Tổng ròng 3 sàn 1D: ${fmtBn(s.total3FloorsNet1d)} tỷ**`,
  ]

  if (latestLiq) {
    const vsMa20 =
      latestLiq.ma20ValBn && latestLiq.ma20ValBn > 0
        ? `${(((latestLiq.totalValBn - latestLiq.ma20ValBn) / latestLiq.ma20ValBn) * 100 >= 0 ? '+' : '')}${(((latestLiq.totalValBn - latestLiq.ma20ValBn) / latestLiq.ma20ValBn) * 100).toFixed(1)}% so với MA20`
        : '—'
    lines.push(
      `\n### 2. Thanh khoản & VN-Index mới nhất (${latestLiq.date})`,
      `- **VN-Index**: **${latestLiq.close.toFixed(2)}** điểm (${latestLiq.pctChange >= 0 ? '+' : ''}${latestLiq.pctChange.toFixed(2)}%)`,
      `- **Tổng GTGD HOSE**: **${Math.round(latestLiq.totalValBn).toLocaleString('vi-VN')} tỷ** (Khớp lệnh ${Math.round(latestLiq.matchedValBn).toLocaleString('vi-VN')} tỷ • Thỏa thuận ${Math.round(latestLiq.putThroughValBn).toLocaleString('vi-VN')} tỷ • ${vsMa20})`
    )
  }

  // Kiểm tra mã cổ phiếu cụ thể nếu người dùng truyền symbol
  if (sym) {
    const foundBuy = (snap.topBuy || []).find((x) => x.symbol.toUpperCase() === sym)
    const foundSell = (snap.topSell || []).find((x) => x.symbol.toUpperCase() === sym)
    const hit = foundBuy || foundSell
    if (hit) {
      lines.push(
        `\n### 🎯 Trạng thái Khối ngoại mã ${sym} (${hit.floor}):`,
        `- **Mua**: ${hit.buyValBn.toFixed(2)} tỷ | **Bán**: ${hit.sellValBn.toFixed(2)} tỷ | **Ròng**: **${fmtBn(hit.netValBn)} tỷ** (${hit.netVol >= 0 ? '+' : ''}${hit.netVol.toLocaleString('vi-VN')} cp)${hit.roomRemainPct != null ? ` | **Room ngoại còn lại**: ${hit.roomRemainPct.toFixed(2)}%` : ''}`
      )
    } else {
      lines.push(`\n> Mã **${sym}** không nằm trong Top Mua/Bán ròng lớn nhất phiên ${snap.asOf}.`)
    }
  }

  // Top 10 Mua ròng & Bán ròng
  const topBuyRows = (snap.topBuy || []).slice(0, 10).map(
    (x, i) =>
      `| ${i + 1} | **${x.symbol}** (${x.floor}) | **+${x.netValBn.toFixed(1)}** | ${x.buyValBn.toFixed(1)} / ${x.sellValBn.toFixed(1)} | ${x.roomRemainPct != null ? `${x.roomRemainPct.toFixed(1)}%` : '—'} |`
  )
  const topSellRows = (snap.topSell || []).slice(0, 10).map(
    (x, i) =>
      `| ${i + 1} | **${x.symbol}** (${x.floor}) | **${x.netValBn.toFixed(1)}** | ${x.buyValBn.toFixed(1)} / ${x.sellValBn.toFixed(1)} | ${x.roomRemainPct != null ? `${x.roomRemainPct.toFixed(1)}%` : '—'} |`
  )

  if (topBuyRows.length > 0) {
    lines.push(
      `\n### 3. Top 10 Cổ phiếu Khối ngoại MUA RÒNG (${snap.asOf})`,
      `| # | Mã | Ròng (tỷ) | Mua / Bán (tỷ) | Room ngoại còn |`,
      `|:---:|:---|:---:|:---:|:---:|`,
      ...topBuyRows
    )
  }
  if (topSellRows.length > 0) {
    lines.push(
      `\n### 4. Top 10 Cổ phiếu Khối ngoại BÁN RÒNG (${snap.asOf})`,
      `| # | Mã | Ròng (tỷ) | Mua / Bán (tỷ) | Room ngoại còn |`,
      `|:---:|:---|:---:|:---:|:---:|`,
      ...topSellRows
    )
  }

  if (floorHist.length > 0) {
    const liqMap = new Map(liqHist.map((l) => [l.date, l]))
    const histRows = floorHist.map((d) => {
      const l = liqMap.get(d.date)
      const vniCol = l ? `${l.close.toFixed(1)} (${l.pctChange >= 0 ? '+' : ''}${l.pctChange.toFixed(2)}%)` : '—'
      const valCol = l ? `${Math.round(l.totalValBn).toLocaleString('vi-VN')} tỷ` : '—'
      return `| ${d.date} | ${d.buyValBn.toFixed(1)} | ${d.sellValBn.toFixed(1)} | **${fmtBn(d.netValBn)}** | ${vniCol} | ${valCol} |`
    })
    lines.push(
      `\n### 5. Diễn biến Khối ngoại sàn ${floorKey} & Thanh khoản (${floorHist.length} phiên gần nhất)`,
      `| Ngày | Mua (tỷ) | Bán (tỷ) | Ròng (tỷ) | VN-Index | GTGD HOSE |`,
      `|:---|:---:|:---:|:---:|:---:|:---:|`,
      ...histRows
    )
  }

  lines.push(`\n*Nguồn: dulieudautu.com/thi-truong?tab=foreign (${snap.source}).*`)
  return lines.join('\n')
}

// 7c. ĐỊNH GIÁ & KQKD TOÀN THỊ TRƯỜNG + 19 NGÀNH ICB
async function handleDinhGiaNganh(sym: string, query: string): Promise<string> {
  const { getIndustryFullData } = await import('@/lib/industry-service')
  const data = await getIndustryFullData()
  const ms = data.summary

  const lines: string[] = [
    `# 📊 ĐỊNH GIÁ & KQKD TOÀN THỊ TRƯỜNG VÀ 19 NGÀNH ICB (Kỳ ${ms.latestQuarter})`,
    `- **Toàn thị trường (${ms.trackedSymbols}/${ms.totalSymbols} mã)**: Vốn hóa **${Math.round(ms.marketCap).toLocaleString('vi-VN')} tỷ VNĐ** | **P/E: ${ms.pe.toFixed(2)}x** | **P/B: ${ms.pb.toFixed(2)}x**`,
    `- **KQKD quý ${ms.latestQuarter}**: Doanh thu **${Math.round(ms.revenue).toLocaleString('vi-VN')} tỷ** (${fmtPct(ms.revenueYoy)} YoY) | LNST **${Math.round(ms.lnst).toLocaleString('vi-VN')} tỷ** (${fmtPct(ms.lnstYoy)} YoY)${ms.roe != null ? ` | ROE ${ms.roe.toFixed(1)}%` : ''}`,
  ]

  // Tìm ngành cụ thể nếu truyền symbol hoặc query
  let targetSectors = data.sectors
  if (sym) {
    const bySym = data.sectors.filter((sec) => sec.allSymbols.includes(sym))
    if (bySym.length > 0) targetSectors = bySym
  } else if (query) {
    const tokens = query
      .split(',')
      .map((t) => normalizeSearchText(t))
      .filter(Boolean)
      .slice(0, 3)
    const byQuery = data.sectors.filter((sec) => {
      const hay = normalizeSearchText(`${sec.name} ${sec.l1Name} ${sec.code} ${sec.level4.map((l) => l.name_vi).join(' ')}`)
      return tokens.some((tok) => hay.includes(tok))
    })
    if (byQuery.length > 0) targetSectors = byQuery
  }

  // Nếu khớp 1–3 ngành cụ thể -> trả chi tiết sâu kèm lịch sử P/E, P/B 1Y/3Y/5Y/10Y + Top cổ phiếu
  if ((sym || query) && targetSectors.length > 0 && targetSectors.length <= 3) {
    for (const sec of targetSectors) {
      const valMatch = data.valuationOverview.find(
        (v) =>
          normalizeSearchText(v.name_vi) === normalizeSearchText(sec.name) ||
          normalizeSearchText(v.name_vi).includes(normalizeSearchText(sec.name)) ||
          normalizeSearchText(sec.name).includes(normalizeSearchText(v.name_vi))
      )

      lines.push(
        `\n## 🏭 Ngành ${sec.name} (ICB ${sec.code} • ${sec.symbolCount} mã)`,
        `- **Quy mô**: Vốn hóa **${Math.round(sec.marketCap).toLocaleString('vi-VN')} tỷ** (${sec.marketCapRatio.toFixed(1)}% thị trường) | **P/E**: ${sec.pe != null ? `${sec.pe.toFixed(2)}x` : '—'} | **P/B**: ${sec.pb != null ? `${sec.pb.toFixed(2)}x` : '—'}`,
        `- **KQKD ${ms.latestQuarter}**: Doanh thu **${Math.round(sec.revenue).toLocaleString('vi-VN')} tỷ** (${fmtPct(sec.revenueYoy)} YoY) | LNST **${Math.round(sec.lnst).toLocaleString('vi-VN')} tỷ** (${fmtPct(sec.lnstYoy)} YoY)`
      )

      if (valMatch) {
        const h1 = valMatch.history?.['1y']
        const h3 = valMatch.history?.['3y']
        const h5 = valMatch.history?.['5y']
        const h10 = valMatch.history?.['10y']
        lines.push(
          `\n### So sánh định giá ${valMatch.name_vi} với lịch sử (Trung vị / Median):`,
          `| Chỉ số | Hiện tại | TV 1 năm | TV 3 năm | TV 5 năm | TV 10 năm |`,
          `|:---|:---:|:---:|:---:|:---:|:---:|`,
          `| **P/E** | **${valMatch.current.pe.median.toFixed(2)}x** | ${h1 ? `${h1.pe.median.toFixed(2)}x` : '—'} | ${h3 ? `${h3.pe.median.toFixed(2)}x` : '—'} | ${h5 ? `${h5.pe.median.toFixed(2)}x` : '—'} | ${h10 ? `${h10.pe.median.toFixed(2)}x` : '—'} |`,
          `| **P/B** | **${valMatch.current.pb.median.toFixed(2)}x** | ${h1 ? `${h1.pb.median.toFixed(2)}x` : '—'} | ${h3 ? `${h3.pb.median.toFixed(2)}x` : '—'} | ${h5 ? `${h5.pb.median.toFixed(2)}x` : '—'} | ${h10 ? `${h10.pb.median.toFixed(2)}x` : '—'} |`,
          `| **P/S** | **${valMatch.current.ps.median.toFixed(2)}x** | ${h1 ? `${h1.ps.median.toFixed(2)}x` : '—'} | ${h3 ? `${h3.ps.median.toFixed(2)}x` : '—'} | ${h5 ? `${h5.ps.median.toFixed(2)}x` : '—'} | ${h10 ? `${h10.ps.median.toFixed(2)}x` : '—'} |`
        )

        const topStocks = (valMatch.stockDetails || [])
          .slice()
          .sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0))
          .slice(0, 10)
        if (topStocks.length > 0) {
          lines.push(
            `\n### Top ${topStocks.length} Cổ phiếu vốn hóa lớn nhất ngành ${sec.name}:`,
            `| Mã | Vốn hóa (tỷ) | Thị giá | P/E | P/B | ROE |`,
            `|:---|:---:|:---:|:---:|:---:|:---:|`,
            ...topStocks.map(
              (st) =>
                `| **${st.symbol}** | ${st.marketCap != null ? Math.round(st.marketCap).toLocaleString('vi-VN') : '—'} | ${st.price != null ? st.price.toLocaleString('vi-VN') : '—'} | ${st.pe != null ? `${st.pe.toFixed(1)}x` : '—'} | ${st.pb != null ? `${st.pb.toFixed(2)}x` : '—'} | ${st.roe != null ? `${st.roe.toFixed(1)}%` : '—'} |`
            )
          )
        }
      }
    }
    lines.push(`\n*Nguồn: dulieudautu.com/nganh (dữ liệu định giá cập nhật đồng bộ theo thị giá live).*`)
    return lines.join('\n')
  }

  // Bảng tổng quan toàn bộ 19 ngành ICB L2
  const secRows = data.sectors.map((sec) => {
    const valMatch = data.valuationOverview.find(
      (v) =>
        normalizeSearchText(v.name_vi) === normalizeSearchText(sec.name) ||
        normalizeSearchText(v.name_vi).includes(normalizeSearchText(sec.name))
    )
    const pe5y = valMatch?.history?.['5y']?.pe?.median
    const pb5y = valMatch?.history?.['5y']?.pb?.median
    return `| **${sec.name}** (${sec.symbolCount}) | ${Math.round(sec.marketCap).toLocaleString('vi-VN')} (${sec.marketCapRatio.toFixed(1)}%) | ${sec.pe != null ? `${sec.pe.toFixed(1)}x` : '—'}${pe5y ? ` / ${pe5y.toFixed(1)}x` : ''} | ${sec.pb != null ? `${sec.pb.toFixed(2)}x` : '—'}${pb5y ? ` / ${pb5y.toFixed(2)}x` : ''} | ${fmtPct(sec.revenueYoy)} | ${fmtPct(sec.lnstYoy)} |`
  })

  lines.push(
    `\n### Bảng xếp hạng 19 Ngành ICB Cấp 2 (Định giá hiện tại / Trung vị 5 năm):`,
    `| Ngành (số mã) | Vốn hóa tỷ (% TT) | P/E (Nay / TV 5Y) | P/B (Nay / TV 5Y) | DT YoY | LNST YoY |`,
    `|:---|:---:|:---:|:---:|:---:|:---:|`,
    ...secRows,
    `\n> **Mẹo tra cứu sâu**: Truyền \`query\` (vd: \`"ngân hàng"\`, \`"bất động sản"\`, \`"chứng khoán"\`, \`"bán lẻ"\`) hoặc \`symbol\` (vd: \`"HPG"\`, \`"FPT"\`) để xem lịch sử P/E-P/B 1Y/3Y/5Y/10Y và Top 10 cổ phiếu đầu ngành.`,
    `*Nguồn: dulieudautu.com/nganh.*`
  )
  return lines.join('\n')
}

// 8. SỰ KIỆN, CÔNG BỐ THÔNG TIN & GIAO DỊCH NỘI BỘ TOÀN THỊ TRƯỜNG
async function handleSuKienThiTruong(sym: string, query: string): Promise<string> {
  const { getDisclosuresBySymbol, getRecentMarketDisclosures } = await import('@/lib/disclosures')

  const qUpper = query.toUpperCase()
  const docTypeFilter =
    qUpper.includes('CO_TUC') || qUpper.includes('CỔ TỨC')
      ? 'CO_TUC'
      : qUpper.includes('NOI_BO') || qUpper.includes('NỘI BỘ')
        ? 'GIAO_DICH_NOI_BO'
        : qUpper.includes('DHDCD') || qUpper.includes('ĐHĐCĐ')
          ? 'DHDCD'
          : undefined

  // Nếu hỏi riêng giao dịch nội bộ toàn thị trường -> gọi Stockbiz insider actions (kèm fallback)
  if (docTypeFilter === 'GIAO_DICH_NOI_BO' && !sym) {
    const insiders = await withTimeout(
      import('@/lib/insider-actions-service').then((m) => m.getInsiderActions({ limit: 20 })),
      2500,
      []
    )
    if (insiders.length > 0) {
      const rows = insiders.map(
        (it) =>
          `| ${it.date} | **${it.symbol}** | ${it.name} (${it.position}) | **${it.transaction}** | ${it.sharesFormatted} cp |`
      )
      return [
        `# 👤 GIAO DỊCH NỘI BỘ LÃNH ĐẠO MỚI NHẤT TOÀN THỊ TRƯỜNG`,
        `| Ngày | Mã | Người thực hiện | Giao dịch | Khối lượng |`,
        `|:---|:---:|:---|:---|:---|`,
        ...rows,
      ].join('\n')
    }
  }

  const list = sym
    ? getDisclosuresBySymbol(sym, 20)
    : getRecentMarketDisclosures({ limit: 25, docType: docTypeFilter })

  const items = list.slice(0, 20)
  if (items.length === 0) {
    return `Không tìm thấy sự kiện công bố thông tin mới nào${sym ? ` cho mã ${sym}` : ''}.`
  }

  const lines = items.map(
    (it, idx) =>
      `${idx + 1}. **[${it.symbol}]** (${it.published_at}) \`${it.doc_type_label || it.doc_type}\` — ${it.title}`
  )

  return [
    `# 📰 CÔNG BỐ THÔNG TIN & SỰ KIỆN MỚI NHẤT${sym ? ` — MÃ ${sym}` : ' TOÀN THỊ TRƯỜNG'}`,
    ...lines,
  ].join('\n')
}
