import { permanentRedirect } from 'next/navigation'

export default async function LegacyTickerRedirectPage({
  params,
}: {
  params: Promise<{ symbol: string }>
}) {
  const { symbol } = await params
  const cleanSymbol = (symbol || '').toUpperCase().trim()
  if (!cleanSymbol || !/^[A-Z0-9]{2,6}$/.test(cleanSymbol)) {
    permanentRedirect('/bo-loc')
  }
  permanentRedirect(`/stock/${cleanSymbol}`)
}
