'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

const VISITOR_ID_KEY = 'dld_anon_vid'
const ADMIN_DEVICE_KEY = 'dld_admin_device'

function isMarkedAdminDevice(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(ADMIN_DEVICE_KEY) === '1'
  } catch {
    return false
  }
}

function getOrCreateAnonymousVisitorId(): string {
  if (typeof window === 'undefined') return ''
  try {
    let vid = window.localStorage.getItem(VISITOR_ID_KEY)
    if (!vid || vid.length < 8) {
      vid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
      window.localStorage.setItem(VISITOR_ID_KEY, vid)
    }
    return vid
  } catch {
    return ''
  }
}

function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname.toLowerCase()
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    host.endsWith('.local')
  )
}

function getExternalReferrer(): string {
  if (typeof document === 'undefined' || !document.referrer) return ''
  try {
    const refUrl = new URL(document.referrer)
    const refHost = refUrl.hostname.toLowerCase().replace(/^www\./, '')
    const currHost = window.location.hostname.toLowerCase().replace(/^www\./, '')
    if (refHost === currHost || refHost.endsWith(`.${currHost}`)) {
      return ''
    }
    return document.referrer
  } catch {
    return ''
  }
}

export function PageViewTracker() {
  const pathname = usePathname()
  const lastTrackedRef = useRef<{ path: string; time: number }>({ path: '', time: 0 })
  const hasTrackedFirstRef = useRef<boolean>(false)

  useEffect(() => {
    if (!pathname) return

    // Không ghi nhận khi đang chạy test trên localhost
    if (isLocalDevHost()) return

    // Không ghi nhận trên trình duyệt đã từng đăng nhập Quản trị viên (kể cả khi đăng xuất test giao diện khách)
    if (isMarkedAdminDevice()) return

    // Không tự đếm lượt xem trang quản trị /admin vào traffic khách truy cập
    if (pathname.startsWith('/admin')) return

    // Debounce chống duplicate nếu cùng một path trong vòng 1.5 giây
    const now = Date.now()
    if (lastTrackedRef.current.path === pathname && now - lastTrackedRef.current.time < 1500) {
      return
    }
    lastTrackedRef.current = { path: pathname, time: now }

    // Chỉ lấy referrer bên ngoài ở trang đầu tiên khi khách mở phiên (tránh lặp referrer SPA)
    const isInternalNav = hasTrackedFirstRef.current
    hasTrackedFirstRef.current = true
    const referrer = isInternalNav ? '' : getExternalReferrer()

    // Gửi event ghi nhận lượt xem trang không làm nghẽn main thread
    try {
      const payload = JSON.stringify({
        path: pathname,
        referrer,
        isInternalNav,
        visitorId: getOrCreateAnonymousVisitorId(),
      })

      if (typeof navigator !== 'undefined' && 'sendBeacon' in navigator) {
        const blob = new Blob([payload], { type: 'application/json' })
        navigator.sendBeacon('/api/analytics/track', blob)
      } else {
        fetch('/api/analytics/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {})
      }
    } catch {}
  }, [pathname])

  return null
}
