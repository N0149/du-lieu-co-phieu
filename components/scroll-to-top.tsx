'use client'

import { useState, useEffect } from 'react'
import { ArrowUp } from 'lucide-react'

export function ScrollToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let ticking = false
    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setVisible(window.scrollY > 650)
          ticking = false
        })
        ticking = true
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (!visible) return null

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed bottom-20 right-4 z-30 flex size-10 items-center justify-center rounded-full border border-white/15 bg-[#14171f]/90 text-[#cbd5e1] shadow-lg backdrop-blur-md transition-all hover:border-emerald-500/50 hover:bg-[#1a1f2b] hover:text-emerald-400 active:scale-95 lg:bottom-6 lg:right-6 cursor-pointer"
      title="Lên đầu trang"
      aria-label="Cuộn lên đầu trang"
    >
      <ArrowUp className="size-4" />
    </button>
  )
}
