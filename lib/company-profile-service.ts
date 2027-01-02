import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type {
  CompanyFullProfileData,
  ShareholderItem,
  OwnershipStructure,
  SubsidiaryItem,
  InsiderTradeItem,
} from './company-profile-types'
import { fetchDirectCompanyProfile } from './direct-market-bot'
import { getInsiderActions, translatePosition, type InsiderActionRecord } from './insider-actions-service'
import { getReadOnlyDb, createLruCache } from './sqlite-cache'

let supabaseInstance: SupabaseClient | null = null
function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  supabaseInstance = createClient(url, key)
  return supabaseInstance
}

const PROFILE_LRU = createLruCache<CompanyFullProfileData>(300, 10 * 60 * 1000)
const PROFILE_NEGATIVE_LRU = createLruCache<boolean>(500, 60 * 1000)

const SLICE_COLORS = [
  '#3b82f6', // blue
  '#ef4444', // red
  '#10b981', // green
  '#f59e0b', // amber
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
  '#14b8a6', // teal
  '#6366f1', // indigo
]

const CACHE_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'shareholder_cache')

function parseAnyDateToVn(dateStr: string | null | undefined): string {
  if (!dateStr) return ''
  const match = String(dateStr).match(/\/Date\((\d+)\)\//)
  if (match) {
    const d = new Date(parseInt(match[1], 10))
    const day = String(d.getDate()).padStart(2, '0')
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const year = d.getFullYear()
    return `${day}/${month}/${year}`
  }
  let s = String(dateStr)
  if (s.includes('T')) {
    s = s.split('T')[0]
  }
  if (s.includes('-')) {
    const parts = s.split('-')
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
  }
  return s
}

function getTradeTimestamp(dStr: string): number {
  if (!dStr) return 0
  if (dStr.includes('/')) {
    const parts = dStr.split('/')
    if (parts.length === 3) {
      return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0])).getTime()
    }
  }
  if (dStr.includes('-')) {
    const parts = dStr.split('T')[0].split('-')
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getTime()
      }
      return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0])).getTime()
    }
  }
  return 0
}

const STATE_SHAREHOLDER_RE =
  /nhà nước|ngân hàng nhà nước|\bsbv\b|\bscic\b|bộ tài chính|bộ quốc phòng|bộ công thương|bộ giao thông|bộ xây dựng|bộ nông nghiệp|ubnd|ủy ban nhân dân|ủy ban quản lý vốn|tổng công ty đầu tư và kinh doanh vốn|tập đoàn công nghiệp.*viễn thông quân đội|\bviettel\b|tập đoàn dầu khí|\bpvn\b|tập đoàn điện lực|\bevn\b|tập đoàn công nghiệp than|\btkv\b|\bvnpt\b|\bmobifone\b|tập đoàn hóa chất|\bvinachem\b|tập đoàn công nghiệp cao su/i

function sanitizePct(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0 || n > 100) return 0
  return Number(n.toFixed(2))
}

function buildPieChartData(shareholders: ShareholderItem[]) {
  const valid = shareholders.filter(
    (sh) => Number.isFinite(sh.rate) && sh.rate > 0 && sh.rate <= 100
  )
  const top9 = valid.slice(0, 9)
  const top9Sum = top9.reduce((acc, cur) => acc + cur.rate, 0)
  const otherRate = Math.max(0, parseFloat((100 - top9Sum).toFixed(2)))

  const pieChartData = top9.map((sh, idx) => ({
    name: sh.name,
    value: sh.rate,
    color: SLICE_COLORS[idx % SLICE_COLORS.length],
  }))

  if (otherRate > 0) {
    pieChartData.push({
      name: 'Cổ đông khác',
      value: otherRate,
      color: '#64748b',
    })
  }

  return pieChartData
}

