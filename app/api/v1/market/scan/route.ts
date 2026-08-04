import { ok, withSession } from '@/lib/server/api-route'
import { callBackend } from '@/lib/server/backend'
import { getAllQuotes, type Quote } from '@/lib/server/market'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Varredura do universo acompanhado, com maiores altas e baixas. */
export const GET = withSession(async () => {
  const remote = await callBackend<{ assets: Quote[] }>('/api/v1/market/scan')

  const quotes = remote.ok && remote.data?.assets ? remote.data.assets : getAllQuotes()

  const ranked = [...quotes].sort(
    (a, b) => b.change24hPercentage - a.change24hPercentage,
  )

  return ok({
    assets: quotes,
    gainers: ranked.slice(0, 3),
    losers: ranked.slice(-3).reverse(),
    total: quotes.length,
    source: remote.ok ? 'backend' : 'local',
    simulated: !remote.ok,
  })
})
