'use server'

import { revalidatePath } from 'next/cache'
import { getRequestSupabaseUser } from '@/lib/supabase/server'

export type WatchlistGroup = {
  id: string
  name: string
  created_at: string
}

export type WatchlistItem = {
  id: string
  watchlist_id: string
  ticker: string
  note: string | null
  target_price: number | null
  created_at: string
}

const TICKER_REGEX = /^[A-Z0-9]{2,6}$/
const MAX_GROUPS_PER_USER = 10

/**
 * Lấy hoặc tự động tạo watchlist mặc định cho user.
 */
async function getOrCreateDefaultWatchlist(supabase: any, userId: string): Promise<string | null> {
  const { data: existing, error: selectErr } = await supabase
    .from('watchlists')
    .select('id')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (selectErr) {
    console.error('[Watchlist] Lỗi tìm watchlist:', selectErr)
    return null
  }

  if (existing?.id) {
    return existing.id
  }

  const { data: created, error: insertErr } = await supabase
    .from('watchlists')
    .insert({ user_id: userId, name: 'Mặc định' })
    .select('id')
    .single()

  if (insertErr) {
    console.error('[Watchlist] Lỗi tạo watchlist mặc định:', insertErr)
    return null
  }

  return created.id
}

async function resolveTargetWatchlistId(
  supabase: any,
  userId: string,
  requestedWatchlistId?: string | null
): Promise<string | null> {
  if (requestedWatchlistId) {
    const { data } = await supabase
      .from('watchlists')
      .select('id')
      .eq('id', requestedWatchlistId)
      .eq('user_id', userId)
      .maybeSingle()
    if (data?.id) return data.id
  }
  return getOrCreateDefaultWatchlist(supabase, userId)
}

/**
 * Lấy danh sách các nhóm danh mục + cổ phiếu trong Watchlist của người dùng hiện tại (Server).
 */
