/**
 * CONFIGURAÇÃO CENTRALIZADA DE API
 * Todos os endpoints e configurações de requisições
 */

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// ============================================================================
// ENDPOINTS DE AUTENTICAÇÃO
// ============================================================================

export const AUTH_ENDPOINTS = {
  LOGIN: '/api/auth/login',
  REGISTER: '/api/auth/register',
  LOGOUT: '/api/auth/logout',
  REFRESH: '/api/auth/refresh',
  VERIFY: '/api/auth/verify',
  CHANGE_PASSWORD: '/api/auth/change-password',
} as const;

// ============================================================================
// ENDPOINTS DE PORTFÓLIO
// ============================================================================

export const PORTFOLIO_ENDPOINTS = {
  GET: (userId: string) => `/api/portfolio/${userId}`,
  GET_POSITIONS: (userId: string) => `/api/portfolio/${userId}/positions`,
  CREATE_POSITION: '/api/portfolio/positions',
  UPDATE_POSITION: (positionId: string) => `/api/portfolio/positions/${positionId}`,
  CLOSE_POSITION: (positionId: string) => `/api/portfolio/positions/${positionId}`,
  GET_ANALYTICS: (userId: string) => `/api/portfolio/${userId}/analytics`,
} as const;

// ============================================================================
// ENDPOINTS DE ALERTAS
// ============================================================================

export const ALERTS_ENDPOINTS = {
  GET_ALL: (userId: string) => `/api/alerts/${userId}`,
  CREATE: '/api/alerts',
  UPDATE: (alertId: string) => `/api/alerts/${alertId}`,
  DELETE: (alertId: string) => `/api/alerts/${alertId}`,
  GET_EVENTS: (userId: string) => `/api/alerts/${userId}/events`,
  MARK_AS_READ: (eventId: string) => `/api/alerts/events/${eventId}/read`,
} as const;

// ============================================================================
// ENDPOINTS DE SINAIS
// ============================================================================

export const SIGNALS_ENDPOINTS = {
  GET_ALL: '/api/signals',
  GET_BY_SYMBOL: (symbol: string) => `/api/signals/${symbol}`,
  GET_TRENDING: '/api/signals/trending',
  SUBSCRIBE: '/api/signals/subscribe',
  UNSUBSCRIBE: '/api/signals/unsubscribe',
} as const;

// ============================================================================
// ENDPOINTS DE TRADES/HISTÓRICO
// ============================================================================

export const TRADES_ENDPOINTS = {
  GET_ALL: '/api/trades',
  GET_BY_ID: (tradeId: string) => `/api/trades/${tradeId}`,
  CREATE: '/api/trades',
  UPDATE: (tradeId: string) => `/api/trades/${tradeId}`,
  DELETE: (tradeId: string) => `/api/trades/${tradeId}`,
  CLOSE: (tradeId: string) => `/api/trades/${tradeId}/close`,
} as const;

// ============================================================================
// ENDPOINTS DE ANÁLISE DE RISCO
// ============================================================================

export const RISK_ENDPOINTS = {
  GET_ANALYSIS: (userId: string) => `/api/risk/${userId}`,
  GET_RECOMMENDATIONS: (userId: string) => `/api/risk/${userId}/recommendations`,
  GET_METRICS: (userId: string) => `/api/risk/${userId}/metrics`,
} as const;

// ============================================================================
// ENDPOINTS DE TELEGRAM
// ============================================================================

export const TELEGRAM_ENDPOINTS = {
  GET_CONFIG: (userId: string) => `/api/telegram/config/${userId}`,
  CONNECT: '/api/telegram/connect',
  DISCONNECT: (userId: string) => `/api/telegram/disconnect/${userId}`,
  UPDATE_SETTINGS: (userId: string) => `/api/telegram/settings/${userId}`,
  TEST_MESSAGE: '/api/telegram/test-message',
} as const;

// ============================================================================
// ENDPOINTS DE USUÁRIO
// ============================================================================

export const USER_ENDPOINTS = {
  GET_PROFILE: (userId: string) => `/api/users/${userId}`,
  UPDATE_PROFILE: (userId: string) => `/api/users/${userId}`,
  GET_SETTINGS: (userId: string) => `/api/users/${userId}/settings`,
  UPDATE_SETTINGS: (userId: string) => `/api/users/${userId}/settings`,
} as const;

// ============================================================================
// TIMEOUTS E RETRIES
// ============================================================================

export const API_CONFIG = {
  TIMEOUT: 30000, // 30 segundos
  RETRY_COUNT: 3,
  RETRY_DELAY: 1000, // 1 segundo
  POLLING_INTERVAL_PORTFOLIO: 3000, // 3 segundos
  POLLING_INTERVAL_ALERTS: 10000, // 10 segundos
  POLLING_INTERVAL_SIGNALS: 30000, // 30 segundos
  DEDUP_INTERVAL: 60000, // 1 minuto - evita requisições duplicadas
} as const;

// ============================================================================
// HEADERS PADRÃO
// ============================================================================

export function getDefaultHeaders(token?: string): HeadersInit {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'User-Agent': 'TradingTerminal/1.0',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

// ============================================================================
// ERROR CODES
// ============================================================================

export const ERROR_CODES = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT',
  RATE_LIMITED: 'RATE_LIMITED',
} as const;

// ============================================================================
// ERROR MESSAGES
// ============================================================================

export const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: 'Não autenticado. Faça login novamente.',
  FORBIDDEN: 'Você não tem permissão para acessar este recurso.',
  NOT_FOUND: 'Recurso não encontrado.',
  VALIDATION_ERROR: 'Dados inválidos. Verifique os campos.',
  INTERNAL_ERROR: 'Erro interno do servidor. Tente novamente mais tarde.',
  NETWORK_ERROR: 'Erro de conexão. Verifique sua internet.',
  TIMEOUT: 'Requisição expirou. Tente novamente.',
  RATE_LIMITED: 'Muitas requisições. Aguarde um pouco.',
};

// ============================================================================
// HTTP STATUS CODES
// ============================================================================

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

// ============================================================================
// CACHE KEYS
// ============================================================================

export const CACHE_KEYS = {
  PORTFOLIO: 'portfolio',
  POSITIONS: 'positions',
  ALERTS: 'alerts',
  SIGNALS: 'signals',
  TRADES: 'trades',
  RISK_ANALYSIS: 'riskAnalysis',
  USER_SETTINGS: 'userSettings',
} as const;
