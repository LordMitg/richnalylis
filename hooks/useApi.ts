'use client'

/**
 * CAMADA DE LEITURA DO CLIENTE
 *
 * Todas as chamadas vão para os Route Handlers deste mesmo app (`/api/v1/...`),
 * nunca para um host externo. Três consequências práticas:
 *
 *  1. A sessão viaja no cookie httpOnly do cofre. Não existe token em
 *     localStorage — ele nunca funcionaria, e antes disso os hooks ficavam
 *     eternamente `null` porque esperavam por um token inexistente.
 *  2. O envelope `{ success, data, error }` é desembrulhado num único lugar,
 *     então as páginas recebem o dado já pronto.
 *  3. Erro sempre vira exceção, para o SWR popular `error` de verdade em vez
 *     de entregar `undefined` silencioso.
 */

import useSWR, { type SWRConfiguration } from 'swr'
import { useCallback } from 'react'

import type { ApiError, ApiResponse } from '@/lib/types'

export class ApiRequestError extends Error implements ApiError {
  readonly code: string
  readonly statusCode: number
  readonly details?: Record<string, string | string[]>
  readonly timestamp: string

  constructor(
    code: string,
    message: string,
    statusCode: number,
    details?: Record<string, string | string[]>,
  ) {
    super(message)
    this.name = 'ApiRequestError'
    this.code = code
    this.message = message
    this.statusCode = statusCode
    this.details = details
    this.timestamp = new Date().toISOString()
  }
}

/** true quando a sessão do cofre expirou ou nunca existiu. */
export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiRequestError && error.statusCode === 401
}

/**
 * Executa a requisição e devolve apenas o `data` do envelope.
 * Tolera resposta sem envelope (ex.: erro de infraestrutura em HTML).
 */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response

  try {
    response = await fetch(url, {
      ...init,
      // O cookie de sessão é httpOnly: sem isso nenhuma rota autentica.
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } catch (error) {
    throw new ApiRequestError(
      'NETWORK_ERROR',
      'Não foi possível falar com o servidor. Verifique sua conexão.',
      0,
    )
  }

  let payload: ApiResponse<T> | null = null

  try {
    payload = (await response.json()) as ApiResponse<T>
  } catch {
    payload = null
  }

  if (!response.ok || !payload?.success) {
    throw new ApiRequestError(
      payload?.error?.code ?? (response.status === 401 ? 'UNAUTHORIZED' : 'REQUEST_FAILED'),
      payload?.error?.message ?? `A requisição falhou (HTTP ${response.status}).`,
      response.status,
      payload?.error?.details,
    )
  }

  return payload.data as T
}

/**
 * Monta a query string ignorando valores vazios.
 *
 * Genérico em vez de `Record<string, ...>` para aceitar interfaces de filtro
 * (que não ganham index signature implícita) sem exigir cast na chamada.
 */
export function buildQuery<T extends object>(params: T): string {
  const search = new URLSearchParams()

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }

  const query = search.toString()

  return query ? `?${query}` : ''
}

export interface UseApiResult<T> {
  data: T | undefined
  error: ApiRequestError | undefined
  isLoading: boolean
  isValidating: boolean
  refetch: () => Promise<T | undefined>
}

/**
 * Leitura com SWR. `url` nulo suspende a requisição (padrão do SWR),
 * o que serve para esperar por um parâmetro ainda indefinido.
 */
export function useApi<T>(
  url: string | null,
  options: SWRConfiguration = {},
): UseApiResult<T> {
  const { data, error, isLoading, isValidating, mutate } = useSWR<T, ApiRequestError>(
    url,
    (key: string) => apiFetch<T>(key),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      // Não insiste em 401: a sessão não volta sozinha, quem resolve é o login.
      shouldRetryOnError: (err) => !isUnauthorized(err),
      errorRetryCount: 2,
      errorRetryInterval: 2000,
      keepPreviousData: true,
      ...options,
    },
  )

  const refetch = useCallback(() => mutate(), [mutate])

  return { data, error, isLoading, isValidating, refetch }
}

/** Leitura com atualização periódica. */
export function useApiPolling<T>(
  url: string | null,
  interval: number,
  options: SWRConfiguration = {},
): UseApiResult<T> {
  return useApi<T>(url, { refreshInterval: interval, ...options })
}

// ============================================================================
// LEITURAS DE DOMÍNIO
// ============================================================================

export interface HealthPayload {
  status: string
  vaultConfigured: boolean
  backend: 'not_configured' | 'online' | 'offline'
  dataSource: 'backend' | 'simulator'
  time: string
}

/** Health check. Rota pública: funciona mesmo com o cofre travado. */
export function useHealth() {
  return useApiPolling<HealthPayload>('/api/v1/health', 30_000)
}

export interface MarketQuote {
  symbol: string
  name: string
  price: number
  change24h: number
  change24hPercentage: number
  high24h: number
  low24h: number
  volume24h: number
  lastUpdated: string
}

