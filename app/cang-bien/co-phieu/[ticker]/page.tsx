import { permanentRedirect } from 'next/navigation'

export default async function LegacyMaritimeStockRedirectPage({
  params,
}: {
  params: Promise<{ ticker: string }>
}) {
  const { ticker } = await params
  const cleanTicker = (ticker || '').toLowerCase().trim()
  if (!cleanTicker || !/^[a-z0-9]{2,6}$/.test(cleanTicker)) {
    permanentRedirect('/cang-bien')
  }
  permanentRedirect(`/cang/${cleanTicker}`)
}
