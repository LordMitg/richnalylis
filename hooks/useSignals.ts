'use client'

/**
 * SINAIS DE TRADING
 *
 * Lê `/api/v1/signals`, onde os sinais são calculados a partir de indicadores
 * técnicos reais (RSI, MACD, EMA, ATR) sobre a série de preços — não são
 * sorteados. A decisão de aprovar/rejeitar vai para o servidor, que é quem
 * dimensiona a posição pelo risco configurado.
 */

import { useCallback, useMemo, useState } from 'react'

import type { SignalStatus, TradingSignal } from '@/lib/types'

import { apiFetch, buildQuery, useApiPolling, type ApiRequestError } from './useApi'

export interface SignalStats {
  total: number
  buy: number
  sell: number
  hold: number
  averageConfidence: number
}

export interface SignalsPayload {
  signals: TradingSignal[]
  total: number
  tradingMode: 'MANUAL' | 'AUTOMATIC'
  executionMode: 'PAPER' | 'LIVE'
  stats: SignalStats
  source: 'backend' | 'local'
  simulated: boolean
}

export interface SignalsQuery {
  type?: 'BUY' | 'SELL' | 'HOLD'
  symbol?: string
  minConfidence?: number
}

export type SignalQuality = 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR'

interface UseSignalsReturn {
  signals: TradingSignal[]
  stats: SignalStats
  tradingMode: 'MANUAL' | 'AUTOMATIC'
  executionMode: 'PAPER' | 'LIVE'
  simulated: boolean
  isLoading: boolean
  /** true durante uma revalidação, inclusive as automáticas do polling. */
  isValidating: boolean
  error: ApiRequestError | undefined
  actionError: string | null
  /** Id do sinal cuja decisão está em andamento, para travar só aquele card. */
  pendingId: string | null
  refetch: () => Promise<SignalsPayload | undefined>
  decide: (id: string, decision: 'APPROVED' | 'REJECTED') => Promise<boolean>
  getStrongestSignals: (limit?: number) => TradingSignal[]
  getSignalQuality: (signal: TradingSignal) => SignalQuality
  isSignalExpired: (signal: TradingSignal) => boolean
  clearActionError: () => void
}

export function useSignals(query: SignalsQuery = {}, intervalMs = 20_000): UseSignalsReturn {
  const { data, error, isLoading, isValidating, refetch } = useApiPolling<SignalsPayload>(
    `/api/v1/signals${buildQuery(query)}`,
    intervalMs,
  )

  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  const signals = useMemo(() => data?.signals ?? [], [data])

  const stats = useMemo<SignalStats>(
    () => data?.stats ?? { total: 0, buy: 0, sell: 0, hold: 0, averageConfidence: 0 },
    [data],
  )

  const decide = useCallback(
    async (id: string, decision: 'APPROVED' | 'REJECTED') => {
      setPendingId(id)
      setActionError(null)

      try {
        await apiFetch(`/api/v1/signals/${id}/decision`, {
          method: 'POST',
          body: JSON.stringify({ decision }),
        })
        await refetch()
        return true
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Não foi possível registrar a decisão.')
        return false
      } finally {
        setPendingId(null)
      }
    },
    [refetch],
  )

  const getStrongestSignals = useCallback(
    (limit = 5) =>
      [...signals]
        .filter((signal) => signal.type !== 'HOLD')
        .sort((a, b) => b.strength - a.strength)
        .slice(0, limit),
    [signals],
  )

  const getSignalQuality = useCallback((signal: TradingSignal): SignalQuality => {
    const score = (signal.confidence + signal.strength) / 2

    if (score >= 80) return 'EXCELLENT'
    if (score >= 60) return 'GOOD'
    if (score >= 40) return 'FAIR'
    return 'POOR'
  }, [])

  const isSignalExpired = useCallback(
    (signal: TradingSignal) => Date.now() > new Date(signal.expiresAt).getTime(),
    [],
  )

  return {
    signals,
    stats,
    tradingMode: data?.tradingMode ?? 'MANUAL',
    executionMode: data?.executionMode ?? 'PAPER',
    simulated: data?.simulated ?? true,
    isLoading,
    isValidating,
    error,
    actionError,
    pendingId,
    refetch,
    decide,
    getStrongestSignals,
    getSignalQuality,
    isSignalExpired,
    clearActionError: () => setActionError(null),
  }
}

/** Rótulo em português para o estado de aprovação de um sinal. */
export function signalStatusLabel(status: SignalStatus | undefined): string {
  switch (status) {
    case 'APPROVED':
      return 'Aprovado'
    case 'REJECTED':
      return 'Rejeitado'
    case 'EXECUTED':
      return 'Executado'
    case 'EXPIRED':
      return 'Expirado'
    default:
      return 'Aguardando'
  }
}
