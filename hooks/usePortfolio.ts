'use client'

/**
 * PORTFÓLIO
 *
 * Lê `/api/v1/portfolio` (posições abertas já reavaliadas a preço de mercado)
 * e expõe as mutações de posição. O tamanho de posição e o P&L são calculados
 * no servidor: se fossem calculados aqui, uma aba desatualizada mostraria um
 * número diferente da outra para o mesmo estado.
 */

import { useCallback, useMemo, useState } from 'react'

import type { Portfolio, Position } from '@/lib/types'

import { apiFetch, useApiPolling, type ApiRequestError } from './useApi'

export interface PortfolioPayload extends Portfolio {
  source?: 'backend' | 'local'
  simulated?: boolean
}

export interface OpenPositionInput {
  symbol: string
  type?: 'LONG' | 'SHORT' | 'FUTURES'
  quantity: number
  leverage?: number
  stopLoss?: number
  targetPrice?: number
  riskPercentage?: number
}

interface UsePortfolioReturn {
  portfolio: PortfolioPayload | undefined
  positions: Position[]
  isLoading: boolean
  error: ApiRequestError | undefined
  /** Erro da última mutação (abrir/fechar/editar), separado do erro de leitura. */
  actionError: string | null
  isMutating: boolean
  refetch: () => Promise<PortfolioPayload | undefined>
  getPositionById: (id: string) => Position | undefined
  getPositionsBySymbol: (symbol: string) => Position[]
  /** Peso de cada símbolo na exposição bruta, em %. */
  getConcentration: () => Record<string, number>
  openPosition: (input: OpenPositionInput) => Promise<boolean>
  closePosition: (id: string) => Promise<boolean>
  updatePosition: (id: string, updates: Partial<Position>) => Promise<boolean>
  clearActionError: () => void
}

export function usePortfolio(intervalMs = 5000): UsePortfolioReturn {
  const { data, error, isLoading, refetch } = useApiPolling<PortfolioPayload>(
    '/api/v1/portfolio',
    intervalMs,
  )

  const [actionError, setActionError] = useState<string | null>(null)
  const [isMutating, setIsMutating] = useState(false)

  const positions = useMemo(() => data?.positions ?? [], [data])

  const getPositionById = useCallback(
    (id: string) => positions.find((position) => position.id === id),
    [positions],
  )

  const getPositionsBySymbol = useCallback(
    (symbol: string) => positions.filter((position) => position.symbol === symbol),
    [positions],
  )

  const getConcentration = useCallback(() => {
    // Base é a exposição bruta, não o patrimônio: concentração mede o peso de
    // um ativo entre as posições, e dividir pelo saldo total diluiria tudo.
    const exposures = positions.map((position) => ({
      symbol: position.symbol,
      value: position.currentPrice * position.quantity,
    }))

    const gross = exposures.reduce((sum, item) => sum + item.value, 0)

    if (gross === 0) return {}

    return exposures.reduce<Record<string, number>>((acc, item) => {
      acc[item.symbol] = (acc[item.symbol] ?? 0) + (item.value / gross) * 100
      return acc
    }, {})
  }, [positions])

  /** Executa a mutação, revalida o portfólio e traduz o erro para a UI. */
  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setIsMutating(true)
      setActionError(null)

      try {
        await action()
        await refetch()
        return true
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Operação não concluída.')
        return false
      } finally {
        setIsMutating(false)
      }
    },
    [refetch],
  )

  const openPosition = useCallback(
    (input: OpenPositionInput) =>
      run(() =>
        apiFetch('/api/v1/positions', {
          method: 'POST',
          body: JSON.stringify({ type: 'LONG', ...input }),
        }),
      ),
    [run],
  )

  const closePosition = useCallback(
    (id: string) => run(() => apiFetch(`/api/v1/positions/${id}`, { method: 'DELETE' })),
    [run],
  )

  const updatePosition = useCallback(
    (id: string, updates: Partial<Position>) =>
      run(() =>
        apiFetch(`/api/v1/positions/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }),
      ),
    [run],
  )

  return {
    portfolio: data,
    positions,
    isLoading,
    error,
    actionError,
    isMutating,
    refetch,
    getPositionById,
    getPositionsBySymbol,
    getConcentration,
    openPosition,
    closePosition,
    updatePosition,
    clearActionError: () => setActionError(null),
  }
}
