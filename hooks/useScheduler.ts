'use client'

/**
 * SUPERVISÃO DO LAÇO AUTÔNOMO
 *
 * Lê `/api/v1/scheduler` de 15 em 15 segundos. Intervalo curto de propósito, ao
 * contrário do resto do app: a resposta é um objeto pequeno vindo da memória do
 * processo, sem rede externa nem leitura de livro, e o valor da informação é
 * justamente ser recente — "o último ciclo foi há 20 segundos" tranquiliza, "há 20
 * segundos, medido há 2 minutos" não diz nada.
 */

import { useCallback, useState } from 'react'

import { apiFetch, useApi } from '@/hooks/useApi'
import type { CycleLogEntry, SchedulerStatus } from '@/lib/types'

type ActionResponse = SchedulerStatus & { cycle?: CycleLogEntry }

export interface UseSchedulerResult {
  data: SchedulerStatus | undefined
  isLoading: boolean
  error: Error | undefined
  isBusy: boolean
  feedback: { kind: 'success' | 'error'; message: string } | null
  start: () => Promise<void>
  stop: () => Promise<void>
  runNow: () => Promise<void>
}

export function useScheduler(): UseSchedulerResult {
  const { data, error, isLoading, refetch } = useApi<SchedulerStatus>('/api/v1/scheduler', {
    refreshInterval: 15_000,
  })

  const [isBusy, setIsBusy] = useState(false)
  const [feedback, setFeedback] = useState<UseSchedulerResult['feedback']>(null)

  const send = useCallback(
    async (action: 'start' | 'stop' | 'run-now') => {
      setIsBusy(true)
      setFeedback(null)

      try {
        const response = await apiFetch<ActionResponse>('/api/v1/scheduler', {
          method: 'POST',
          body: JSON.stringify({ action }),
        })

        await refetch()

        if (action === 'run-now' && response.cycle) {
          const cycle = response.cycle

          setFeedback(
            cycle.error
              ? { kind: 'error', message: `O ciclo falhou: ${cycle.error}` }
              : {
                  kind: 'success',
                  message:
                    `Ciclo concluído em ${(cycle.durationMs / 1000).toFixed(1)}s: ` +
                    `${cycle.settled} liquidada(s), ${cycle.executed} aberta(s), ` +
                    `${cycle.opportunities} oportunidade(s) na varredura.`,
                },
          )
        } else {
          setFeedback({
            kind: 'success',
            message: action === 'start' ? 'Laço armado.' : 'Laço desarmado.',
          })
        }
      } catch (mutationError) {
        setFeedback({
          kind: 'error',
          message: (mutationError as Error).message || 'A ação não foi concluída.',
        })
      } finally {
        setIsBusy(false)
      }
    },
    [refetch],
  )

  return {
    data,
    isLoading,
    error,
    isBusy,
    feedback,
    start: useCallback(() => send('start'), [send]),
    stop: useCallback(() => send('stop'), [send]),
    runNow: useCallback(() => send('run-now'), [send]),
  }
}
