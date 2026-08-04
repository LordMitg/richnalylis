import { useCallback, useMemo, useState, useEffect } from 'react';
import { Alert, AlertEvent } from '@/lib/types';
import { useApiPolling } from './useApi';
import { useApiMutation, usePostMutation, usePutMutation, useDeleteMutation } from './useApiMutation';

interface UseAlertsReturn {
  alerts: Alert[];
  alertEvents: AlertEvent[];
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
  createAlert: (alert: Omit<Alert, 'id' | 'createdAt' | 'triggerCount'>) => Promise<Alert>;
  updateAlert: (id: string, updates: Partial<Alert>) => Promise<Alert>;
  deleteAlert: (id: string) => Promise<void>;
  toggleAlertActive: (id: string, isActive: boolean) => Promise<Alert>;
  getAlertsBySymbol: (symbol: string) => Alert[];
  getUnreadAlertEvents: () => AlertEvent[];
  markAlertEventAsRead: (id: string) => Promise<void>;
  dismissAlert: (id: string) => Promise<void>;
  getAlertEventStats: () => {
    total: number;
    unread: number;
    byType: Record<string, number>;
    bySymbol: Record<string, number>;
  };
}

export function useAlerts(): UseAlertsReturn {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') : null;

  // Fetch alerts com polling a cada 10 segundos
  const { data: alertsResponse, error: alertsError, isLoading, mutate: refetchAlerts } = useApiPolling<{
    alerts: Alert[];
    events: AlertEvent[];
  }>(userId && token ? `/api/alerts/${userId}` : null, 10000, {
    revalidateOnFocus: false,
  });

  const alerts = useMemo(() => {
    return alertsResponse?.alerts || [];
  }, [alertsResponse]);

  const alertEvents = useMemo(() => {
    return alertsResponse?.events || [];
  }, [alertsResponse]);

  // Mutations
  const { mutate: createAlertMutation } = usePostMutation<Alert>({
    throwOnError: false,
  });

  const { mutate: updateAlertMutation } = usePutMutation<Alert, Partial<Alert>>({
    throwOnError: false,
  });

  const { mutate: deleteAlertMutation } = useDeleteMutation<void>({
    throwOnError: false,
  });

  const { mutate: markAsReadMutation } = usePutMutation<void>({
    throwOnError: false,
  });

  // Criar alerta
  const createAlert = useCallback(
    async (alert: Omit<Alert, 'id' | 'createdAt' | 'triggerCount'>) => {
      const result = await createAlertMutation('/api/alerts', {
        ...alert,
        userId,
      });

      if (result) {
        await refetchAlerts();
      }

      return result;
    },
    [createAlertMutation, refetchAlerts, userId]
  );

  // Atualizar alerta
  const updateAlert = useCallback(
    async (id: string, updates: Partial<Alert>) => {
      const result = await updateAlertMutation(`/api/alerts/${id}`, updates);

      if (result) {
        await refetchAlerts();
      }

      return result;
    },
    [updateAlertMutation, refetchAlerts]
  );

  // Deletar alerta
  const deleteAlert = useCallback(
    async (id: string) => {
      await deleteAlertMutation(`/api/alerts/${id}`);
      await refetchAlerts();
    },
    [deleteAlertMutation, refetchAlerts]
  );

  // Toggle alerta ativo/inativo
  const toggleAlertActive = useCallback(
    async (id: string, isActive: boolean) => {
      return updateAlert(id, { isActive });
    },
    [updateAlert]
  );

  // Obter alertas por símbolo
  const getAlertsBySymbol = useCallback(
    (symbol: string) => {
      return alerts.filter((a) => a.symbol === symbol);
    },
    [alerts]
  );

  // Obter eventos não lidos
  const getUnreadAlertEvents = useCallback(() => {
    return alertEvents.filter((e) => !e.read);
  }, [alertEvents]);

  // Marcar evento como lido
  const markAlertEventAsRead = useCallback(
    async (id: string) => {
      await markAsReadMutation(`/api/alerts/events/${id}/read`);
      await refetchAlerts();
    },
    [markAsReadMutation, refetchAlerts]
  );

  // Dismiss alerta (equivalente a delete)
  const dismissAlert = useCallback(
    async (id: string) => {
      await deleteAlert(id);
    },
    [deleteAlert]
  );

  // Estatísticas de eventos
  const getAlertEventStats = useCallback(() => {
    const stats = {
      total: alertEvents.length,
      unread: getUnreadAlertEvents().length,
      byType: {} as Record<string, number>,
      bySymbol: {} as Record<string, number>,
    };

    alertEvents.forEach((event) => {
      // Contar por tipo (extraído do message)
      const type = event.message.includes('preço') ? 'PRICE' : 'OTHER';
      stats.byType[type] = (stats.byType[type] || 0) + 1;

      // Contar por símbolo
      stats.bySymbol[event.symbol] = (stats.bySymbol[event.symbol] || 0) + 1;
    });

    return stats;
  }, [alertEvents, getUnreadAlertEvents]);

  return {
    alerts,
    alertEvents,
    isLoading,
    error: alertsError,
    refetch: () => refetchAlerts(),
    createAlert,
    updateAlert,
    deleteAlert,
    toggleAlertActive,
    getAlertsBySymbol,
    getUnreadAlertEvents,
    markAlertEventAsRead,
    dismissAlert,
    getAlertEventStats,
  };
}
