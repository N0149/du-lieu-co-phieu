// Tải font hỗ trợ tiếng Việt đầy đủ (Be Vietnam Pro) cho next/og ImageResponse với bộ nhớ đệm RAM & fallback an toàn.

type OgFontEntry = {
  name: string
  data: ArrayBuffer
  weight: 400 | 700
  style: 'normal'
}

let cachedFonts: OgFontEntry[] | null = null

const FONT_URLS: Array<{ weight: 400 | 700; url: string }> = [
  {
    weight: 400,
    url: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Regular.ttf',
  },
  {
    weight: 700,
    url: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Bold.ttf',
  },
]

export async function getVietnameseOgFonts(): Promise<OgFontEntry[]> {
  if (cachedFonts) return cachedFonts

  try {
    const loaded = await Promise.all(
      FONT_URLS.map(async ({ weight, url }) => {
        const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
        if (!res.ok) return null
        const data = await res.arrayBuffer()
        return {
          name: 'Be Vietnam Pro',
          data,
          weight,
          style: 'normal' as const,
        }
      })
    )

    const valid = loaded.filter((f): f is OgFontEntry => f !== null)
    if (valid.length > 0) {
      cachedFonts = valid
      return valid
    }
  } catch {
    // Fallback sang font mặc định của Satori nếu không có mạng
  }

  return []
}
