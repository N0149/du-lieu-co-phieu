'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

const VISITOR_ID_KEY = 'dld_anon_vid'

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

export function PageViewTracker() {
  const pathname = usePathname()
  const lastTrackedRef = useRef<{ path: string; time: number }>({ path: '', time: 0 })

  useEffect(() => {
    if (!pathname) return

    // Không tự đếm lượt xem trang quản trị /admin vào traffic khách truy cập
    if (pathname.startsWith('/admin')) return

    // Debounce chống duplicate nếu cùng một path trong vòng 1.5 giây
    const now = Date.now()
    if (lastTrackedRef.current.path === pathname && now - lastTrackedRef.current.time < 1500) {
      return
    }
    lastTrackedRef.current = { path: pathname, time: now }

    // Gửi event ghi nhận lượt xem trang không làm nghẽn main thread
    try {
      const payload = JSON.stringify({
        path: pathname,
        referrer: typeof document !== 'undefined' ? document.referrer : '',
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
