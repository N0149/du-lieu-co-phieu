'use client'

export interface ExportChartOptions {
  title: string
  subtitle?: string
  fileName?: string
  domain?: string
  brandName?: string
}

interface ExtractedLegendItem {
  label: string
  color: string
}

function sanitizeFileName(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return normalized || 'bieu-do'
}

function isDarkThemeActive(container: HTMLElement): boolean {
  if (typeof document === 'undefined') return true
  if (document.documentElement.classList.contains('dark')) return true
  if (document.documentElement.classList.contains('light')) return false

  try {
    const bg = getComputedStyle(container).backgroundColor
    const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
    if (match) {
      const r = Number(match[1])
      const g = Number(match[2])
      const b = Number(match[3])
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
      if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        return luminance < 0.5
      }
    }
  } catch {}
  return true
}

function extractRechartsLegend(container: HTMLElement): ExtractedLegendItem[] {
  const items: ExtractedLegendItem[] = []
  const legendNodes = container.querySelectorAll('.recharts-legend-item')
  legendNodes.forEach((node) => {
    const label = node.textContent?.trim()
    if (!label) return

    let color = '#94a3b8'
    const surface = node.querySelector('.recharts-surface path, .recharts-surface rect')
    if (surface) {
      const fill = surface.getAttribute('fill')
      const stroke = surface.getAttribute('stroke')
      if (fill && fill !== 'none') color = fill
      else if (stroke && stroke !== 'none') color = stroke
    } else {
      const colorSpan = node.querySelector('span')
      if (colorSpan) {
        const bg = getComputedStyle(colorSpan).backgroundColor
        if (bg && bg !== 'rgba(0, 0, 0, 0)') color = bg
      }
    }

    items.push({ label, color })
  })
  return items
}

function inlineSvgStyles(origSvg: SVGSVGElement, clonedSvg: SVGSVGElement) {
  const origEls = origSvg.querySelectorAll('*')
  const cloneEls = clonedSvg.querySelectorAll('*')

  for (let i = 0; i < origEls.length && i < cloneEls.length; i++) {
    const origEl = origEls[i]
    const cloneEl = cloneEls[i] as SVGElement
    try {
      const cs = getComputedStyle(origEl)
      const tag = origEl.tagName.toLowerCase()

      if (tag === 'text' || tag === 'tspan') {
        if (!cloneEl.getAttribute('fill') || cloneEl.getAttribute('fill') === 'currentColor') {
          cloneEl.setAttribute('fill', cs.fill && cs.fill !== 'none' ? cs.fill : cs.color || '#94a3b8')
        }
        if (!cloneEl.style.fontFamily) {
          cloneEl.style.fontFamily = cs.fontFamily || 'Inter, system-ui, sans-serif'
        }
        if (!cloneEl.getAttribute('font-size') && cs.fontSize) {
          cloneEl.setAttribute('font-size', cs.fontSize)
        }
      }

      const stroke = cloneEl.getAttribute('stroke')
      if (stroke === 'currentColor' || (stroke && stroke.includes('var('))) {
        cloneEl.setAttribute('stroke', cs.stroke || '#64748b')
      }
      const fill = cloneEl.getAttribute('fill')
      if (fill === 'currentColor' || (fill && fill.includes('var('))) {
        cloneEl.setAttribute('fill', cs.fill || '#64748b')
      }
    } catch {}
  }
}

function pickPrimarySvg(container: HTMLElement): SVGSVGElement | null {
  const rechartsSvg = container.querySelector('svg.recharts-surface') as SVGSVGElement | null
  if (rechartsSvg) {
    const rect = rechartsSvg.getBoundingClientRect()
    if (rect.width > 40 && rect.height > 40) return rechartsSvg
  }

  const svgs = Array.from(container.querySelectorAll('svg')) as SVGSVGElement[]
  let bestSvg: SVGSVGElement | null = null
  let bestArea = 0
  for (const svg of svgs) {
    const rect = svg.getBoundingClientRect()
    const area = rect.width * rect.height
    if (rect.width > 80 && rect.height > 80 && area > bestArea) {
      bestArea = area
      bestSvg = svg
    }
  }
  return bestSvg
}

