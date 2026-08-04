import useSWR, { SWRConfiguration, SWRResponse } from 'swr';
import { useCallback, useRef } from 'react';
import { ApiResponse, ApiError } from '@/lib/types';

interface UseApiOptions extends SWRConfiguration {
  throwOnError?: boolean;
  shouldRetry?: boolean;
  retryCount?: number;
  retryDelay?: number;
}

interface UseApiResponse<T> extends Omit<SWRResponse<T, ApiError>, 'mutate'> {
  error: ApiError | undefined;
  mutate: (
    data?: T | Promise<T | undefined> | ((currentData?: T) => T | Promise<T | undefined>),
    shouldRevalidate?: boolean
  ) => Promise<T | undefined>;
}

// Instância global de requisições em andamento para evitar duplicação
const requestCache = new Map<string, Promise<unknown>>();

const fetcher = async <T = unknown>(
  url: string,
  throwOnError?: boolean
): Promise<T> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  const data: ApiResponse<T> = await response.json();

  if (!response.ok) {
    const error: ApiError = {
      code: data.error?.code || 'UNKNOWN_ERROR',
      message: data.error?.message || 'Uma erro desconhecido ocorreu',
      statusCode: response.status,
      details: data.error?.details,
      timestamp: new Date().toISOString(),
    };

    if (throwOnError) {
      throw error;
    }
  }

  if (!data.success) {
    const error: ApiError = {
      code: data.error?.code || 'API_ERROR',
      message: data.error?.message || 'Erro na resposta da API',
      statusCode: response.status,
      details: data.error?.details,
      timestamp: new Date().toISOString(),
    };

    if (throwOnError) {
      throw error;
    }
  }

  return data.data as T;
};

export function useApi<T = unknown>(
  url: string | null,
  options: UseApiOptions = {}
): UseApiResponse<T> {
  const { throwOnError = false, shouldRetry = true, retryCount = 3, retryDelay = 1000, ...swrConfig } = options;

  const retryCountRef = useRef(0);

  const swrOptions: SWRConfiguration = {
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    revalidateIfStale: true,
    dedupingInterval: 60000, // 1 minuto
    focusThrottleInterval: 300000, // 5 minutos
    errorRetryCount: shouldRetry ? retryCount : 0,
    errorRetryInterval: retryDelay,
    ...swrConfig,
  };

  const { data, error, isLoading, isValidating, mutate } = useSWR<T, ApiError>(
    url,
    url ? () => fetcher<T>(url, throwOnError) : null,
    swrOptions
  );

  const enhancedMutate = useCallback(
    async (
      data?: T | Promise<T | undefined> | ((currentData?: T) => T | Promise<T | undefined>),
      shouldRevalidate = true
    ) => {
      return mutate(data, shouldRevalidate);
    },
    [mutate]
  );

  return {
    data,
    error,
    isLoading,
    isValidating,
    mutate: enhancedMutate,
  };
}

// Hook para cache de múltiplas requisições
export function useApiMultiple<T = unknown>(
  urls: (string | null)[],
  options: UseApiOptions = {}
): UseApiResponse<T>[] {
  return urls.map((url) => useApi<T>(url, options));
}

// Hook para polling com intervalo customizável
export function useApiPolling<T = unknown>(
  url: string | null,
  interval: number = 5000,
  options: UseApiOptions = {}
): UseApiResponse<T> {
  const pollingInterval = typeof window !== 'undefined' ? interval : null;

  return useApi<T>(url, {
    ...options,
    refreshInterval: pollingInterval,
    revalidateOnFocus: false,
  });
}

// ============================================================================
// BACKEND-SPECIFIC HOOKS
// ============================================================================

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// Portfolio
export function usePortfolio(userId: string | null, options?: UseApiOptions) {
  return useApi<any>(
    userId ? `${API_BASE_URL}/api/v1/portfolio?user_id=${userId}` : null,
    { ...options, refreshInterval: 3000 }
  );
}

export function usePositions(userId: string | null, options?: UseApiOptions) {
  return useApi<any>(
    userId ? `${API_BASE_URL}/api/v1/portfolio?user_id=${userId}` : null,
    { ...options, refreshInterval: 3000 }
  );
}

// ML Predictions
export function usePredictions(symbol: string | null, options?: UseApiOptions) {
  return useApi<any>(
    symbol ? `${API_BASE_URL}/api/v1/ml/predictions?symbol=${symbol}` : null,
    { ...options, refreshInterval: 30000 }
  );
}

// Market Data
export function useMarketData(symbol: string | null, options?: UseApiOptions) {
  return useApi<any>(
    symbol ? `${API_BASE_URL}/api/v1/market/data/${symbol}` : null,
    { ...options, refreshInterval: 5000 }
  );
}

export function useMarketScan(options?: UseApiOptions) {
  return useApi<any>(
    `${API_BASE_URL}/api/v1/market/scan`,
    { ...options, refreshInterval: 30000 }
  );
}

export function useAnomalies(options?: UseApiOptions) {
  return useApi<any>(
    `${API_BASE_URL}/api/v1/market/anomalies`,
    { ...options, refreshInterval: 60000 }
  );
}

// Risk Analysis
export function useRiskAnalysis(userId: string | null, options?: UseApiOptions) {
  return useApi<any>(
    userId ? `${API_BASE_URL}/api/v1/portfolio?user_id=${userId}` : null,
    { ...options, refreshInterval: 60000 }
  );
}

// Health Check
export function useHealthCheck(options?: UseApiOptions) {
  return useApi<any>(
    `${API_BASE_URL}/api/health`,
    { ...options, revalidateOnFocus: true, errorRetryCount: 1 }
  );
}
