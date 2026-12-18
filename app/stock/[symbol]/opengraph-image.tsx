import { ImageResponse } from 'next/og'
import { getStockByTicker } from '@/lib/longlivestock'
import { getVietnameseOgFonts } from '@/lib/og-fonts'

export const alt = 'Phân tích cổ phiếu chuyên sâu | Dữ Liệu Đầu Tư'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

function fmtVal(val: number | null | undefined, suffix = '', dec = 1): string {
  if (val == null || Number.isNaN(Number(val))) return '—'
  return `${Number(val).toLocaleString('vi-VN', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })}${suffix}`
}

export default async function StockOpenGraphImage({
  params,
}: {
  params: Promise<{ symbol: string }>
}) {
  const { symbol } = await params
  const ticker = (symbol || '').toUpperCase().trim()
  const stock = getStockByTicker(ticker)
  const fonts = await getVietnameseOgFonts()
  const fontFamily = fonts.length > 0 ? '"Be Vietnam Pro", sans-serif' : 'sans-serif'

  const companyName = stock?.n || `Cổ phiếu ${ticker}`
  const sector = stock?.s || 'Chứng khoán Việt Nam'
  const priceStr = stock?.px != null ? `${fmtVal(stock.px, '', 2)}k` : '—'
  const capStr = stock?.cap != null ? `${Math.round(stock.cap).toLocaleString('vi-VN')} tỷ` : '—'
  const peStr = stock?.pe != null ? `${fmtVal(stock.pe, 'x', 1)}` : '—'
  const pbStr = stock?.pb != null ? `${fmtVal(stock.pb, 'x', 2)}` : '—'
  const roeStr = stock?.roe != null ? `${fmtVal(stock.roe, '%', 1)}` : '—'
  const w1 = stock?.w1
  const w1Label =
    w1 != null ? `${w1 > 0 ? '+' : ''}${fmtVal(w1, '%', 1)} (1W)` : 'Dữ liệu EOD'
  const w1Color = w1 != null ? (w1 > 0 ? '#34d399' : w1 < 0 ? '#fb7185' : '#94a3b8') : '#94a3b8'

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #0b0d11 0%, #131a26 60%, #07261e 100%)',
          color: '#f0f3f6',
          padding: '50px 60px',
          fontFamily,
          border: '2px solid rgba(16, 185, 129, 0.28)',
        }}
      >
        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '24px', fontWeight: 700 }}>
            <span style={{ color: '#ffffff' }}>Dữ Liệu</span>
            <span style={{ color: '#34d399' }}>Đầu Tư</span>
            <span style={{ color: '#64748b', fontSize: '18px', fontWeight: 400 }}>· dulieudautu.com</span>
          </div>
          <div
            style={{
              display: 'flex',
              padding: '8px 18px',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              color: '#34d399',
              fontSize: '16px',
              fontWeight: 700,
            }}
          >
            {sector}
          </div>
        </div>

        {/* Ticker + Name */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '24px' }}>
            <div style={{ fontSize: '76px', fontWeight: 700, color: '#ffffff', lineHeight: 1 }}>
              {ticker}
            </div>
            <div style={{ fontSize: '36px', fontWeight: 700, color: '#34d399' }}>
              {priceStr}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: w1Color }}>
              {w1Label}
            </div>
          </div>
          <div style={{ fontSize: '28px', color: '#cbd5e1', lineHeight: 1.3 }}>
            {companyName.slice(0, 72)}
          </div>
        </div>

        {/* 4 KPI cards */}
        <div style={{ display: 'flex', gap: '18px' }}>
          {[
            { label: 'Vốn hóa', value: capStr, color: '#f8fafc' },
            { label: 'P/E', value: peStr, color: '#38bdf8' },
            { label: 'P/B', value: pbStr, color: '#a78bfa' },
            { label: 'ROE', value: roeStr, color: '#34d399' },
          ].map((k) => (
            <div
              key={k.label}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                padding: '20px 22px',
                borderRadius: '16px',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
              }}
            >
              <div style={{ fontSize: '16px', color: '#94a3b8' }}>{k.label}</div>
              <div style={{ fontSize: '32px', fontWeight: 700, color: k.color }}>{k.value}</div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '17px',
            color: '#94a3b8',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            paddingTop: '16px',
          }}
        >
          <span>BCTC 16 năm · Thuyết minh · Red Flag Scanner · Radar Dòng tiền</span>
          <span style={{ color: '#34d399', fontWeight: 700 }}>dulieudautu.com/stock/{ticker}</span>
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  )
}