function sanitizeCompanyProfile(profile: CompanyFullProfileData): CompanyFullProfileData {
  const rawOwnership = profile.ownership || {
    foreign: 0,
    state: 0,
    other: 100,
    shareholders: [],
    pieChartData: [],
  }

  const shareholders: ShareholderItem[] = (rawOwnership.shareholders || [])
    .map((sh) => {
      const rateNum = Number(sh?.rate)
      return {
        name: sh?.name || '—',
        shares: sh?.shares || '—',
        rate: Number.isFinite(rateNum) && rateNum >= 0 && rateNum <= 100 ? Number(rateNum.toFixed(2)) : 0,
        updated: sh?.updated || '—',
      }
    })
    .sort((a, b) => b.rate - a.rate)

  const foreign = sanitizePct(rawOwnership.foreign)
  let state = sanitizePct(rawOwnership.state)

  // Suy luận tỷ lệ Nhà nước khi nguồn CafeF ghi nhận 0% nhưng danh sách cổ đông có cổ đông Nhà nước (VD: VCB, VGI)
  if (state === 0 && shareholders.length > 0) {
    const inferredState = shareholders
      .filter((sh) => sh.rate > 0 && STATE_SHAREHOLDER_RE.test(sh.name))
      .reduce((acc, sh) => acc + sh.rate, 0)
    if (inferredState > 0) {
      state = Math.min(Number(inferredState.toFixed(2)), Math.max(0, Number((100 - foreign).toFixed(2))))
    }
  }

  const rawOther = Number(rawOwnership.other)
  const rawOtherValid =
    Number.isFinite(rawOther) &&
    rawOther >= 0 &&
    rawOther <= 100 &&
    Math.abs(foreign + state + rawOther - 100) <= 1.5
  const other = rawOtherValid
    ? Number(rawOther.toFixed(2))
    : Math.max(0, Number((100 - foreign - state).toFixed(2)))

  const subsidiaries: SubsidiaryItem[] = (profile.subsidiaries || []).map((sub) => {
    const rawRate = Number(sub?.ownershipRate)
    const ownershipRate =
      Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 100 ? Number(rawRate.toFixed(2)) : 0
    const charterCapital = Number(sub?.charterCapital)
    const contributedCapital = Number(sub?.contributedCapital)
    return {
      ...sub,
      name: sub?.name || '—',
      charterCapital: Number.isFinite(charterCapital) && charterCapital >= 0 ? charterCapital : 0,
      contributedCapital:
        Number.isFinite(contributedCapital) && contributedCapital >= 0 ? contributedCapital : 0,
      ownershipRate,
      note: sub?.note || '',
    }
  })

  const ENGLISH_POS_RE = /\b(chairman|director|board|member|chief|accountant|spokesman|secretary|supervisory|related|shareholder|ceo|cfo)\b/i

  const dedupMap = new Map<string, InsiderTradeItem>()
  for (const raw of profile.insiderTrades || []) {
    const volTraded = Number.isFinite(Number(raw?.volumeTraded)) ? Math.max(0, Number(raw.volumeTraded)) : 0
    const volReg = Number.isFinite(Number(raw?.volumeRegistered)) ? Math.max(0, Number(raw.volumeRegistered)) : 0
    // Loại bỏ các dòng rác không có khối lượng thực hiện lẫn khối lượng đăng ký
    if (volTraded === 0 && volReg === 0) continue

    const volAfter = Number.isFinite(Number(raw?.volumeAfter)) ? Math.max(0, Number(raw.volumeAfter)) : 0
    const rawRate = raw?.ownershipRate
    const rateNum = rawRate != null && rawRate !== ('' as any) ? Number(rawRate) : NaN
    // Chặn ownershipRate lỗi nguồn (< 0 hoặc > 100%, VD F88 335% / DGW -4.5e-7)
    const ownershipRate = Number.isFinite(rateNum) && rateNum >= 0 && rateNum <= 100 ? rateNum : undefined

    const rawPos = (raw?.traderPosition || '').trim()
    const traderPosition = rawPos && ENGLISH_POS_RE.test(rawPos) ? translatePosition(rawPos) : rawPos
    const tradeDate = parseAnyDateToVn(raw?.tradeDate || '')
    const traderName = (raw?.traderName || '—').replace(/<[^>]+>/g, '').trim()

    const cleaned: InsiderTradeItem = {
      ...raw,
      traderName,
      traderPosition,
      tradeDate,
      volumeTraded: volTraded,
      volumeRegistered: volReg,
      volumeAfter: volAfter,
      ownershipRate,
    }

    const dedupKey = `${cleanTraderName(traderName)}|${tradeDate}|${cleaned.action}|${volTraded}|${volReg}`
    const prev = dedupMap.get(dedupKey)
    if (!prev) {
      dedupMap.set(dedupKey, cleaned)
    } else {
      // Giữ bản ghi giàu thông tin hơn (có chức vụ, tỷ lệ sở hữu, số CP sau GD)
      const prevScore =
        (prev.traderPosition ? 2 : 0) + (prev.ownershipRate != null ? 2 : 0) + (prev.volumeAfter > 0 ? 1 : 0)
      const curScore =
        (cleaned.traderPosition ? 2 : 0) + (cleaned.ownershipRate != null ? 2 : 0) + (cleaned.volumeAfter > 0 ? 1 : 0)
      if (curScore > prevScore) {
        dedupMap.set(dedupKey, cleaned)
      }
    }
  }

  const insiderTrades = Array.from(dedupMap.values()).sort(
    (a, b) => getTradeTimestamp(b.tradeDate) - getTradeTimestamp(a.tradeDate)
  )

  return {
    ...profile,
    ownership: {
      foreign,
      state,
      other,
      shareholders,
      pieChartData: buildPieChartData(shareholders),
    },
    subsidiaries,
    insiderTrades,
  }
}

