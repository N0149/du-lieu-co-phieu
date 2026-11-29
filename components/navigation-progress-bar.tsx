'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

export function NavigationProgressBar() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const loadingRef = useRef(false)

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) {
      clearTimeout(t)
    }
    timersRef.current = []
  }, [])

  useEffect(() => {
    if (loadingRef.current) {
      clearTimers()
      loadingRef.current = false
      setProgress(100)
      const finishTimer = setTimeout(() => {
        setLoading(false)
        setProgress(0)
      }, 180)
      timersRef.current.push(finishTimer)
    }
  }, [pathname, searchParams, clearTimers])

  useEffect(() => {
    const startBar = (initialPct: number) => {
      clearTimers()
      loadingRef.current = true
      setLoading(true)
      setProgress(initialPct)
      const t1 = setTimeout(() => {
        if (loadingRef.current) setProgress(70)
      }, 120)
      const t2 = setTimeout(() => {
        if (loadingRef.current) setProgress(90)
      }, 350)
      timersRef.current.push(t1, t2)
    }

    const handleDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
        return
      }
      const target = (e.target as HTMLElement)?.closest('a')
      if (
        target &&
        target.href &&
        target.href.startsWith(window.location.origin) &&
        !target.target &&
        !target.hasAttribute('download')
      ) {
        try {
          const targetUrl = new URL(target.href)
          if (
            targetUrl.pathname !== window.location.pathname ||
            targetUrl.search !== window.location.search
          ) {
            startBar(30)
          }
        } catch {}
      }
    }

    const handleCustomStart = () => {
      startBar(35)
    }

    document.addEventListener('click', handleDocumentClick)
    window.addEventListener('app-navigation-start', handleCustomStart)
    return () => {
      clearTimers()
      document.removeEventListener('click', handleDocumentClick)
      window.removeEventListener('app-navigation-start', handleCustomStart)
    }
  }, [clearTimers])

  if (!loading && progress === 0) return null

  return (
    <div className="fixed top-0 left-0 right-0 z-[99999] h-[2.5px] pointer-events-none bg-transparent">
      <div
        className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400 shadow-[0_0_12px_rgba(52,211,153,0.9)] transition-all duration-200 ease-out"
        style={{
          width: `${progress}%`,
          opacity: progress === 100 ? 0 : 1,
        }}
      />
    </div>
  )
}
