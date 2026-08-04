import { useState, useCallback } from 'react';
import { ApiResponse, ApiError } from '@/lib/types';

interface MutationOptions<T> {
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  onSuccess?: (data: T) => void | Promise<void>;
  onError?: (error: ApiError) => void | Promise<void>;
  onSettled?: () => void | Promise<void>;
  throwOnError?: boolean;
  headers?: Record<string, string>;
}

interface UseApiMutationState<T> {
  data: T | null;
  error: ApiError | null;
  isLoading: boolean;
  isError: boolean;
  isSuccess: boolean;
}

interface UseApiMutationReturn<T, V = unknown> extends UseApiMutationState<T> {
  mutate: (url: string, variables?: V, overrideOptions?: Partial<MutationOptions<T>>) => Promise<T>;
  reset: () => void;
}

export function useApiMutation<T = unknown, V = unknown>(
  defaultOptions: MutationOptions<T> = { method: 'POST' }
): UseApiMutationReturn<T, V> {
  const [state, setState] = useState<UseApiMutationState<T>>({
    data: null,
    error: null,
    isLoading: false,
    isError: false,
    isSuccess: false,
  });

  const mutate = useCallback(
    async (
      url: string,
      variables?: V,
      overrideOptions: Partial<MutationOptions<T>> = {}
    ): Promise<T> => {
      setState({
        data: null,
        error: null,
        isLoading: true,
        isError: false,
        isSuccess: false,
      });

      const options: MutationOptions<T> = {
        ...defaultOptions,
        ...overrideOptions,
      };

      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

        const headers: HeadersInit = {
          'Content-Type': 'application/json',
          ...options.headers,
        };

        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const response = await fetch(url, {
          method: options.method,
          headers,
          body: variables ? JSON.stringify(variables) : undefined,
          credentials: 'include',
        });

        const responseData: ApiResponse<T> = await response.json();

        if (!response.ok) {
          const error: ApiError = {
            code: responseData.error?.code || 'MUTATION_ERROR',
            message: responseData.error?.message || 'Erro ao processar a requisição',
            statusCode: response.status,
            details: responseData.error?.details,
            timestamp: new Date().toISOString(),
          };

          setState({
            data: null,
            error,
            isLoading: false,
            isError: true,
            isSuccess: false,
          });

          if (options.onError) {
            await options.onError(error);
          }

          if (options.throwOnError) {
            throw error;
          }

          return null as unknown as T;
        }

        if (!responseData.success) {
          const error: ApiError = {
            code: responseData.error?.code || 'API_ERROR',
            message: responseData.error?.message || 'Erro na resposta da API',
            statusCode: response.status,
            details: responseData.error?.details,
            timestamp: new Date().toISOString(),
          };

          setState({
            data: null,
            error,
            isLoading: false,
            isError: true,
            isSuccess: false,
          });

          if (options.onError) {
            await options.onError(error);
          }

          if (options.throwOnError) {
            throw error;
          }

          return null as unknown as T;
        }

        const data = responseData.data as T;

        setState({
          data,
          error: null,
          isLoading: false,
          isError: false,
          isSuccess: true,
        });

        if (options.onSuccess) {
          await options.onSuccess(data);
        }

        return data;
      } catch (err) {
        const error: ApiError =
          err instanceof Error
            ? {
                code: 'NETWORK_ERROR',
                message: err.message,
                statusCode: 0,
                timestamp: new Date().toISOString(),
              }
            : {
                code: 'UNKNOWN_ERROR',
                message: 'Um erro desconhecido ocorreu',
                statusCode: 0,
                timestamp: new Date().toISOString(),
              };

        setState({
          data: null,
          error,
          isLoading: false,
          isError: true,
          isSuccess: false,
        });

        if (options.onError) {
          await options.onError(error);
        }

        if (options.throwOnError) {
          throw error;
        }

        return null as unknown as T;
      } finally {
        if (defaultOptions.onSettled) {
          await defaultOptions.onSettled();
        }
      }
    },
    [defaultOptions]
  );

  const reset = useCallback(() => {
    setState({
      data: null,
      error: null,
      isLoading: false,
      isError: false,
      isSuccess: false,
    });
  }, []);

  return {
    ...state,
    mutate,
    reset,
  };
}

// Hook especializado para POST
export function usePostMutation<T = unknown, V = unknown>(
  options?: Partial<MutationOptions<T>>
): UseApiMutationReturn<T, V> {
  return useApiMutation<T, V>({
    method: 'POST',
    ...options,
  });
}

// Hook especializado para PUT
export function usePutMutation<T = unknown, V = unknown>(
  options?: Partial<MutationOptions<T>>
): UseApiMutationReturn<T, V> {
  return useApiMutation<T, V>({
    method: 'PUT',
    ...options,
  });
}

// Hook especializado para DELETE
export function useDeleteMutation<T = unknown, V = unknown>(
  options?: Partial<MutationOptions<T>>
): UseApiMutationReturn<T, V> {
  return useApiMutation<T, V>({
    method: 'DELETE',
    ...options,
  });
}

// Hook especializado para PATCH
export function usePatchMutation<T = unknown, V = unknown>(
  options?: Partial<MutationOptions<T>>
): UseApiMutationReturn<T, V> {
  return useApiMutation<T, V>({
    method: 'PATCH',
    ...options,
  });
}
