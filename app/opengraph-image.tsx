import { ImageResponse } from 'next/og'
import { getVietnameseOgFonts } from '@/lib/og-fonts'

export const alt = 'Dữ Liệu Đầu Tư — Cổng Dữ Liệu Cổ Phiếu & Tài Chính Việt Nam'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function OpenGraphImage() {
  const fonts = await getVietnameseOgFonts()
  const fontFamily = fonts.length > 0 ? '"Be Vietnam Pro", sans-serif' : 'sans-serif'

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #0b0d11 0%, #111827 55%, #06281e 100%)',
          color: '#f0f3f6',
          padding: '56px 64px',
          fontFamily,
          border: '2px solid rgba(16, 185, 129, 0.25)',
        }}
      >
        {/* Top brand bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '14px',
                background: 'rgba(16, 185, 129, 0.16)',
                border: '2px solid rgba(16, 185, 129, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '28px',
                fontWeight: 700,
                color: '#34d399',
              }}
            >
              ↗
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: '28px', fontWeight: 700, display: 'flex', gap: '8px' }}>
                <span>Dữ Liệu</span>
                <span style={{ color: '#34d399' }}>Đầu Tư</span>
              </div>
              <div style={{ fontSize: '15px', color: '#94a3b8' }}>dulieudautu.com</div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              color: '#34d399',
              fontSize: '16px',
              fontWeight: 700,
            }}
          >
            HOSE · HNX · UPCOM
          </div>
        </div>

        {/* Center headline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ fontSize: '54px', fontWeight: 700, lineHeight: 1.15, color: '#ffffff' }}>
            Phân Tích Chuyên Sâu 1.560+ Cổ Phiếu Việt Nam
          </div>
          <div style={{ fontSize: '24px', lineHeight: 1.45, color: '#cbd5e1' }}>
            BCTC 16 năm · Thuyết minh & ĐHĐCĐ · Tín hiệu sớm Nowcast 4 ngành · Radar Dòng tiền · Kết nối AI MCP
          </div>
        </div>

        {/* Bottom feature pills */}
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          {[
            'BCTC 16 Năm & Thuyết Minh',
            'Nowcast Cảng · Điện · Hải Quan',
            'Red Flag & Smart Money Radar',
            'MCP cho Claude · ChatGPT · Gemini',
          ].map((label) => (
            <div
              key={label}
              style={{
                display: 'flex',
                padding: '12px 20px',
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: '#e2e8f0',
                fontSize: '17px',
                fontWeight: 700,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  )
}