function drawSvgToImage(svg: SVGSVGElement, width: number, height: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
    clone.setAttribute('width', String(Math.round(width)))
    clone.setAttribute('height', String(Math.round(height)))
    if (!clone.getAttribute('viewBox')) {
      clone.setAttribute('viewBox', `0 0 ${Math.round(width)} ${Math.round(height)}`)
    }

    inlineSvgStyles(svg, clone)

    const serialized = new XMLSerializer().serializeToString(clone)
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)

    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

function drawWatermarkOverlay(
  ctx: CanvasRenderingContext2D,
  areaX: number,
  areaY: number,
  areaW: number,
  areaH: number,
  domain: string,
  brandName: string,
  isDark: boolean
) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  // Subtle top-center brand watermark (matches ChartWatermark style)
  const centerX = areaX + areaW / 2
  const topY = areaY + 24

  ctx.fillStyle = isDark ? 'rgba(240, 243, 246, 0.22)' : 'rgba(15, 23, 42, 0.20)'
  ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(domain.toLowerCase(), centerX, topY)

  ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.28)' : 'rgba(5, 150, 105, 0.28)'
  ctx.font = '700 9px Inter, system-ui, sans-serif'
  ctx.fillText(brandName.toUpperCase(), centerX, topY + 14)

  // Secondary gentle diagonal watermark in center so cropped screenshots keep attribution
  ctx.translate(areaX + areaW / 2, areaY + areaH / 2)
  ctx.rotate((-18 * Math.PI) / 180)
  ctx.fillStyle = isDark ? 'rgba(240, 243, 246, 0.055)' : 'rgba(15, 23, 42, 0.05)'
  ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(domain.toLowerCase(), 0, 0)
  ctx.restore()
}