export async function getUserWatchlist(): Promise<{
  isAuthenticated: boolean
  userEmail?: string
  userId?: string
  watchlists: WatchlistGroup[]
  items: WatchlistItem[]
}> {
  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase || !user) {
    return { isAuthenticated: false, watchlists: [], items: [] }
  }

  const [groupsRes, itemsRes] = await Promise.all([
    supabase
      .from('watchlists')
      .select('id, name, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('watchlist_items')
      .select('id, watchlist_id, ticker, note, target_price, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
  ])

  if (groupsRes.error) {
    console.error('[Watchlist] Lỗi lấy danh sách nhóm watchlist:', groupsRes.error)
  }
  if (itemsRes.error) {
    console.error('[Watchlist] Lỗi lấy danh sách watchlist:', itemsRes.error)
    return {
      isAuthenticated: true,
      userEmail: user.email,
      userId: user.id,
      watchlists: (groupsRes.data || []) as WatchlistGroup[],
      items: [],
    }
  }

  return {
    isAuthenticated: true,
    userEmail: user.email,
    userId: user.id,
    watchlists: (groupsRes.data || []) as WatchlistGroup[],
    items: (itemsRes.data || []).map((it: any) => ({
      ...it,
      ticker: String(it.ticker || '').toUpperCase().trim(),
      note: typeof it.note === 'string' && it.note.trim() ? it.note : null,
      target_price:
        it.target_price != null && Number.isFinite(Number(it.target_price)) && Number(it.target_price) > 0
          ? Number(it.target_price)
          : null,
    })),
  }
}

/**
 * Tạo nhóm danh mục mới (VD: "Đang nắm giữ", "Chờ mua", "Cổ tức cao").
 */
export async function createWatchlistGroup(
  name: string
): Promise<{ success: boolean; group?: WatchlistGroup; error?: string }> {
  const cleanName = name.trim().replace(/\s+/g, ' ').slice(0, 40)
  if (!cleanName) {
    return { success: false, error: 'Tên danh mục không được để trống.' }
  }

  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase) return { success: false, error: 'Chưa kết nối Supabase.' }
  if (!user) return { success: false, error: 'UNAUTHENTICATED' }

  const { data: existingGroups } = await supabase
    .from('watchlists')
    .select('id, name')
    .eq('user_id', user.id)

  if ((existingGroups || []).length >= MAX_GROUPS_PER_USER) {
    return { success: false, error: `Bạn chỉ có thể tạo tối đa ${MAX_GROUPS_PER_USER} danh mục.` }
  }

  const duplicate = (existingGroups || []).some(
    (g: any) => String(g.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (duplicate) {
    return { success: false, error: 'Tên danh mục này đã tồn tại.' }
  }

  const { data: created, error } = await supabase
    .from('watchlists')
    .insert({ user_id: user.id, name: cleanName })
    .select('id, name, created_at')
    .single()

  if (error || !created) {
    console.error('[Watchlist] Lỗi tạo nhóm danh mục:', error)
    return { success: false, error: error?.message || 'Không thể tạo danh mục mới.' }
  }

  revalidatePath('/danh-muc')
  return { success: true, group: created as WatchlistGroup }
}

/**
 * Đổi tên một nhóm danh mục của người dùng.
 */
export async function renameWatchlistGroup(
  watchlistId: string,
  name: string
): Promise<{ success: boolean; error?: string }> {
  const cleanName = name.trim().replace(/\s+/g, ' ').slice(0, 40)
  if (!watchlistId || !cleanName) {
    return { success: false, error: 'Tên danh mục không hợp lệ.' }
  }

  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase) return { success: false, error: 'Chưa kết nối Supabase.' }
  if (!user) return { success: false, error: 'UNAUTHENTICATED' }

  const { error } = await supabase
    .from('watchlists')
    .update({ name: cleanName })
    .eq('id', watchlistId)
    .eq('user_id', user.id)

  if (error) {
    console.error('[Watchlist] Lỗi đổi tên danh mục:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/danh-muc')
  return { success: true }
}

/**
 * Xóa một nhóm danh mục (không cho xóa nhóm cuối cùng).
 */
export async function deleteWatchlistGroup(
  watchlistId: string
): Promise<{ success: boolean; error?: string }> {
  if (!watchlistId) return { success: false, error: 'Thiếu mã danh mục.' }

  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase) return { success: false, error: 'Chưa kết nối Supabase.' }
  if (!user) return { success: false, error: 'UNAUTHENTICATED' }

  const { data: allGroups } = await supabase
    .from('watchlists')
    .select('id')
    .eq('user_id', user.id)

  if ((allGroups || []).length <= 1) {
    return { success: false, error: 'Không thể xóa danh mục cuối cùng.' }
  }

  const { error: itemsErr } = await supabase
    .from('watchlist_items')
    .delete()
    .eq('watchlist_id', watchlistId)
    .eq('user_id', user.id)

  if (itemsErr) {
    console.error('[Watchlist] Lỗi xóa cổ phiếu trong danh mục:', itemsErr)
    return { success: false, error: itemsErr.message }
  }

  const { error: groupErr } = await supabase
    .from('watchlists')
    .delete()
    .eq('id', watchlistId)
    .eq('user_id', user.id)

  if (groupErr) {
    console.error('[Watchlist] Lỗi xóa danh mục:', groupErr)
    return { success: false, error: groupErr.message }
  }

  revalidatePath('/danh-muc')
  return { success: true }
}

/**
 * Cập nhật ghi chú cá nhân & giá mục tiêu (vùng mua) cho một cổ phiếu trong Watchlist.
 */
export async function updateWatchlistItemMeta(
  ticker: string,
  note: string | null,
  targetPrice: number | null,
  watchlistId?: string | null
): Promise<{ success: boolean; error?: string }> {
  const cleanTicker = ticker.trim().toUpperCase()
  if (!TICKER_REGEX.test(cleanTicker)) {
    return { success: false, error: 'Mã cổ phiếu không hợp lệ.' }
  }

  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase) return { success: false, error: 'Chưa kết nối Supabase.' }
  if (!user) return { success: false, error: 'UNAUTHENTICATED' }

  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null
  const cleanTarget =
    targetPrice != null && Number.isFinite(targetPrice) && targetPrice > 0 && targetPrice <= 10_000_000
      ? Math.round(targetPrice)
      : null

  let query = supabase
    .from('watchlist_items')
    .update({ note: cleanNote, target_price: cleanTarget })
    .eq('user_id', user.id)
    .eq('ticker', cleanTicker)

  if (watchlistId) {
    query = query.eq('watchlist_id', watchlistId)
  }

  const { error } = await query

  if (error) {
    console.error('[Watchlist] Lỗi cập nhật ghi chú / giá mục tiêu:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/danh-muc')
  return { success: true }
}

/**
 * Thêm một mã cổ phiếu vào Watchlist của người dùng.
 */
export async function addTickerToWatchlist(
  ticker: string,
  note?: string,
  targetPrice?: number,
  watchlistId?: string | null
): Promise<{ success: boolean; watchlistId?: string; message?: string; error?: string }> {
  const cleanTicker = ticker.trim().toUpperCase()
  if (!cleanTicker || !TICKER_REGEX.test(cleanTicker)) {
    return { success: false, error: 'Mã cổ phiếu không hợp lệ.' }
  }

  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase) {
    return { success: false, error: 'Chưa cấu hình cơ sở dữ liệu Supabase.' }
  }
  if (!user) {
    return { success: false, error: 'UNAUTHENTICATED' }
  }

  const targetWlId = await resolveTargetWatchlistId(supabase, user.id, watchlistId)
  if (!targetWlId) {
    return { success: false, error: 'Không thể khởi tạo danh mục.' }
  }

  const { error } = await supabase
    .from('watchlist_items')
    .upsert(
      {
        watchlist_id: targetWlId,
        user_id: user.id,
        ticker: cleanTicker,
        note: note ? note.trim().slice(0, 500) : null,
        target_price: targetPrice && targetPrice > 0 ? Math.round(targetPrice) : null,
      },
      { onConflict: 'watchlist_id, ticker' }
    )

  if (error) {
    console.error('[Watchlist] Lỗi thêm cổ phiếu:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/danh-muc')
  return {
    success: true,
    watchlistId: targetWlId,
    message: `Đã thêm ${cleanTicker} vào danh mục theo dõi.`,
  }
}

/**
 * Xóa một mã cổ phiếu khỏi Watchlist (nếu truyền watchlistId thì chỉ xóa ở nhóm đó).
 */
export async function removeTickerFromWatchlist(
  ticker: string,
  watchlistId?: string | null
): Promise<{ success: boolean; error?: string }> {
  const cleanTicker = ticker.trim().toUpperCase()
  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase) return { success: false, error: 'Chưa kết nối Supabase' }
  if (!user) return { success: false, error: 'UNAUTHENTICATED' }

  let query = supabase
    .from('watchlist_items')
    .delete()
    .eq('user_id', user.id)
    .eq('ticker', cleanTicker)

  if (watchlistId) {
    query = query.eq('watchlist_id', watchlistId)
  }

  const { error } = await query

  if (error) {
    console.error('[Watchlist] Lỗi xóa cổ phiếu:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/danh-muc')
  return { success: true }
}

/**
 * Đồng bộ danh sách cổ phiếu từ localStorage của khách vãng lai lên Database sau khi đăng nhập.
 */
export async function syncGuestWatchlist(
  tickers: string[]
): Promise<{ success: boolean; count: number }> {
  if (!tickers || tickers.length === 0) return { success: true, count: 0 }

  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase || !user) return { success: false, count: 0 }

  const watchlistId = await getOrCreateDefaultWatchlist(supabase, user.id)
  if (!watchlistId) return { success: false, count: 0 }

  const cleanTickers = Array.from(new Set(tickers.map((t) => t.trim().toUpperCase()))).filter((t) =>
    TICKER_REGEX.test(t)
  )
  if (cleanTickers.length === 0) return { success: true, count: 0 }

  const rows = cleanTickers.map((t) => ({
    watchlist_id: watchlistId,
    user_id: user.id,
    ticker: t,
  }))

  const { error } = await supabase
    .from('watchlist_items')
    .upsert(rows, { onConflict: 'watchlist_id, ticker', ignoreDuplicates: true })

  if (error) {
    console.error('[Watchlist] Lỗi đồng bộ guest tickers:', error)
    return { success: false, count: 0 }
  }

  revalidatePath('/danh-muc')
  return { success: true, count: cleanTickers.length }
}

