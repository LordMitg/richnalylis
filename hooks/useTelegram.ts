import { useCallback, useState, useEffect } from 'react';
import { TelegramConfig, TelegramNotificationSettings } from '@/lib/types';
import { useApi } from './useApi';
import { usePostMutation, usePutMutation, useDeleteMutation } from './useApiMutation';

interface UseTelegramReturn {
  config: TelegramConfig | undefined;
  isLoading: boolean;
  error: unknown;
  isConnected: boolean;
  connectTelegram: (botToken: string) => Promise<void>;
  disconnectTelegram: () => Promise<void>;
  updateSettings: (settings: Partial<TelegramNotificationSettings>) => Promise<void>;
  sendTestMessage: () => Promise<void>;
  getChatId: () => string | undefined;
  isSending: boolean;
  isUpdatingSettings: boolean;
}

export function useTelegram(): UseTelegramReturn {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') : null;
  const [isSending, setIsSending] = useState(false);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);

  // Fetch config
  const { data: config, error, isLoading, mutate: refetchConfig } = useApi<TelegramConfig>(
    userId && token ? `/api/telegram/config/${userId}` : null,
    {
      revalidateOnFocus: false,
    }
  );

  // Connect mutation
  const { mutate: connectMutation } = usePostMutation<{ config: TelegramConfig; authUrl: string }>({
    throwOnError: false,
  });

  // Disconnect mutation
  const { mutate: disconnectMutation } = useDeleteMutation<void>({
    throwOnError: false,
  });

  // Update settings mutation
  const { mutate: updateSettingsMutation } = usePutMutation<void, Partial<TelegramNotificationSettings>>({
    throwOnError: false,
  });

  // Send test message mutation
  const { mutate: testMessageMutation } = usePostMutation<{ success: boolean; message: string }>({
    throwOnError: false,
  });

  // Conectar Telegram
  const connectTelegram = useCallback(
    async (botToken: string) => {
      try {
        setIsSending(true);
        const result = await connectMutation('/api/telegram/connect', { botToken });

        if (result) {
          // Abrir URL de autenticação em nova aba
          if (result.authUrl) {
            window.open(result.authUrl, '_blank', 'width=500,height=600');
          }

          // Atualizar config após conexão
          setTimeout(() => {
            refetchConfig();
          }, 2000);
        }
      } finally {
        setIsSending(false);
      }
    },
    [connectMutation, refetchConfig]
  );

  // Desconectar Telegram
  const disconnectTelegram = useCallback(
    async () => {
      try {
        setIsSending(true);
        await disconnectMutation(`/api/telegram/disconnect/${userId}`);
        await refetchConfig();
      } finally {
        setIsSending(false);
      }
    },
    [disconnectMutation, refetchConfig, userId]
  );

  // Atualizar configurações de notificação
  const updateSettings = useCallback(
    async (settings: Partial<TelegramNotificationSettings>) => {
      try {
        setIsUpdatingSettings(true);
        await updateSettingsMutation(`/api/telegram/settings/${userId}`, settings);
        await refetchConfig();
      } finally {
        setIsUpdatingSettings(false);
      }
    },
    [updateSettingsMutation, refetchConfig, userId]
  );

  // Enviar mensagem de teste
  const sendTestMessage = useCallback(
    async () => {
      try {
        setIsSending(true);
        await testMessageMutation('/api/telegram/test-message', {});
      } finally {
        setIsSending(false);
      }
    },
    [testMessageMutation]
  );

  // Obter chat ID
  const getChatId = useCallback(() => {
    return config?.chatId;
  }, [config]);

  return {
    config,
    isLoading,
    error,
    isConnected: config?.isConnected || false,
    connectTelegram,
    disconnectTelegram,
    updateSettings,
    sendTestMessage,
    getChatId,
    isSending,
    isUpdatingSettings,
  };
}