export async function exportChartContainerToPng(
  container: HTMLElement | null,
  options: ExportChartOptions
): Promise<boolean> {
  if (!container || typeof window === 'undefined') return false

  const domain = (options.domain || 'dulieudautu.com').toLowerCase()
  const brandName = options.brandName || 'Dữ Liệu Đầu Tư'
  const isDark = isDarkThemeActive(container)

  const visibleCanvases = Array.from(container.querySelectorAll('canvas')).filter((c) => {
    const r = c.getBoundingClientRect()
    return r.width > 10 && r.height > 10
  })

  let chartDrawWidth = 0
  let chartDrawHeight = 0
  let drawChartContent: ((ctx: CanvasRenderingContext2D, x: number, y: number) => void) | null = null

  if (visibleCanvases.length > 0) {
    // Composite all visible canvases (e.g., lightweight-charts plot + price/time scales)
    let minLeft = Infinity
    let minTop = Infinity
    let maxRight = -Infinity
    let maxBottom = -Infinity

    const canvasItems = visibleCanvases.map((c) => {
      const r = c.getBoundingClientRect()
      minLeft = Math.min(minLeft, r.left)
      minTop = Math.min(minTop, r.top)
      maxRight = Math.max(maxRight, r.right)
      maxBottom = Math.max(maxBottom, r.bottom)
      return { canvas: c, rect: r }
    })

    chartDrawWidth = Math.max(320, Math.round(maxRight - minLeft))
    chartDrawHeight = Math.max(180, Math.round(maxBottom - minTop))

    drawChartContent = (ctx, x, y) => {
      for (const item of canvasItems) {
        const dx = x + (item.rect.left - minLeft)
        const dy = y + (item.rect.top - minTop)
        ctx.drawImage(item.canvas, dx, dy, item.rect.width, item.rect.height)
      }
    }
  } else {
    const primarySvg = pickPrimarySvg(container)
    if (!primarySvg) return false

    const rect = primarySvg.getBoundingClientRect()
    chartDrawWidth = Math.max(320, Math.round(rect.width))
    chartDrawHeight = Math.max(180, Math.round(rect.height))

    const svgImg = await drawSvgToImage(primarySvg, chartDrawWidth, chartDrawHeight)
    drawChartContent = (ctx, x, y) => {
      ctx.drawImage(svgImg, x, y, chartDrawWidth, chartDrawHeight)
    }
  }

  if (!drawChartContent) return false

  const legendItems = extractRechartsLegend(container)
  const padX = 24
  const headerH = options.subtitle ? 64 : 52
  const legendH = legendItems.length > 0 ? 30 : 0
  const footerH = 38
  const totalW = Math.max(680, chartDrawWidth + padX * 2)
  const chartOffsetX = Math.round((totalW - chartDrawWidth) / 2)
  const totalH = headerH + chartDrawHeight + legendH + footerH + 16

  const dpr = 2
  const outCanvas = document.createElement('canvas')
  outCanvas.width = totalW * dpr
  outCanvas.height = totalH * dpr

  const ctx = outCanvas.getContext('2d')
  if (!ctx) return false
  ctx.scale(dpr, dpr)

  // 1. Card background & border
  const bgColor = isDark ? '#14171f' : '#ffffff'
  const surfaceColor = isDark ? '#1b202b' : '#f8fafc'
  const borderColor = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.12)'
  const textPrimary = isDark ? '#f0f3f6' : '#0f172a'
  const textMuted = isDark ? '#9eacb9' : '#64748b'

  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, totalW, totalH)

  ctx.strokeStyle = borderColor
  ctx.lineWidth = 1
  ctx.strokeRect(0.5, 0.5, totalW - 1, totalH - 1)

  // 2. Header bar
  ctx.fillStyle = surfaceColor
  ctx.fillRect(1, 1, totalW - 2, headerH - 1)
  ctx.fillStyle = borderColor
  ctx.fillRect(0, headerH, totalW, 1)

  // Title
  ctx.fillStyle = textPrimary
  ctx.font = '800 15px Inter, system-ui, -apple-system, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(options.title.toUpperCase(), padX, options.subtitle ? 23 : headerH / 2)

  if (options.subtitle) {
    ctx.fillStyle = textMuted
    ctx.font = '500 11.5px Inter, system-ui, -apple-system, sans-serif'
    ctx.fillText(options.subtitle, padX, 44)
  }

  // Right domain badge pill
  const pillText = domain
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace'
  const pillTextW = ctx.measureText(pillText).width
  const pillW = pillTextW + 20
  const pillH = 24
  const pillX = totalW - padX - pillW
  const pillY = (headerH - pillH) / 2

  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)'
  ctx.beginPath()
  ctx.roundRect(pillX, pillY, pillW, pillH, 6)
  ctx.fill()
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)'
  ctx.stroke()

  ctx.fillStyle = '#10b981'
  ctx.textAlign = 'center'
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 0.5)
  ctx.textAlign = 'left'

  // 3. Draw chart content
  const chartY = headerH + 8
  drawChartContent(ctx, chartOffsetX, chartY)

  // 4. Watermark overlay on chart area
  drawWatermarkOverlay(
    ctx,
    chartOffsetX,
    chartY,
    chartDrawWidth,
    chartDrawHeight,
    domain,
    brandName,
    isDark
  )

  // 5. Optional extracted Recharts legend row
  if (legendItems.length > 0) {
    const legendY = chartY + chartDrawHeight + 16
    ctx.font = '600 11px Inter, system-ui, sans-serif'
    ctx.textBaseline = 'middle'
    let cursorX = padX
    for (const item of legendItems) {
      const labelW = ctx.measureText(item.label).width
      if (cursorX + 16 + labelW > totalW - padX) break
      ctx.fillStyle = item.color
      ctx.fillRect(cursorX, legendY - 4, 9, 9)
      ctx.fillStyle = textMuted
      ctx.fillText(item.label, cursorX + 14, legendY + 0.5)
      cursorX += 14 + labelW + 18
    }
  }

  // 6. Footer bar
  const footerY = totalH - footerH
  ctx.fillStyle = borderColor
  ctx.fillRect(0, footerY, totalW, 1)

  ctx.fillStyle = textMuted
  ctx.font = '500 11px Inter, system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    `Nguồn: ${domain} — ${brandName} · Dữ liệu đầu tư giá trị cấp tổ chức`,
    padX,
    footerY + footerH / 2
  )

  const today = new Date()
  const dateStr = `${String(today.getDate()).padStart(2, '0')}/${String(
    today.getMonth() + 1
  ).padStart(2, '0')}/${today.getFullYear()}`
  ctx.textAlign = 'right'
  ctx.fillText(`Ngày xuất: ${dateStr}`, totalW - padX, footerY + footerH / 2)
  ctx.textAlign = 'left'

  // 7. Trigger PNG download
  const pngUrl = outCanvas.toDataURL('image/png')
  const a = document.createElement('a')
  const dateTag = today.toISOString().slice(0, 10)
  const baseName = sanitizeFileName(options.fileName || options.title)
  a.href = pngUrl
  a.download = `dulieudautu-${baseName}-${dateTag}.png`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)

  return true
}
