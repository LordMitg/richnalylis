/**
 * ROTA DE CAPITAL
 *
 * O único lugar onde a interface lê e escreve a política de capital. Três verbos,
 * três responsabilidades:
 *
 *   GET    — retrato completo: banca da simulação, dinheiro real na Polymarket,
 *            limites derivados, recomendação de exposição e trava do modo LIVE.
 *   PATCH  — altera a política (exposição, banca da simulação, capital real) e os
 *            modos de operação/execução.
 *   POST   — ações: zerar a simulação e forçar releitura do saldo on-chain.
 *
 * ── Por que a recomendação vem do servidor ─────────────────────────────────
 *
 * Porque ela depende exatamente dos mesmos números que a execução usa (lote
 * mínimo, exposição por evento, banca ativa). Calcular no cliente exigiria
 * duplicar a política de risco em JavaScript de navegador — e duas cópias de uma
 * regra de dimensionamento divergem no primeiro ajuste que alguém esquecer de
 * replicar. Aqui a tela apenas exibe o que o motor já concluiu.
 *
 * ── Por que o GET lê a carteira mesmo em PAPER ─────────────────────────────
 *
 * `includeLiveBalance: true` porque o operador quer ver quanto tem na Polymarket
 * independentemente de estar simulando — foi o pedido explícito. A varredura de
 * sinais continua NÃO lendo a carteira em PAPER (custaria latência sem afetar
 * decisão nenhuma); é só esta tela que paga esse custo, e com cache de 30s.
 */

import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import {
  MAX_EXPOSURE_PERCENTAGE,
  MIN_EXPOSURE_PERCENTAGE,
  recommendExposure,
} from '@/lib/server/capital'
import {
  evaluateLiveGate,
  getPortfolioSnapshot,
  resolveEngineSettings,
} from '@/lib/server/execution'
import { invalidatePolymarketBalance } from '@/lib/server/polymarket-account'
import {
  mutateState,
  readState,
  resetSimulation,
  type ExecutionMode,
  type TradingMode,
  type TradingState,
} from '@/lib/server/store'
import type { CapitalOverview } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// ============================================================================
// RETRATO DO CAPITAL
// ============================================================================

async function buildOverview(state: TradingState): Promise<CapitalOverview> {
  const snapshot = await getPortfolioSnapshot(state)

  const settings = await resolveEngineSettings({
    state,
    simulationEquity: snapshot.portfolio.equity,
    includeLiveBalance: true,
  })

  const gate = await evaluateLiveGate(state.executionMode)

  const recommendation = recommendExposure({
    bankroll: settings.bankroll,
    policy: state.capital,
  })

  return {
    policy: state.capital,
    executionMode: state.executionMode,
    tradingMode: state.tradingMode,
    simulationEquity: snapshot.portfolio.equity,
    simulationCash: snapshot.portfolio.cash,
    liveBalance: settings.liveBalance,
    liveCapital: settings.liveCapital,
    activeBankroll: settings.bankroll,
    limits: settings.limits,
    maxStakeFraction: settings.config.maxStakeFraction ?? 0,
    recommendation,
    gate,
  }
}

export const GET = withSession(async () => {
  const state = await readState()

  return ok(await buildOverview(state))
})

// ============================================================================
// ALTERAÇÃO DA POLÍTICA
// ============================================================================

interface CapitalPatchBody {
  exposurePercentage?: number
  simulationStartingBalance?: number
  liveCapitalMode?: 'ONCHAIN' | 'MANUAL'
  liveDeclaredBalance?: number | null
  executionMode?: ExecutionMode
  tradingMode?: TradingMode
}

/**
 * Grava a política.
 *
 * O detalhe que vale explicar é a banca da simulação: alterar o valor inicial
 * ajusta o caixa imediatamente APENAS quando a simulação está virgem (sem posição
 * e sem trade). Com histórico existente, mudar o caixa por baixo dos resultados
 * inventaria lucro ou prejuízo que não aconteceu — o P&L acumulado deixaria de
 * fechar com a diferença entre banca inicial e patrimônio. Nesse caso o novo valor
 * só passa a valer no próximo reset, e a resposta diz isso.
 */