export interface MarketScanPayload {
  assets: MarketQuote[]
  gainers: MarketQuote[]
  losers: MarketQuote[]
  total: number
  source: 'backend' | 'local'
  simulated: boolean
}

/** Varredura de mercado. 5s acompanha o passo do simulador sem exagerar. */
export function useMarketScan(intervalMs = 5000) {
  return useApiPolling<MarketScanPayload>('/api/v1/market/scan', intervalMs)
}

export interface TradeStats {
  totalTrades: number
  closedTrades: number
  openTrades: number
  wins: number
  losses: number
  winRate: number
  totalPnL: number
  averagePnL: number
  bestTrade: number
  worstTrade: number
  profitFactor: number
  longestWinStreak: number
  longestLossStreak: number
}

export interface TradesPayload {
  trades: import('@/lib/types').Trade[]
  total: number
  hasMore: boolean
  stats: TradeStats
}

export interface TradesQuery {
  symbol?: string
  type?: 'BUY' | 'SELL'
  status?: 'OPEN' | 'CLOSED' | 'PENDING'
  startDate?: string
  endDate?: string
  sortBy?: 'date' | 'pnl' | 'symbol'
  sortOrder?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

/**
 * Histórico de trades. O filtro é resolvido no servidor: a página não precisa
 * baixar o histórico inteiro para mostrar um recorte dele.
 */
export function useTrades(query: TradesQuery = {}, intervalMs = 15_000) {
  return useApiPolling<TradesPayload>(`/api/v1/trades${buildQuery(query)}`, intervalMs)
}

export interface CityWeather {
  temperature: number
  temperatureMin: number
  temperatureMax: number
  humidity: number
  windSpeed: number
  windDirection: string
  precipitation: number
  pressure: number
  feelsLike: number
  condition: 'clear' | 'cloudy' | 'rainy' | 'stormy'
  observedAt: string
}

export interface CityEntry {
  id: string
  name: string
  region: string
  country: string
  latitude: number
  longitude: number
  weather: CityWeather | null
  totalTrades: number
  wins: number
  losses: number
  winRate: number
  profit: number
}

export interface CitiesPayload {
  cities: CityEntry[]
  catalog: Array<{
    id: string
    name: string
    region: string
    country: string
    latitude: number
    longitude: number
  }>
  stats: {
    totalCities: number
    activeCities: number
    totalTrades: number
    avgWinRate: number
    totalProfit: number
    weatherAvailable: boolean
  }
}

/**
 * Cidades acompanhadas. O clima é cacheado 5 min no servidor, então revalidar
 * a cada minuto é suficiente para acompanhar a leitura mais recente.
 */
export function useCities(intervalMs = 60_000) {
  return useApiPolling<CitiesPayload>('/api/v1/cities', intervalMs)
}

export interface PerformancePayload {
  server: {
    uptimeSeconds: number
    heapUsedMb: number
    heapTotalMb: number
    rssMb: number
    memoryUsagePercentage: number
    eventLoopLagMs: number
    cpuLoadPercentage: number | null
    nodeVersion: string
    region: string | null
  }
  data: {
    source: 'backend' | 'simulator'
    backend: 'not_configured' | 'online' | 'offline'
    backendLatencyMs: number | null
  }
  storage: {
    readMs: number
    positions: number
    trades: number
  }
  measuredAt: string
}

/** Métricas de performance medidas no servidor a cada requisição. */
export function usePerformance(intervalMs = 5000) {
  return useApiPolling<PerformancePayload>('/api/v1/performance', intervalMs)
}

export interface RiskExposure {
  positionId: string
  symbol: string
  type: 'LONG' | 'SHORT'
  signedExposure: number
  grossExposure: number
  weight: number
  volatilityDaily: number
  riskContribution: number
  deltaPerPercent: number
}

export interface RiskPayload {
  hasPositions: boolean
  positionCount: number
  grossExposure: number
  netExposure: number
  concentration: {
    herfindahlIndex: number
    maxWeight: number
    maxSymbol: string | null
    top3Concentration: number
    equivalentPositions: number
    level: 'baixa' | 'moderada' | 'alta'
    isConcentrated: boolean
  } | null
  volatility: {
    dailyPercentage: number
    annualizedPercentage: number
    observations: number
  } | null
  tailRisk: {
    historicalVar95: number
    historicalVar99: number
    conditionalVar95: number
    cornishFisherVar99: number
    worstObserved: number
    skewness: number
    excessKurtosis: number
    tailIndex: number | null
  } | null
  correlation: {
    symbols: string[]
    matrix: number[][]
    averagePairwise: number
    highestPair: { a: string; b: string; value: number } | null
  } | null
  exposures: RiskExposure[]
  stressScenarios: Array<{
    id: string
    description: string
    impactValue: number
    impactPercentage: number
    affectedPositions: number
    criticalSymbol: string | null
  }>
  observations: string[]
  measuredAt: string
}

/** Risco avançado calculado sobre as posições abertas reais. */
export function useRisk(intervalMs = 30_000) {
  return useApiPolling<RiskPayload>('/api/v1/risk', intervalMs)
}
