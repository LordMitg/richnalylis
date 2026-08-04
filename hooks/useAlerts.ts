'use client'

/**
 * ALERTAS
 *
 * Lê e escreve em `/api/v1/alerts`, protegido pela sessão do cofre. A versão
 * anterior montava a URL com um `userId` de localStorage que nunca existiu,
 * então o hook ficava permanentemente sem buscar nada.
 */

import { useCallback, useMemo, useState } from 'react'

import type { Alert, AlertEvent } from '@/lib/types'

import { apiFetch, useApiPolling, type ApiRequestError } from './useApi'

interface AlertsPayload {
  alerts: Alert[]
  events: AlertEvent[]
}

export type NewAlertInput = Pick<Alert, 'symbol' | 'type' | 'condition'> & {
  targetValue?: number
  isActive?: boolean
}

interface UseAlertsReturn {
  alerts: Alert[]
  alertEvents: AlertEvent[]
  isLoading: boolean
  error: ApiRequestError | undefined
  actionError: string | null
  refetch: () => Promise<AlertsPayload | undefined>
  createAlert: (alert: NewAlertInput) => Promise<boolean>
  updateAlert: (id: string, updates: Partial<Alert>) => Promise<boolean>
  deleteAlert: (id: string) => Promise<boolean>
  toggleAlertActive: (id: string, isActive: boolean) => Promise<boolean>
  markAlertEventAsRead: (id: string) => Promise<boolean>
  getAlertsBySymbol: (symbol: string) => Alert[]
  getUnreadAlertEvents: () => AlertEvent[]
  getAlertEventStats: () => {
    total: number
    unread: number
    byType: Record<string, number>
    bySymbol: Record<string, number>
  }
}

export function useAlerts(intervalMs = 15_000): UseAlertsReturn {
  const { data, error, isLoading, refetch } = useApiPolling<AlertsPayload>(
    '/api/v1/alerts',
    intervalMs,
  )

  const [actionError, setActionError] = useState<string | null>(null)

  const alerts = useMemo(() => data?.alerts ?? [], [data])
  const alertEvents = useMemo(() => data?.events ?? [], [data])

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setActionError(null)

      try {
        await action()
        await refetch()
        return true
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Operação não concluída.')
        return false
      }
    },
    [refetch],
  )

  const createAlert = useCallback(
    (alert: NewAlertInput) =>
      run(() => apiFetch('/api/v1/alerts', { method: 'POST', body: JSON.stringify(alert) })),
    [run],
  )

  const updateAlert = useCallback(
    (id: string, updates: Partial<Alert>) =>
      run(() =>
        apiFetch(`/api/v1/alerts/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }),
      ),
    [run],
  )

  const deleteAlert = useCallback(
    (id: string) => run(() => apiFetch(`/api/v1/alerts/${id}`, { method: 'DELETE' })),
    [run],
  )

  const toggleAlertActive = useCallback(
    (id: string, isActive: boolean) => updateAlert(id, { isActive }),
    [updateAlert],
  )

  const markAlertEventAsRead = useCallback(
    (id: string) =>
      run(() => apiFetch(`/api/v1/alerts/events/${id}/read`, { method: 'POST' })),
    [run],
  )

  const getAlertsBySymbol = useCallback(
    (symbol: string) => alerts.filter((alert) => alert.symbol === symbol),
    [alerts],
  )

  const getUnreadAlertEvents = useCallback(
    () => alertEvents.filter((event) => !event.read),
    [alertEvents],
  )

  const getAlertEventStats = useCallback(() => {
    const byType: Record<string, number> = {}
    const bySymbol: Record<string, number> = {}

    // O tipo vem do alerta que originou o disparo, não de uma heurística sobre
    // o texto da mensagem como antes.
    const typeById = new Map(alerts.map((alert) => [alert.id, alert.type]))

    for (const event of alertEvents) {
      const type = typeById.get(event.alertId) ?? 'OTHER'
      byType[type] = (byType[type] ?? 0) + 1
      bySymbol[event.symbol] = (bySymbol[event.symbol] ?? 0) + 1
    }

    return {
      total: alertEvents.length,
      unread: alertEvents.filter((event) => !event.read).length,
      byType,
      bySymbol,
    }
  }, [alerts, alertEvents])

  return {
    alerts,
    alertEvents,
    isLoading,
    error,
    actionError,
    refetch,
    createAlert,
    updateAlert,
    deleteAlert,
    toggleAlertActive,
    markAlertEventAsRead,
    getAlertsBySymbol,
    getUnreadAlertEvents,
    getAlertEventStats,
  }
}
