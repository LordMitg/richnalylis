'use client'

/**
 * SINAIS DO MOTOR DE EDGE
 *
 * Lê `/api/v1/signals`, que roda a varredura completa: distribuição de ~122
 * membros de três centros meteorológicos contra o preço real do livro da
 * Polymarket, faixa por faixa.
 *
 * ── Por que o polling é lento de propósito ─────────────────────────────────
 *
 * Uma varredura consulta o livro de CADA faixa de CADA cidade — passa de 150
 * requisições. A camada HTTP do servidor deduplica e cacheia, mas o cache do
 * livro dura 10 segundos por projeto (preço velho não serve para decidir).
 * Revalidar a cada 20s, como fazia a tela antiga de indicadores, significaria
 * varrer o mundo inteiro três vezes por minuto e tomar 429 da Open-Meteo.
 *
 * 2 minutos é o intervalo honesto: acompanha a cadência real da informação (o
 * ensemble atualiza de 6 em 6 horas, o termômetro a cada ~5 min) e o botão
 * "Varrer agora" cobre a pressa pontual.
 *
 * ── Por que a decisão não confia no que está na tela ───────────────────────
 *
 * `decide` manda só o id. Nem preço, nem tamanho, nem edge. O servidor refaz a
 * varredura e revalida a faixa antes de comprar, porque o número que está na tela
 * pode ter dois minutos — e dois minutos bastam para o livro virar.
 */

import { useCallback, useMemo, useState } from 'react'

import type {
  EdgeSignal,
  LiveExecutionGate,
  MarketLadder,
  MarketTradeStats,
  TemperaturePortfolio,
} from '@/lib/types'

import { apiFetch, buildQuery, useApiPolling, type ApiRequestError } from './useApi'

export type SignalDecision = 'APPROVED' | 'REJECTED' | 'EXECUTED' | null

/** Sinal com a decisão já registrada pelo operador, quando houver. */
export type DecoratedEdgeSignal = EdgeSignal & { decision: SignalDecision }

export interface EdgeScanInfo {
  marketsScanned: number
  bucketsEvaluated: number
  citiesScanned: number
  marketsSkipped: number
  scannedAt: string
  noMarkets: boolean
}

export interface EdgeStats {
  total: number
  approved: number
  skipped: number
  executed: number
  rejected: number
  dead: number
  averageEdge: number
  averageConfidence: number
  bestEdge: number
  totalRecommendedCost: number
}

export interface EdgeSignalsPayload {
  signals: DecoratedEdgeSignal[]
  opportunities: DecoratedEdgeSignal[]
  ladders: MarketLadder[]
  scan: EdgeScanInfo
  stats: EdgeStats
  bankroll: number
  portfolio: TemperaturePortfolio
  marketStats: MarketTradeStats
  tradingMode: 'MANUAL' | 'AUTOMATIC'
  executionMode: 'PAPER' | 'LIVE'
  gate: LiveExecutionGate
}

export interface EdgeSignalsQuery {
  stationId?: string
  /** Edge mínimo em PONTOS de probabilidade (7 = 7 pontos). */
  minEdge?: number
  minConfidence?: number
  onlyOpportunities?: boolean
}

/** Resultado de uma execução, para a tela mostrar o preenchimento real. */
export interface DecisionOutcome {
  ok: boolean
  message: string
  /** Motivos da recusa, quando o motor ou a carteira barraram. */
  reasons?: string[]
  /** `true` quando o bloqueio veio do cofre (HTTP 423) e exige ir às configurações. */
  lockedByVault?: boolean
  fill?: { shares: number; averagePrice: number; worstPrice: number; complete: boolean }
}

interface UseEdgeSignalsReturn {
  data: EdgeSignalsPayload | undefined
  signals: DecoratedEdgeSignal[]
  opportunities: DecoratedEdgeSignal[]
  ladders: MarketLadder[]
  stats: EdgeStats
  isLoading: boolean
  isValidating: boolean
  error: ApiRequestError | undefined
  pendingId: string | null
  lastOutcome: DecisionOutcome | null
  refetch: () => Promise<EdgeSignalsPayload | undefined>
  decide: (
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    maxShares?: number,
  ) => Promise<DecisionOutcome>
  clearOutcome: () => void
}

const EMPTY_STATS: EdgeStats = {
  total: 0,
  approved: 0,
  skipped: 0,
  executed: 0,
  rejected: 0,
  dead: 0,
  averageEdge: 0,
  averageConfidence: 0,
  bestEdge: 0,
  totalRecommendedCost: 0,
}

export function useEdgeSignals(
  query: EdgeSignalsQuery = {},
  intervalMs = 120_000,
): UseEdgeSignalsReturn {
  const { data, error, isLoading, isValidating, refetch } = useApiPolling<EdgeSignalsPayload>(
    `/api/v1/signals${buildQuery(query)}`,
    intervalMs,
  )

  const [pendingId, setPendingId] = useState<string | null>(null)
  const [lastOutcome, setLastOutcome] = useState<DecisionOutcome | null>(null)

  const decide = useCallback(
    async (
      id: string,
      decision: 'APPROVED' | 'REJECTED',
      maxShares?: number,
    ): Promise<DecisionOutcome> => {
      setPendingId(id)
      setLastOutcome(null)

      try {
        const result = await apiFetch<{
          message: string
          fill?: DecisionOutcome['fill']
        }>(`/api/v1/signals/${id}/decision`, {
          method: 'POST',
          body: JSON.stringify({ decision, maxShares }),
        })

        const outcome: DecisionOutcome = {
          ok: true,
          message: result.message,
          fill: result.fill,
        }

        setLastOutcome(outcome)
        await refetch()

        return outcome
      } catch (err) {
        /**
         * A recusa é informação, não falha silenciosa.
         *
         * O servidor manda os motivos em `details.reasons` — "o livro não aguenta
         * o tamanho", "exposição no evento no limite", "o cofre está travado". Um
         * botão que só pisca vermelho sem dizer o motivo é indistinguível de um
         * bug, e o operador não tem como aprender o que o motor está protegendo.
         */
        const apiError = err as ApiRequestError

        const rawReasons = apiError?.details?.reasons

        const outcome: DecisionOutcome = {
          ok: false,
          message: apiError?.message ?? 'Não foi possível registrar a decisão.',
          reasons: Array.isArray(rawReasons) ? rawReasons : undefined,
          lockedByVault: apiError?.statusCode === 423,
        }

        setLastOutcome(outcome)

        // Recarrega mesmo em erro: se o sinal morreu ou já foi executado, a tela
        // precisa refletir isso em vez de continuar oferecendo o botão.
        await refetch()

        return outcome
      } finally {
        setPendingId(null)
      }
    },
    [refetch],
  )

  const signals = useMemo(() => data?.signals ?? [], [data])
  const opportunities = useMemo(() => data?.opportunities ?? [], [data])
  const ladders = useMemo(() => data?.ladders ?? [], [data])

  return {
    data,
    signals,
    opportunities,
    ladders,
    stats: data?.stats ?? EMPTY_STATS,
    isLoading,
    isValidating,
    error,
    pendingId,
    lastOutcome,
    refetch,
    decide,
    clearOutcome: () => setLastOutcome(null),
  }
}