export const PATCH = withSession(async (request) => {
  const body = await parseJsonBody<CapitalPatchBody>(request)

  if (!body) return fail('VALIDATION_ERROR', 'Corpo da requisição inválido.', 400)

  const result = await mutateState((state) => {
    const timestamp = new Date().toISOString()

    if (body.exposurePercentage !== undefined) {
      const value = Number(body.exposurePercentage)

      if (
        !Number.isFinite(value) ||
        value < MIN_EXPOSURE_PERCENTAGE ||
        value > MAX_EXPOSURE_PERCENTAGE
      ) {
        return {
          ok: false as const,
          message: `A exposição deve ficar entre ${MIN_EXPOSURE_PERCENTAGE}% e ${MAX_EXPOSURE_PERCENTAGE}%.`,
        }
      }

      state.capital.exposurePercentage = Math.round(value)
    }

    let startingBalanceApplied = false

    if (body.simulationStartingBalance !== undefined) {
      const value = Number(body.simulationStartingBalance)

      if (!Number.isFinite(value) || value <= 0 || value > 10_000_000) {
        return {
          ok: false as const,
          message: 'A banca da simulação deve ser um valor positivo até $10.000.000.',
        }
      }

      state.capital.simulationStartingBalance = Math.round(value * 100) / 100

      const untouched = state.marketPositions.length === 0 && state.trades.length === 0

      if (untouched) {
        state.cashBalance = state.capital.simulationStartingBalance
        startingBalanceApplied = true
      }
    }

    if (body.liveCapitalMode !== undefined) {
      if (body.liveCapitalMode !== 'ONCHAIN' && body.liveCapitalMode !== 'MANUAL') {
        return { ok: false as const, message: 'Origem do capital real inválida.' }
      }

      state.capital.liveCapitalMode = body.liveCapitalMode
    }

    if (body.liveDeclaredBalance !== undefined) {
      if (body.liveDeclaredBalance === null) {
        state.capital.liveDeclaredBalance = null
      } else {
        const value = Number(body.liveDeclaredBalance)

        if (!Number.isFinite(value) || value <= 0 || value > 10_000_000) {
          return {
            ok: false as const,
            message: 'O capital real declarado deve ser um valor positivo até $10.000.000.',
          }
        }

        state.capital.liveDeclaredBalance = Math.round(value * 100) / 100
      }
    }

    if (body.executionMode !== undefined) {
      if (body.executionMode !== 'PAPER' && body.executionMode !== 'LIVE') {
        return { ok: false as const, message: 'Modo de execução inválido.' }
      }

      state.executionMode = body.executionMode
    }

    if (body.tradingMode !== undefined) {
      if (body.tradingMode !== 'MANUAL' && body.tradingMode !== 'AUTOMATIC') {
        return { ok: false as const, message: 'Modo de operação inválido.' }
      }

      state.tradingMode = body.tradingMode
    }

    state.capital.updatedAt = timestamp

    return { ok: true as const, startingBalanceApplied }
  })

  if (!result.ok) {
    return fail('VALIDATION_ERROR', result.message ?? 'Configuração não aplicada.', 422)
  }

  const state = await readState()

  console.log(
    `[v0] Política de capital atualizada: exposição ${state.capital.exposurePercentage}%, ` +
      `banca simulada $${state.capital.simulationStartingBalance.toFixed(2)}, ` +
      `modo ${state.executionMode}/${state.tradingMode}`,
  )

  return ok({
    ...(await buildOverview(state)),
    startingBalanceApplied: result.startingBalanceApplied ?? false,
  })
})

// ============================================================================
// AÇÕES
// ============================================================================

interface CapitalActionBody {
  action?: 'reset-simulation' | 'refresh-balance'
}

export const POST = withSession(async (request) => {
  const body = await parseJsonBody<CapitalActionBody>(request)

  if (body?.action === 'refresh-balance') {
    invalidatePolymarketBalance()

    const state = await readState()

    return ok({ ...(await buildOverview(state)), refreshed: true })
  }

  if (body?.action !== 'reset-simulation') {
    return fail('VALIDATION_ERROR', 'Ação desconhecida.', 400)
  }

  /**
   * O reset é recusado em LIVE de propósito.
   *
   * Apagar posições do estado não fecha posição nenhuma na Polymarket: o dinheiro
   * continua lá, exposto, e o sistema passaria a operar achando que está zerado —
   * o que levaria a abrir de novo o mesmo risco que já existe. Zerar histórico é
   * operação de simulação, e só faz sentido enquanto nada é real.
   */
  const state = await readState()

  if (state.executionMode === 'LIVE') {
    return fail(
      'CONFLICT',
      'Volte para o modo simulação antes de zerar. Em modo real, apagar o histórico ' +
        'não fecha as posições que existem na Polymarket — só faria o sistema perder ' +
        'a conta do que está exposto.',
      409,
    )
  }

  const summary = await mutateState((current) => resetSimulation(current))

  const updated = await readState()

  return ok({ ...(await buildOverview(updated)), reset: summary })
})
