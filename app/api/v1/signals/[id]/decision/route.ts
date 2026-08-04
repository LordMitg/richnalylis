import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import { evaluateSymbol } from '@/lib/server/signal-engine'
import { buildPortfolio, mutateState, openPosition, readState } from '@/lib/server/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

interface DecisionBody {
  decision: 'APPROVED' | 'REJECTED'
  /** Fração do caixa a arriscar. Opcional; padrão vem das preferências. */
  riskPercentage?: number
}

/**
 * Aprova ou rejeita um sinal no modo manual.
 *
 * Aprovar um sinal de compra/venda abre a posição correspondente, dimensionada
 * pelo risco configurado — o tamanho NÃO é escolhido no cliente, para que uma
 * requisição manipulada não consiga abrir uma posição maior que o permitido.
 */
export const POST = withSession<Context>(async (request, _session, context) => {
  const { id } = await context.params

  const body = await parseJsonBody<DecisionBody>(request)

  if (!body || (body.decision !== 'APPROVED' && body.decision !== 'REJECTED')) {
    return fail('VALIDATION_ERROR', 'Informe uma decisão: APPROVED ou REJECTED.', 400)
  }

  if (body.decision === 'REJECTED') {
    await mutateState((state) => {
      state.signalDecisions[id] = 'REJECTED'
    })

    return ok({ id, status: 'REJECTED' })
  }

  // O id do sinal carrega o símbolo: sig_btcusdt_<bucket>
  const symbol = id.split('_')[1]?.toUpperCase()

  if (!symbol) {
    return fail('VALIDATION_ERROR', 'Identificador de sinal inválido.', 400)
  }

  const signal = evaluateSymbol(symbol)

  if (!signal) {
    return fail('NOT_FOUND', 'Sinal não encontrado ou expirado.', 404)
  }

  if (signal.type === 'HOLD') {
    return fail('VALIDATION_ERROR', 'Sinal de manutenção (HOLD) não abre posição.', 422)
  }

  const result = await mutateState((state) => {
    const alreadyDecided = state.signalDecisions[id]

    // Idempotência: aprovar duas vezes não deve abrir duas posições.
    if (alreadyDecided === 'EXECUTED') {
      return { ok: false as const, message: 'Este sinal já foi executado.' }
    }

    const riskPercentage = Math.min(
      Math.max(
        Number(body.riskPercentage) ||
          state.settings.tradingPreferences.defaultRiskPercentage ||
          2,
        0.1,
      ),
      // Teto rígido de 10% por operação, independente do que o cliente pedir.
      10,
    )

    const price = signal.price ?? 0

    if (price <= 0) {
      return { ok: false as const, message: 'Preço do sinal indisponível.' }
    }

    // Dimensionamento por risco: a distância até o stop define o tamanho.
    const stopDistance = Math.abs(price - (signal.stopLoss ?? price * 0.985))
    const riskAmount = (state.cashBalance * riskPercentage) / 100

    const quantity =
      stopDistance > 0 ? riskAmount / stopDistance : riskAmount / (price * 0.015)

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false as const, message: 'Não foi possível dimensionar a posição.' }
    }

    const opened = openPosition(state, {
      symbol: signal.symbol,
      type: signal.type === 'SELL' ? 'SHORT' : 'LONG',
      quantity,
      stopLoss: signal.stopLoss,
      targetPrice: signal.targetPrice,
      riskPercentage,
    })

    if (!opened.ok) return { ok: false as const, message: opened.message }

    state.signalDecisions[id] = 'EXECUTED'

    return { ok: true as const, position: opened.position }
  })

  if (!result.ok) {
    return fail('VALIDATION_ERROR', result.message ?? 'Não foi possível executar o sinal.', 422)
  }

  const state = await readState()

  return ok({
    id,
    status: 'EXECUTED',
    position: result.position,
    portfolio: buildPortfolio(state),
  })
})