export function parseShareholderPayload(sym: string, d: any): CompanyFullProfileData {
  // 1. Phân tích cơ cấu cổ đông
  const rawList: any[] = d.co_cau_so_huu?.CoDongSoHuu || []
  const shareholders: ShareholderItem[] = rawList
    .map((item) => {
      const rateStr = String(item.AssetRate || '0').replace(',', '.')
      const parsedRate = parseFloat(rateStr)
      return {
        name: item.Name || '—',
        shares: item.AssetVolume || '—',
        rate: Number.isFinite(parsedRate) && parsedRate >= 0 && parsedRate <= 100 ? parsedRate : 0,
        updated: item.UpdatedDate || '—',
      }
    })
    .sort((a, b) => b.rate - a.rate)

  const pieChartData = buildPieChartData(shareholders)

  const foreign = sanitizePct(d.co_cau_so_huu?.NuocNgoai)
  const state = sanitizePct(d.co_cau_so_huu?.NhaNuoc)
  const rawOther = Number(d.co_cau_so_huu?.Khac)
  const other =
    Number.isFinite(rawOther) && rawOther >= 0 && rawOther <= 100 && Math.abs(foreign + state + rawOther - 100) <= 1.5
      ? Number(rawOther.toFixed(2))
      : Math.max(0, Number((100 - foreign - state).toFixed(2)))

  const ownership: OwnershipStructure = {
    foreign,
    state,
    other,
    shareholders,
    pieChartData,
  }

  // 2. Công ty con & công ty liên kết
  const subsidiaries: SubsidiaryItem[] = []

  const conList: any[] = d.cong_ty_con || d.Subsidiaries || []
  for (const c of conList) {
    const rate = Number(c.OwnershipRate)
    subsidiaries.push({
      name: c.Name || '—',
      charterCapital: Number(c.TotalCapital) || 0,
      contributedCapital: Number(c.SharedCapital) || 0,
      ownershipRate: Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 0,
      type: 'subsidiary',
      note: c.Note || c.TradeCenter || '',
    })
  }

  const lkList: any[] = d.cong_ty_lien_ket || d.AssociatedCompanies || d.Affiliates || []
  for (const c of lkList) {
    const rate = Number(c.OwnershipRate)
    subsidiaries.push({
      name: c.Name || '—',
      charterCapital: Number(c.TotalCapital) || 0,
      contributedCapital: Number(c.SharedCapital) || 0,
      ownershipRate: Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 0,
      type: 'associate',
      note: c.Note || c.TradeCenter || '',
    })
  }

  const otherList: any[] = d.OtherCompanies || []
  for (const o of otherList) {
    const rate = Number(o.OwnershipRate)
    subsidiaries.push({
      name: o.Name || '—',
      charterCapital: Number(o.TotalCapital) || 0,
      contributedCapital: Number(o.SharedCapital) || 0,
      ownershipRate: Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 0,
      type: 'associate',
      note: o.Note || o.TradeCenter || '',
    })
  }

  // 3. Lịch sử giao dịch nội bộ
  const rawTrades: any[] = d.giao_dich_noi_bo || d.co_cau_so_huu?.giao_dich_noi_bo || d.insiderTrades || []
  const dedupedRawTrades: any[] = []
  const handledKeys = new Set<string>()

  for (const t of rawTrades) {
    const name = (t.transaction_name || t.TransactionMan || t.traderName || '').trim()
    const planBuy = Number(t.plan_buy ?? t.PlanBuyVolume ?? (t.action === 'BUY' ? t.volumeRegistered : 0)) || 0
    const planSell = Number(t.plan_sell ?? t.PlanSellVolume ?? (t.action === 'SELL' ? t.volumeRegistered : 0)) || 0
    const planBegin = t.plan_begin_date || t.PlanBeginDate || t.planBeginDate || ''
    const planEnd = t.plan_end_date || t.PlanEndDate || t.planEndDate || ''

    const hasPlan = (planBuy > 0 || planSell > 0) && Boolean(planBegin || planEnd)

    if (hasPlan) {
      const roundKey = `${name}_${planBuy}_${planSell}_${planBegin}_${planEnd}`
      if (handledKeys.has(roundKey)) continue
      const matches = rawTrades.filter((m) => {
        const mName = (m.transaction_name || m.TransactionMan || m.traderName || '').trim()
        const mPlanBuy = Number(m.plan_buy ?? m.PlanBuyVolume ?? (m.action === 'BUY' ? m.volumeRegistered : 0)) || 0
        const mPlanSell = Number(m.plan_sell ?? m.PlanSellVolume ?? (m.action === 'SELL' ? m.volumeRegistered : 0)) || 0
        const mPlanBegin = m.plan_begin_date || m.PlanBeginDate || m.planBeginDate || ''
        const mPlanEnd = m.plan_end_date || m.PlanEndDate || m.planEndDate || ''
        return `${mName}_${mPlanBuy}_${mPlanSell}_${mPlanBegin}_${mPlanEnd}` === roundKey
      })
      let best = matches[0]
      for (const m of matches) {
        const mRealBuy = Number(m.real_buy ?? m.RealBuyVolume ?? (m.action === 'BUY' ? m.volumeTraded : 0)) || 0
        const mRealSell = Number(m.real_sell ?? m.RealSellVolume ?? (m.action === 'SELL' ? m.volumeTraded : 0)) || 0
        const mRealEnd = m.real_end_date || m.RealEndDate || m.realEndDate
        if (mRealBuy > 0 || mRealSell > 0 || mRealEnd) {
          best = m
          break
        }
      }
      handledKeys.add(roundKey)
      dedupedRawTrades.push(best)
    } else {
      // Giao dịch trực tiếp không qua đăng ký trước
      const realBuy = Number(t.real_buy ?? t.RealBuyVolume ?? (t.action === 'BUY' ? t.volumeTraded : 0)) || 0
      const realSell = Number(t.real_sell ?? t.RealSellVolume ?? (t.action === 'SELL' ? t.volumeTraded : 0)) || 0
      const realEnd = t.real_end_date || t.RealEndDate || t.realEndDate || t.tradeDate || ''
      const pubDate = t.published_date || t.PublishedDate || t.publishedDate || ''
      const volAfter = t.volume_after ?? t.VolumeAfterTransaction ?? t.volumeAfter ?? ''
      const exactKey = `${name}_${realBuy}_${realSell}_${realEnd}_${pubDate}_${volAfter}`
      if (handledKeys.has(exactKey)) continue
      handledKeys.add(exactKey)
      dedupedRawTrades.push(t)
    }
  }

  const insiderTrades: InsiderTradeItem[] = []
  for (const t of dedupedRawTrades) {
    if (t.action && (t.volumeTraded != null || t.volumeRegistered != null) && t.tradeDate && !t.real_buy && !t.RealBuyVolume && !t.real_sell && !t.RealSellVolume) {
      insiderTrades.push(t)
      continue
    }

    const realBuy = Number(t.real_buy ?? t.RealBuyVolume ?? (t.action === 'BUY' ? t.volumeTraded : 0)) || 0
    const realSell = Number(t.real_sell ?? t.RealSellVolume ?? (t.action === 'SELL' ? t.volumeTraded : 0)) || 0
    const planBuy = Number(t.plan_buy ?? t.PlanBuyVolume ?? (t.action === 'BUY' ? t.volumeRegistered : 0)) || 0
    const planSell = Number(t.plan_sell ?? t.PlanSellVolume ?? (t.action === 'SELL' ? t.volumeRegistered : 0)) || 0

    const rawDate = t.real_end_date || t.RealEndDate || t.realEndDate || t.plan_end_date || t.PlanEndDate || t.planEndDate || t.plan_begin_date || t.PlanBeginDate || t.published_date || t.PublishedDate || t.tradeDate || ''
    const tradeDate = parseAnyDateToVn(rawDate)

    const volBeforeRaw = t.volume_before ?? t.VolumeBeforeTransaction ?? t.volumeBefore
    const volumeBefore = (volBeforeRaw != null && volBeforeRaw !== '') ? Number(volBeforeRaw) : undefined
    const volumeAfter = Number(t.volume_after ?? t.VolumeAfterTransaction ?? t.volumeAfter) || 0
    const rawRate = t.ownership_rate ?? t.ty_le_so_huu ?? t.TyLeSoHuu ?? t.ownershipRate
    const ownershipRate = rawRate != null && rawRate !== '' && !isNaN(Number(rawRate)) ? Number(rawRate) : undefined

    const base = {
      traderName: (t.transaction_name || t.TransactionMan || t.traderName || '—').replace(/<[^>]+>/g, '').trim(),
      traderPosition: (t.transaction_position || t.TransactionManPosition || t.traderPosition || '').trim(),
      leaderName: (t.leader_name || t.RelatedMan || t.leaderName || '').replace(/<[^>]+>/g, '').trim(),
      leaderPosition: (t.leader_position || t.RelatedManPosition || t.leaderPosition || '').trim(),
      tradeDate,
      volumeBefore,
      volumeAfter,
      ownershipRate,
      planBeginDate: parseAnyDateToVn(t.plan_begin_date || t.PlanBeginDate || t.planBeginDate),
      planEndDate: parseAnyDateToVn(t.plan_end_date || t.PlanEndDate || t.planEndDate),
      realEndDate: parseAnyDateToVn(t.real_end_date || t.RealEndDate || t.realEndDate),
      publishedDate: parseAnyDateToVn(t.published_date || t.PublishedDate || t.publishedDate),
    }

    if (realSell > 0 || planSell > 0) {
      insiderTrades.push({
        ...base,
        action: 'SELL',
        volumeTraded: realSell,
        volumeRegistered: planSell,
      })
    }
    if (realBuy > 0 || planBuy > 0) {
      insiderTrades.push({
        ...base,
        action: 'BUY',
        volumeTraded: realBuy,
        volumeRegistered: planBuy,
      })
    }
    if (realSell === 0 && planSell === 0 && realBuy === 0 && planBuy === 0) {
      insiderTrades.push({
        ...base,
        action: t.action || 'NONE',
        volumeTraded: 0,
        volumeRegistered: 0,
      })
    }
  }

  // Sắp xếp ngày mới nhất lên đầu
  insiderTrades.sort((a, b) => getTradeTimestamp(b.tradeDate) - getTradeTimestamp(a.tradeDate))

  return {
    symbol: sym,
    ownership,
    subsidiaries,
    insiderTrades,
  }
}

