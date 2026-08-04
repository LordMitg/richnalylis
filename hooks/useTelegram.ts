'use client'

/**
 * INTEGRAÇÃO COM TELEGRAM
 *
 * Fala com `/api/v1/telegram/*`, que por sua vez fala com a API real do
 * Telegram. O token do bot vive só no servidor: este hook nunca o recebe de
 * volta, apenas `hasToken`.
 *
 * Toda ação devolve `{ ok, message }` em vez de lançar exceção, porque a tela
 * precisa mostrar o motivo exato da recusa vinda do Telegram ("chat not found",
 * "Unauthorized") e não um erro genérico.
 */

import { useCallback, useState } from 'react'

import { apiFetch, useApi } from './useApi'

export interface TelegramNotificationSettings {
  alerts: boolean
  signals: boolean
  positions: boolean
  dailyReport: boolean
  criticalAlerts: boolean
}

export interface TelegramSummary {
  isConnected: boolean
  hasToken: boolean
  chatId?: string
  botUsername?: string
  connectedAt?: string
  notificationSettings: TelegramNotificationSettings
}

export interface ActionResult {
  ok: boolean
  message?: string
}

const ENDPOINT = '/api/v1/telegram/config'

export function useTelegram() {
  const { data: config, error, isLoading, refetch } = useApi<TelegramSummary>(ENDPOINT)

  const [isSending, setIsSending] = useState(false)
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false)

  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      setBusy: (value: boolean) => void,
    ): Promise<ActionResult> => {
      setBusy(true)

      try {
        await action()
        await refetch()
        return { ok: true }
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Ação não concluída.',
        }
      } finally {
        setBusy(false)
      }
    },
    [refetch],
  )

  const connectTelegram = useCallback(
    (botToken: string, chatId: string) =>
      run(
        () =>
          apiFetch(ENDPOINT, {
            method: 'POST',
            body: JSON.stringify({ botToken, chatId }),
          }),
        setIsSending,
      ),
    [run],
  )

  const disconnectTelegram = useCallback(
    () => run(() => apiFetch(ENDPOINT, { method: 'DELETE' }), setIsSending),
    [run],
  )

  const updateSettings = useCallback(
    (settings: Partial<TelegramNotificationSettings>) =>
      run(
        () => apiFetch(ENDPOINT, { method: 'PUT', body: JSON.stringify(settings) }),
        setIsUpdatingSettings,
      ),
    [run],
  )

  const sendTestMessage = useCallback(
    () => run(() => apiFetch('/api/v1/telegram/test', { method: 'POST' }), setIsSending),
    [run],
  )

  return {
    config,
    isLoading,
    error,
    isConnected: config?.isConnected ?? false,
    botUsername: config?.botUsername,
    chatId: config?.chatId,
    notificationSettings: config?.notificationSettings,
    connectTelegram,
    disconnectTelegram,
    updateSettings,
    sendTestMessage,
    isSending,
    isUpdatingSettings,
    refetch,
  }
}
