import { ok, withSession } from '@/lib/server/api-route'
import { computeTradeStats, readState } from '@/lib/server/store'
import type { Trade } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Histórico de trades com filtro, ordenação e paginação feitos no servidor.
 * Filtrar no cliente obrigaria a baixar o histórico inteiro a cada consulta.
 */
export const GET = withSession(async (request) => {
  const params = new URL(request.url).searchParams

  const symbol = params.get('symbol')?.trim().toUpperCase()
  const type = params.get('type')?.trim().toUpperCase()
  const status = params.get('status')?.trim().toUpperCase()
  const startDate = params.get('startDate')
  const endDate = params.get('endDate')
  const sortBy = params.get('sortBy') ?? 'date'
  const sortOrder = params.get('sortOrder') === 'asc' ? 'asc' : 'desc'

  // Limite com teto: impede que `?limit=999999` derrube a resposta.
  const limit = Math.min(Math.max(Number(params.get('limit')) || 100, 1), 500)
  const offset = Math.max(Number(params.get('offset')) || 0, 0)

  const state = await readState()

  let trades: Trade[] = [...state.trades]

  if (symbol) {
    trades = trades.filter((trade) => trade.symbol.toUpperCase().includes(symbol))
  }

  if (type === 'BUY' || type === 'SELL') {
    trades = trades.filter((trade) => trade.type === type)
  }

  if (status === 'OPEN' || status === 'CLOSED' || status === 'PENDING') {
    trades = trades.filter((trade) => trade.status === status)
  }

  if (startDate) {
    const from = new Date(startDate).getTime()
    if (Number.isFinite(from)) {
      trades = trades.filter((trade) => new Date(trade.openedAt).getTime() >= from)
    }
  }

  if (endDate) {
    const to = new Date(endDate).getTime()
    if (Number.isFinite(to)) {
      trades = trades.filter((trade) => new Date(trade.openedAt).getTime() <= to)
    }
  }

  trades.sort((a, b) => {
    let comparison = 0

    if (sortBy === 'pnl') {
      comparison = (a.pnl ?? 0) - (b.pnl ?? 0)
    } else if (sortBy === 'symbol') {
      comparison = a.symbol.localeCompare(b.symbol)
    } else {
      comparison = new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
    }

    return sortOrder === 'asc' ? comparison : -comparison
  })

  const total = trades.length
  const page = trades.slice(offset, offset + limit)

  return ok({
    trades: page,
    total,
    hasMore: offset + page.length < total,
    // Estatísticas sobre o conjunto FILTRADO, não só sobre a página.
    stats: computeTradeStats(trades),
  })
})
