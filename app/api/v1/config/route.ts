import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import { mutateState, readState } from '@/lib/server/store'
import type { ExecutionMode, TradingMode } from '@/lib/server/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface ConfigBody {
  tradingMode?: TradingMode
  executionMode?: ExecutionMode
  defaultRiskPercentage?: number
}

/** Configuração de operação vigente. */
export const GET = withSession(async () => {
  const state = await readState()

  return ok({
    tradingMode: state.tradingMode,
    executionMode: state.executionMode,
    // No modo manual todo sinal passa por aprovação; no automático, nenhum.
    requireApproval: state.tradingMode === 'MANUAL',
    defaultRiskPercentage: state.settings.tradingPreferences.defaultRiskPercentage,
    cashBalance: state.cashBalance,
  })
})

/**
 * Altera o modo de operação. O estado fica no servidor, e não no cliente,
 * porque é ele que decide se um sinal precisa de aprovação antes de executar.
 */
export const PATCH = withSession(async (request) => {
  const body = await parseJsonBody<ConfigBody>(request)

  if (!body) return fail('VALIDATION_ERROR', 'Corpo da requisição inválido.', 400)

  const result = await mutateState((state) => {
    if (body.tradingMode !== undefined) {
      if (body.tradingMode !== 'MANUAL' && body.tradingMode !== 'AUTOMATIC') {
        return { ok: false as const, message: 'Modo de operação inválido.' }
      }
      state.tradingMode = body.tradingMode
    }

    if (body.executionMode !== undefined) {
      if (body.executionMode !== 'PAPER' && body.executionMode !== 'LIVE') {
        return { ok: false as const, message: 'Modo de execução inválido.' }
      }
      state.executionMode = body.executionMode
    }

    if (body.defaultRiskPercentage !== undefined) {
      const value = Number(body.defaultRiskPercentage)

      // Teto de 10% por operação: acima disso uma sequência curta de perdas
      // já zeraria a conta.
      if (!Number.isFinite(value) || value < 0.1 || value > 10) {
        return { ok: false as const, message: 'O risco por operação deve ficar entre 0,1% e 10%.' }
      }

      state.settings.tradingPreferences.defaultRiskPercentage = value
    }

    return { ok: true as const }
  })

  if (!result.ok) {
    return fail('VALIDATION_ERROR', result.message ?? 'Configuração não aplicada.', 422)
  }

  const state = await readState()

  return ok({
    tradingMode: state.tradingMode,
    executionMode: state.executionMode,
    requireApproval: state.tradingMode === 'MANUAL',
    defaultRiskPercentage: state.settings.tradingPreferences.defaultRiskPercentage,
  })
})