/**
 * Thêm hàng loạt mã cổ phiếu vào Watchlist của người dùng hiện tại (Server).
 */
export async function addBulkTickersToWatchlist(
  tickers: string[],
  watchlistId?: string | null
): Promise<{ success: boolean; watchlistId?: string; count: number; error?: string }> {
  if (!tickers || tickers.length === 0) return { success: true, count: 0 }

  const { supabase, user } = await getRequestSupabaseUser()
  if (!supabase) return { success: false, count: 0, error: 'Chưa kết nối cơ sở dữ liệu Supabase.' }
  if (!user) return { success: false, count: 0, error: 'UNAUTHENTICATED' }

  const targetWlId = await resolveTargetWatchlistId(supabase, user.id, watchlistId)
  if (!targetWlId) return { success: false, count: 0, error: 'Không thể khởi tạo danh mục.' }

  const cleanTickers = Array.from(new Set(tickers.map((t) => t.trim().toUpperCase()))).filter((t) =>
    TICKER_REGEX.test(t)
  )

  if (cleanTickers.length === 0) {
    return { success: false, count: 0, error: 'Không có mã cổ phiếu hợp lệ.' }
  }

  const rows = cleanTickers.map((t) => ({
    watchlist_id: targetWlId,
    user_id: user.id,
    ticker: t,
  }))

  const { error } = await supabase
    .from('watchlist_items')
    .upsert(rows, { onConflict: 'watchlist_id, ticker', ignoreDuplicates: true })

  if (error) {
    console.error('[Watchlist] Lỗi thêm hàng loạt cổ phiếu:', error)
    return { success: false, count: 0, error: error.message }
  }

  revalidatePath('/danh-muc')
  return { success: true, watchlistId: targetWlId, count: cleanTickers.length }
}
