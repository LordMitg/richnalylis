import { API_BASE_URL, API_CONFIG, getDefaultHeaders, ERROR_CODES, ERROR_MESSAGES, HTTP_STATUS } from './api-config';
import type { ApiResponse, ApiError } from './types';

// ============================================================================
// ERROR HANDLING
// ============================================================================

export class ApiClientError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number,
    public details?: Record<string, string | string[]>
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

// ============================================================================
// REQUEST BUILDER & EXECUTOR
// ============================================================================

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: HeadersInit;
  body?: Record<string, unknown> | string;
  token?: string;
  timeout?: number;
  retries?: number;
}

async function executeRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const {
    method = 'GET',
    headers: customHeaders,
    body,
    token,
    timeout = API_CONFIG.TIMEOUT,
    retries = API_CONFIG.RETRY_COUNT,
  } = options;

  const url = `${API_BASE_URL}${endpoint}`;
  const headers = { ...getDefaultHeaders(token), ...customHeaders };

  console.log(`[v0] API call starting: ${method} ${endpoint}`);

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'include',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Handle response based on status code
      if (!response.ok) {
        let errorData: Partial<ApiError> = {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
          statusCode: response.status,
        };

        try {
          const contentType = response.headers.get('content-type');
          if (contentType?.includes('application/json')) {
            const json = await response.json();
            if (json.error) {
              errorData = { ...errorData, ...json.error };
            }
          }
        } catch {
          // JSON parse error - use default error
        }

        throw new ApiClientError(
          errorData.code || ERROR_CODES.INTERNAL_ERROR,
          errorData.message || `HTTP ${response.status}`,
          response.status,
          errorData.details
        );
      }

      const contentType = response.headers.get('content-type');
      let data: ApiResponse<T>;

      if (contentType?.includes('application/json')) {
        data = await response.json();
      } else {
        data = {
          success: true,
          data: null as T,
          timestamp: new Date().toISOString(),
          requestId: 'unknown',
        };
      }

      console.log(`[v0] API call successful: ${method} ${endpoint}`, { success: data.success });
      return data;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (error instanceof ApiClientError) {
        // Don't retry on client errors (4xx)
        if (error.statusCode >= 400 && error.statusCode < 500) {
          throw error;
        }
      }

      if (error instanceof Error && error.name === 'AbortError') {
        throw new ApiClientError(
          ERROR_CODES.TIMEOUT,
          ERROR_MESSAGES[ERROR_CODES.TIMEOUT],
          HTTP_STATUS.INTERNAL_SERVER_ERROR
        );
      }

      console.log(`[v0] API call attempt ${attempt + 1} failed`, { error: lastError.message });

      // Retry on server errors and network errors
      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, API_CONFIG.RETRY_DELAY * (attempt + 1)));
      }
    }
  }

  // All retries exhausted
  if (lastError instanceof ApiClientError) {
    throw lastError;
  }

  throw new ApiClientError(
    ERROR_CODES.NETWORK_ERROR,
    ERROR_MESSAGES[ERROR_CODES.NETWORK_ERROR],
    HTTP_STATUS.INTERNAL_SERVER_ERROR
  );
}

// ============================================================================
// API CLIENT METHODS
// ============================================================================

