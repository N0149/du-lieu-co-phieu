'use client'

import { useEffect } from 'react'

export default function GlobalError({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string }
  reset: () => void
  retry?: () => void
}) {
  useEffect(() => {
    console.error('[GlobalErrorBoundary]', error)
    const msg = `${error?.name || ''} ${error?.message || ''}`.toLowerCase()
    const isChunkError =
      msg.includes('chunkloaderror') ||
      msg.includes('loading chunk') ||
      msg.includes('loading css chunk') ||
      msg.includes('failed to fetch dynamically imported module') ||
      msg.includes('importing a module script failed')
    if (isChunkError && typeof window !== 'undefined') {
      const reloadKey = 'dldt_chunk_reload_at'
      const lastReload = Number(window.sessionStorage.getItem(reloadKey) || '0')
      if (Date.now() - lastReload > 15_000) {
        window.sessionStorage.setItem(reloadKey, String(Date.now()))
        window.location.reload()
      }
    }
  }, [error])

  const handleRetry = () => {
    const msg = `${error?.name || ''} ${error?.message || ''}`.toLowerCase()
    const isChunkError =
      msg.includes('chunkloaderror') ||
      msg.includes('loading chunk') ||
      msg.includes('loading css chunk') ||
      msg.includes('failed to fetch dynamically imported module') ||
      msg.includes('importing a module script failed')
    if (isChunkError && typeof window !== 'undefined') {
      window.location.reload()
      return
    }
    if (typeof retry === 'function') {
      retry()
    } else if (typeof reset === 'function') {
      reset()
    } else if (typeof window !== 'undefined') {
      window.location.reload()
    }
  }

  return (
    <html lang="vi" className="dark">
      <head>
        <title>Sự cố hệ thống | Dữ Liệu Đầu Tư</title>
      </head>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#0b0d11',
          color: '#f0f3f6',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '480px',
            width: '100%',
            borderRadius: '16px',
            border: '1px solid rgba(255,255,255,0.1)',
            backgroundColor: '#14171f',
            padding: '32px',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#f43f5e',
            }}
          >
            Lỗi hệ thống
          </p>
          <h1 style={{ marginTop: '10px', marginBottom: '12px', fontSize: '22px', fontWeight: 800 }}>
            Không thể tải trang lúc này
          </h1>
          <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6, color: '#9eacb9' }}>
            Dữ Liệu Đầu Tư vừa gặp lỗi không mong muốn. Vui lòng thử tải lại trang hoặc quay về trang chủ.
          </p>
          {error.digest && (
            <p style={{ marginTop: '12px', fontSize: '11px', color: '#64748b', fontFamily: 'monospace' }}>
              Mã sự cố: {error.digest}
            </p>
          )}
          <div style={{ marginTop: '24px', display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={handleRetry}
              style={{
                cursor: 'pointer',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#10b981',
                color: '#020617',
                padding: '10px 18px',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              Thử lại
            </button>
            <a
              href="/"
              style={{
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                backgroundColor: 'rgba(255,255,255,0.05)',
                color: '#f0f3f6',
                padding: '10px 18px',
                fontSize: '13px',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Về trang chủ
            </a>
          </div>
        </div>
      </body>
    </html>
  )
}
