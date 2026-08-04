import { ok, withSession } from '@/lib/server/api-route'
import { callBackend } from '@/lib/server/backend'
import { generateSignals } from '@/lib/server/signal-engine'
import { readState } from '@/lib/server/store'
import type { TradingSignal } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Sinais de trading calculados a partir dos indicadores técnicos.
 *
 * Filtros: `?type=BUY|SELL|HOLD`, `?symbol=`, `?minConfidence=`.
 */
export const GET = withSession(async (request) => {
  const params = new URL(request.url).searchParams

  const type = params.get('type')?.toUpperCase()
  const symbol = params.get('symbol')?.trim().toUpperCase()
  const minConfidence = Number(params.get('minConfidence')) || 0

  const remote = await callBackend<{ signals: TradingSignal[] }>('/api/v1/signals')

  const state = await readState()

  let signals = remote.ok && remote.data?.signals ? remote.data.signals : generateSignals()

  // Reaplica a decisão já tomada em cada sinal, para o modo manual não
  // ressuscitar um sinal que o usuário já rejeitou.
  signals = signals.map((signal) => ({
    ...signal,
    status: state.signalDecisions[signal.id] ?? signal.status ?? 'PENDING',
  }))

  if (type === 'BUY' || type === 'SELL' || type === 'HOLD') {
    signals = signals.filter((signal) => signal.type === type)
  }

  if (symbol) {
    signals = signals.filter((signal) => signal.symbol.toUpperCase().includes(symbol))
  }

  if (minConfidence > 0) {
    signals = signals.filter((signal) => signal.confidence >= minConfidence)
  }

  const actionable = signals.filter((signal) => signal.type !== 'HOLD')

  return ok({
    signals,
    total: signals.length,
    tradingMode: state.tradingMode,
    executionMode: state.executionMode,
    stats: {
      total: signals.length,
      buy: signals.filter((signal) => signal.type === 'BUY').length,
      sell: signals.filter((signal) => signal.type === 'SELL').length,
      hold: signals.filter((signal) => signal.type === 'HOLD').length,
      averageConfidence:
        actionable.length === 0
          ? 0
          : Math.round(
              actionable.reduce((sum, signal) => sum + signal.confidence, 0) /
                actionable.length,
            ),
    },
    source: remote.ok ? 'backend' : 'local',
    simulated: !remote.ok,
  })
})