function cleanTraderName(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function pairStockbizTrades(sbTrades: InsiderActionRecord[]): InsiderTradeItem[] {
  const paired: InsiderTradeItem[] = []
  const usedRegIndices = new Set<number>()
  const sorted = [...sbTrades].sort((a, b) => getTradeTimestamp(b.date) - getTradeTimestamp(a.date))

  for (let i = 0; i < sorted.length; i++) {
    const it = sorted[i]
    if (it.isRegistration) continue

    let matchedReg: InsiderActionRecord | null = null
    const itTs = getTradeTimestamp(it.date)

    for (let j = 0; j < sorted.length; j++) {
      if (i === j || !sorted[j].isRegistration || usedRegIndices.has(j)) continue
      const reg = sorted[j]
      const regTs = getTradeTimestamp(reg.date)
      if (
        cleanTraderName(reg.name) === cleanTraderName(it.name) &&
        reg.actionType === it.actionType &&
        reg.shares === it.shares &&
        regTs <= itTs &&
        itTs - regTs <= 60 * 86400 * 1000
      ) {
        matchedReg = reg
        usedRegIndices.add(j)
        break
      }
    }

    paired.push({
      traderName: it.name,
      traderPosition: it.position,
      tradeDate: it.date,
      action: it.actionType === 'SELL' ? 'SELL' : it.actionType === 'BUY' ? 'BUY' : 'NONE',
      volumeTraded: it.shares,
      volumeRegistered: matchedReg ? matchedReg.shares : 0,
      planBeginDate: matchedReg ? matchedReg.date : undefined,
      volumeAfter: 0,
    })
  }

  for (let j = 0; j < sorted.length; j++) {
    if (sorted[j].isRegistration && !usedRegIndices.has(j)) {
      const reg = sorted[j]
      paired.push({
        traderName: reg.name,
        traderPosition: reg.position,
        tradeDate: reg.date,
        action: reg.actionType === 'SELL' ? 'SELL' : reg.actionType === 'BUY' ? 'BUY' : 'NONE',
        volumeTraded: 0,
        volumeRegistered: reg.shares,
        volumeAfter: 0,
      })
    }
  }

  return paired
}

function mergeStockbizWithExisting(
  existing: InsiderTradeItem[],
  sbPaired: InsiderTradeItem[]
): { merged: InsiderTradeItem[]; hasNew: boolean } {
  const result = [...existing]
  let hasNew = false

  for (const sb of sbPaired) {
    const sbTs = getTradeTimestamp(sb.tradeDate)
    const sbName = cleanTraderName(sb.traderName)

    let found = false
    for (let i = 0; i < result.length; i++) {
      const ex = result[i]
      const exTs = getTradeTimestamp(ex.tradeDate)
      const exName = cleanTraderName(ex.traderName)

      if (
        exName === sbName &&
        ex.action === sb.action &&
        (
          (sb.volumeTraded > 0 && ex.volumeTraded === sb.volumeTraded) ||
          (sb.volumeRegistered > 0 && ex.volumeRegistered === sb.volumeRegistered) ||
          (sb.volumeRegistered > 0 && ex.volumeTraded === sb.volumeRegistered)
        ) &&
        Math.abs(exTs - sbTs) <= 45 * 86400 * 1000
      ) {
        if (!ex.traderPosition && sb.traderPosition) ex.traderPosition = sb.traderPosition
        if (!ex.volumeRegistered && sb.volumeRegistered) ex.volumeRegistered = sb.volumeRegistered
        if (!ex.planBeginDate && sb.planBeginDate) ex.planBeginDate = sb.planBeginDate
        found = true
        break
      }
    }

    if (!found) {
      result.push(sb)
      hasNew = true
    }
  }

  return {
    merged: result.sort((a, b) => getTradeTimestamp(b.tradeDate) - getTradeTimestamp(a.tradeDate)),
    hasNew,
  }
}

async function enrichTradesWithLiveFeed(
  sym: string,
  profile: CompanyFullProfileData
): Promise<CompanyFullProfileData> {
  try {
    // Dự phòng nạp thêm nếu danh sách hiện tại hoàn toàn rỗng
    if (!profile.insiderTrades || profile.insiderTrades.length === 0) {
      try {
        const direct = await fetchDirectCompanyProfile(sym)
        if (direct?.insiderTrades && direct.insiderTrades.length > 0) {
          profile.insiderTrades = direct.insiderTrades
        }
      } catch {}
    }

    // Ghép thời gian thực từ Stockbiz / Sở GDCK (nguồn cập nhật mới nhất thị trường 2026)
    const stockbizList = await getInsiderActions({ symbol: sym })
    if (Array.isArray(stockbizList) && stockbizList.length > 0) {
      const paired = pairStockbizTrades(stockbizList)
      const { merged, hasNew } = mergeStockbizWithExisting(profile.insiderTrades, paired)
      profile.insiderTrades = merged

      // Tự động lưu ngầm vào local cache và SQLite nếu có giao dịch mới để các lần sau tải tức thì
      // Bỏ qua ghi nền trong pha build production để không gây lock SQLite hoặc làm bẩn file data trên git
      if (hasNew && process.env.NEXT_PHASE !== 'phase-production-build') {
        void (async () => {
          try {
            const cacheFile = path.join(CACHE_DIR, `${sym}.json`)
            if (fs.existsSync(cacheFile)) {
              try {
                const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf-8'))
                cached.insiderTrades = profile.insiderTrades
                fs.writeFileSync(cacheFile, JSON.stringify(cached, null, 2), 'utf-8')
              } catch {}
            }

            if (fs.existsSync(DB_PROFILE_PATH)) {
              try {
                const db = new DatabaseSync(DB_PROFILE_PATH)
                try {
                  db.exec('PRAGMA busy_timeout = 5000;')
                  db.prepare(`
                    INSERT INTO company_profiles (symbol, foreign_rate, state_rate, other_rate, raw_json, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(symbol) DO UPDATE SET
                      raw_json=excluded.raw_json,
                      updated_at=excluded.updated_at
                  `).run(
                    sym,
                    profile.ownership.foreign,
                    profile.ownership.state,
                    profile.ownership.other,
                    JSON.stringify(profile),
                    new Date().toISOString()
                  )
                } finally {
                  db.close()
                }
              } catch {}
            }
          } catch {}
        })()
      }
    }
  } catch (err) {
    console.warn(`[ProfileService] Live insider enrich failed for ${sym}:`, err)
  }

  return profile
}

const DB_PROFILE_PATH = path.resolve(process.cwd(), 'data', 'company_profiles.db')

let BOARD_AND_LEADERS_CACHE: Record<string, any[]> | null = null
let BOARD_AND_LEADERS_LOADED = false

function loadBoardAndLeadersMap(): Record<string, any[]> | null {
  if (BOARD_AND_LEADERS_LOADED) return BOARD_AND_LEADERS_CACHE
  BOARD_AND_LEADERS_LOADED = true
  try {
    const p = path.join(process.cwd(), 'data', 'widata_archive', 'company', 'board_and_leaders.json')
    if (fs.existsSync(p)) {
      BOARD_AND_LEADERS_CACHE = JSON.parse(fs.readFileSync(p, 'utf-8'))
    }
  } catch {
    BOARD_AND_LEADERS_CACHE = null
  }
  return BOARD_AND_LEADERS_CACHE
}

function enrichShareholdersFromLeaders(sym: string): ShareholderItem[] {
  try {
    const data = loadBoardAndLeadersMap()
    if (data) {
      const list = data[sym.toUpperCase()] || []
      return list
        .filter((l: any) => l.share != null && l.share > 0)
        .map((l: any) => ({
          name: l.name,
          shares: Number(l.share).toLocaleString('vi-VN'),
          rate: parseFloat(l.ratio) || 0,
          updated: l.last_update ? parseAnyDateToVn(l.last_update) : '—',
        }))
        .sort((a: any, b: any) => b.rate - a.rate)
    }
  } catch {}
  return []
}

async function finalizeCompanyProfile(
  sym: string,
  profile: CompanyFullProfileData
): Promise<CompanyFullProfileData> {
  let finalData = { ...profile }
  if (
    finalData.ownership &&
    (!finalData.ownership.shareholders || finalData.ownership.shareholders.length === 0)
  ) {
    finalData = {
      ...finalData,
      ownership: {
        ...finalData.ownership,
        shareholders: enrichShareholdersFromLeaders(sym),
      },
    }
  }
  finalData = sanitizeCompanyProfile(finalData)
  finalData = await enrichTradesWithLiveFeed(sym, finalData)
  return finalData
}

export async function getCompanyFullProfile(symbol: string): Promise<CompanyFullProfileData | null> {
  const sym = symbol.toUpperCase().trim()
  if (!sym) return null

  const cachedProfile = PROFILE_LRU.get(sym)
  if (cachedProfile) {
    return cachedProfile
  }
  if (PROFILE_NEGATIVE_LRU.get(sym)) {
    return null
  }

  // 1. Đọc trực tiếp từ SQLite company_profiles.db dùng chung connection (< 0.05ms)
  try {
    const db = getReadOnlyDb(DB_PROFILE_PATH)
    if (db) {
      const row = db.prepare('SELECT raw_json FROM company_profiles WHERE symbol = ?').get(sym) as any
      if (row?.raw_json) {
        const parsed = JSON.parse(row.raw_json)
        let finalData: CompanyFullProfileData | null = null
        if (parsed?.ownership) {
          finalData = parsed
        } else if (parsed?.co_cau_so_huu) {
          finalData = parseShareholderPayload(sym, parsed)
        }

        if (finalData) {
          finalData = await finalizeCompanyProfile(sym, finalData)
          PROFILE_LRU.set(sym, finalData)
          return finalData
        }
      }
    }
  } catch {}

  // 2. Dự phòng đọc từ local cache disk nếu có (data/shareholder_cache/{sym}.json)
  const cacheFile = path.join(CACHE_DIR, `${sym}.json`)
  if (fs.existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf-8'))
      let finalData: CompanyFullProfileData | null = null
      if (cached?.ownership) {
        finalData = cached
      } else if (cached?.co_cau_so_huu) {
        finalData = parseShareholderPayload(sym, cached)
      }
      if (finalData) {
        finalData = await finalizeCompanyProfile(sym, finalData)
        PROFILE_LRU.set(sym, finalData)
        return finalData
      }
    } catch {}
  }

  // 3. Đọc từ Supabase Cloud Database (<25ms, Vercel 24/7 khi tắt máy)
  try {
    const supabase = getSupabase()
    if (supabase) {
      const { data, error } = await supabase
        .from('company_profiles')
        .select('raw_json')
        .eq('symbol', sym)
        .maybeSingle()
      if (!error && data?.raw_json) {
        const parsed = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json
        let finalData: CompanyFullProfileData | null = null
        if (parsed?.ownership) {
          finalData = parsed
        } else if (parsed?.co_cau_so_huu) {
          finalData = parseShareholderPayload(sym, parsed)
        }
        if (finalData) {
          finalData = await finalizeCompanyProfile(sym, finalData)
          PROFILE_LRU.set(sym, finalData)
          return finalData
        }
      }
    }
  } catch {}

  // 4. Nếu chưa có trên cơ sở dữ liệu, tự động fetch trực tiếp từ CafeF
  try {
    const directProfile = await fetchDirectCompanyProfile(sym)
    if (directProfile) {
      const enriched = await finalizeCompanyProfile(sym, directProfile)
      PROFILE_LRU.set(sym, enriched)
      return enriched
    }
  } catch {}

  PROFILE_NEGATIVE_LRU.set(sym, true)
  return null
}
