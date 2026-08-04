'use client'

/**
 * LEITURA E ESCRITA DA POLÍTICA DE CAPITAL
 *
 * Um hook só, com todas as mutações, porque toda alteração de capital devolve o
 * retrato completo já recalculado pelo servidor. Isso é deliberado: se a interface
 * atualizasse só o campo alterado, os números derivados (limites, recomendação,
 * banca ativa) ficariam velhos na tela até o próximo refetch — e número velho de
 * risco é pior do que número ausente.
 */

import { useCallback, useState } from 'react'

import { apiFetch, useApi } from '@/hooks/useApi'
import type { CapitalOverview } from '@/lib/types'

export interface CapitalPolicyPatch {
  exposurePercentage?: number
  simulationStartingBalance?: number
  liveCapitalMode?: 'ONCHAIN' | 'MANUAL'
  liveDeclaredBalance?: number | null
  executionMode?: 'PAPER' | 'LIVE'
  tradingMode?: 'MANUAL' | 'AUTOMATIC'
}

export interface SimulationResetSummary {
  startingBalance: number
  clearedMarketPositions: number
  clearedPositions: number
  clearedTrades: number
  clearedDecisions: number
  resetAt: string
}

type PatchResponse = CapitalOverview & { startingBalanceApplied?: boolean }
type ActionResponse = CapitalOverview & { reset?: SimulationResetSummary; refreshed?: boolean }

export interface UseCapitalResult {
  data: CapitalOverview | undefined
  isLoading: boolean
  isValidating: boolean
  error: Error | undefined
  /** Mutação em andamento — usada para travar os controles. */
  isSaving: boolean
  /** Mensagem da última ação, para a tela não precisar inventar feedback. */
  feedback: { kind: 'success' | 'error'; message: string } | null
  clearFeedback: () => void
  savePolicy: (patch: CapitalPolicyPatch) => Promise<void>
  resetSimulation: () => Promise<void>
  refreshBalance: () => Promise<void>
  refetch: () => Promise<CapitalOverview | undefined>
}

export function useCapital(): UseCapitalResult {
  const { data, error, isLoading, isValidating, refetch } = useApi<CapitalOverview>(
    '/api/v1/capital',
    {
      // Saldo on-chain tem cache de 30s no servidor; 45s aqui evita pedir o que
      // ainda não mudou e mantém a tela viva sem marretar a rede.
      refreshInterval: 45_000,
    },
  )

  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState<UseCapitalResult['feedback']>(null)

  const clearFeedback = useCallback(() => setFeedback(null), [])

  const savePolicy = useCallback(
    async (patch: CapitalPolicyPatch) => {
      setIsSaving(true)
      setFeedback(null)

      try {
        const updated = await apiFetch<PatchResponse>('/api/v1/capital', {
          method: 'PATCH',
          body: JSON.stringify(patch),
        })

        await refetch()

        setFeedback({
          kind: 'success',
          message:
            patch.simulationStartingBalance !== undefined && !updated.startingBalanceApplied
              ? 'Salvo. A nova banca da simulação passa a valer no próximo reset, porque já ' +
                'existe histórico e mudar o caixa agora inventaria lucro que não aconteceu.'
              : 'Configuração aplicada. O motor já está usando estes limites.',
        })
      } catch (mutationError) {
        setFeedback({
          kind: 'error',
          message: (mutationError as Error).message || 'Não foi possível salvar.',
        })
      } finally {
        setIsSaving(false)
      }
    },
    [refetch],
  )

  const runAction = useCallback(
    async (action: 'reset-simulation' | 'refresh-balance') => {
      setIsSaving(true)
      setFeedback(null)

      try {
        const response = await apiFetch<ActionResponse>('/api/v1/capital', {
          method: 'POST',
          body: JSON.stringify({ action }),
        })

        await refetch()

        if (action === 'reset-simulation' && response.reset) {
          setFeedback({
            kind: 'success',
            message:
              `Simulação zerada: banca voltou a $${response.reset.startingBalance.toFixed(2)}, ` +
              `${response.reset.clearedMarketPositions} posição(ões) e ` +
              `${response.reset.clearedTrades} trade(s) removidos.`,
          })
        } else {
          setFeedback({ kind: 'success', message: 'Saldo relido da carteira.' })
        }
      } catch (mutationError) {
        setFeedback({
          kind: 'error',
          message: (mutationError as Error).message || 'A ação não foi concluída.',
        })
      } finally {
        setIsSaving(false)
      }
    },
    [refetch],
  )

  const resetSimulation = useCallback(() => runAction('reset-simulation'), [runAction])
  const refreshBalance = useCallback(() => runAction('refresh-balance'), [runAction])

  return {
    data,
    isLoading,
    isValidating,
    error,
    isSaving,
    feedback,
    clearFeedback,
    savePolicy,
    resetSimulation,
    refreshBalance,
    refetch,
  }
}