export const apiClient = {
  // Authentication
  async login(email: string, password: string) {
    const response = await executeRequest<{
      user: { id: string; email: string; name: string; createdAt: string; updatedAt: string };
      tokens: { accessToken: string; refreshToken: string; expiresIn: number };
    }>('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    return response;
  },

  async register(email: string, password: string, name: string) {
    const response = await executeRequest<{
      user: { id: string; email: string; name: string; createdAt: string; updatedAt: string };
      tokens: { accessToken: string; refreshToken: string; expiresIn: number };
    }>('/api/v1/auth/register', {
      method: 'POST',
      body: { email, password, name },
    });
    return response;
  },

  async logout(token: string) {
    const response = await executeRequest<null>('/api/v1/auth/logout', {
      method: 'POST',
      token,
    });
    return response;
  },

  async refreshTokens(refreshToken: string) {
    const response = await executeRequest<{
      tokens: { accessToken: string; refreshToken: string; expiresIn: number };
    }>('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    });
    return response;
  },

  // Portfolio
  async getPortfolio(userId: string, token: string) {
    const response = await executeRequest<any>(`/api/v1/portfolio?user_id=${userId}`, {
      token,
    });
    return response;
  },

  async getPositions(userId: string, token: string) {
    const response = await executeRequest<any>(`/api/v1/portfolio?user_id=${userId}`, {
      token,
    });
    return response;
  },

  async createPosition(data: any, token: string) {
    const response = await executeRequest<any>('/api/v1/trading/orders', {
      method: 'POST',
      body: data,
      token,
    });
    return response;
  },

  async updatePosition(positionId: string, data: any, token: string) {
    const response = await executeRequest<any>(`/api/v1/trading/orders/${positionId}`, {
      method: 'PATCH',
      body: data,
      token,
    });
    return response;
  },

  async closePosition(positionId: string, token: string) {
    const response = await executeRequest<any>(`/api/v1/trading/orders/${positionId}`, {
      method: 'DELETE',
      token,
    });
    return response;
  },

  // ML Predictions
  async getPredictions(symbol: string, token: string) {
    const response = await executeRequest<any>(`/api/v1/ml/predictions?symbol=${symbol}`, {
      token,
    });
    return response;
  },

  async predict(data: any, token: string) {
    const response = await executeRequest<any>('/api/v1/ml/predict', {
      method: 'POST',
      body: data,
      token,
    });
    return response;
  },

  // Market Data
  async getMarketData(symbol: string, token: string) {
    const response = await executeRequest<any>(`/api/v1/market/data/${symbol}`, {
      token,
    });
    return response;
  },

  async scanMarket(token: string) {
    const response = await executeRequest<any>('/api/v1/market/scan', {
      token,
    });
    return response;
  },

  async getAnomalies(token: string) {
    const response = await executeRequest<any>('/api/v1/market/anomalies', {
      token,
    });
    return response;
  },

  // Risk Management
  async getRiskAnalysis(userId: string, token: string) {
    const response = await executeRequest<any>(`/api/v1/portfolio?user_id=${userId}`, {
      token,
    });
    return response;
  },

  // Backtesting
  async runBacktest(data: any, token: string) {
    const response = await executeRequest<any>('/api/v1/backtest/run', {
      method: 'POST',
      body: data,
      token,
    });
    return response;
  },

  async getBacktestResults(backtestId: string, token: string) {
    const response = await executeRequest<any>(`/api/v1/backtest/${backtestId}/results`, {
      token,
    });
    return response;
  },

  // Health Check
  async healthCheck() {
    const response = await executeRequest<any>('/api/health', {
      timeout: 5000,
      retries: 1,
    });
    return response;
  },
};

// ============================================================================
// FETCH UTILITIES FOR SWR
// ============================================================================

export function createFetcher(token?: string) {
  return async (url: string) => {
    try {
      const response = await executeRequest<any>(url, { token });
      if (!response.success) {
        throw new Error(response.error?.message || 'API Error');
      }
      return response.data;
    } catch (error) {
      console.log('[v0] Error occurred in function:', error);
      throw error;
    }
  };
}

// ============================================================================
// ERROR UTILITIES
// ============================================================================

export function handleApiError(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message || ERROR_MESSAGES[error.code] || 'Erro desconhecido';
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Erro desconhecido ao processar requisição';
}

export function isApiError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError;
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.code === ERROR_CODES.NETWORK_ERROR || error.code === ERROR_CODES.TIMEOUT;
  }
  return false;
}

export function isUnauthorizedError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.statusCode === HTTP_STATUS.UNAUTHORIZED;
  }
  return false;
}
