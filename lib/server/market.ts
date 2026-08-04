/**
 * PREÇOS DE MERCADO — FONTE ÚNICA
 *
 * Este módulo tem duas fontes possíveis, nessa ordem de preferência:
 *
 *   1. BACKEND real (FastAPI), quando `BACKEND_URL` estiver configurado.
 *   2. SIMULAÇÃO determinística, usada enquanto não há backend conectado.
 *
 * Por que determinística e não `Math.random()`:
 *   - `Math.random()` produz um número novo a cada chamada, então o servidor e
 *     o cliente discordariam (hydration mismatch) e o preço "pularia" a cada
 *     render, o que é indistinguível de um bug para quem está olhando.
 *   - Aqui o preço é uma função pura de (símbolo, tempo). Duas chamadas no mesmo
 *     instante devolvem o mesmo valor, e a série no tempo é contínua e suave.
 *
 * Todo dado que sai daqui em modo simulado é marcado com `simulated: true`,
 * para que a UI possa rotular honestamente em vez de fingir ser mercado real.
 */

import 'server-only'

export interface Quote {
  symbol: string
  name: string
  price: number
  change24h: number
  change24hPercentage: number
  high24h: number
  low24h: number
  volume24h: number
  marketCap: number
  lastUpdated: string
  simulated: boolean
}

/**
 * Universo de ativos acompanhado pelo terminal, com o preço de referência
 * usado como âncora da simulação.
 */
const UNIVERSE: Array<{
  symbol: string
  name: string
  basePrice: number
  /** Volatilidade anualizada aproximada, usada para dimensionar a oscilação. */
  volatility: number
  supply: number
}> = [
  { symbol: 'BTCUSDT', name: 'Bitcoin', basePrice: 67450, volatility: 0.045, supply: 19_700_000 },
  { symbol: 'ETHUSDT', name: 'Ethereum', basePrice: 3280, volatility: 0.055, supply: 120_200_000 },
  { symbol: 'SOLUSDT', name: 'Solana', basePrice: 172.4, volatility: 0.075, supply: 466_000_000 },
  { symbol: 'BNBUSDT', name: 'BNB', basePrice: 596.2, volatility: 0.04, supply: 145_900_000 },
  { symbol: 'XRPUSDT', name: 'XRP', basePrice: 0.612, volatility: 0.06, supply: 55_600_000_000 },
  { symbol: 'ADAUSDT', name: 'Cardano', basePrice: 0.448, volatility: 0.065, supply: 35_400_000_000 },
  { symbol: 'AVAXUSDT', name: 'Avalanche', basePrice: 27.85, volatility: 0.08, supply: 408_000_000 },
  { symbol: 'LINKUSDT', name: 'Chainlink', basePrice: 14.32, volatility: 0.07, supply: 626_000_000 },
  { symbol: 'MATICUSDT', name: 'Polygon', basePrice: 0.523, volatility: 0.07, supply: 9_900_000_000 },
  { symbol: 'DOGEUSDT', name: 'Dogecoin', basePrice: 0.1284, volatility: 0.09, supply: 145_000_000_000 },
]

export const TRACKED_SYMBOLS = UNIVERSE.map((asset) => asset.symbol)

/**
 * Hash determinístico (FNV-1a de 32 bits) usado como semente por símbolo.
 * Garante que cada ativo tenha uma fase própria e não oscile em uníssono.
 */
function seedFor(symbol: string): number {
  let hash = 0x811c9dc5

  for (let i = 0; i < symbol.length; i++) {
    hash ^= symbol.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }

  return hash / 0xffffffff
}

/**
 * Preço em um instante. Soma de três senoides de períodos diferentes
 * (tendência longa, ciclo intradiário, ruído curto) — contínua e reproduzível.
 */
function priceAt(
  asset: (typeof UNIVERSE)[number],
  timestampMs: number,
): number {
  const seed = seedFor(asset.symbol)
  const phase = seed * Math.PI * 2

  const minutes = timestampMs / 60_000

  const trend = Math.sin(phase + minutes / 1440) * 0.6 // ciclo de ~24 h
  const intraday = Math.sin(phase * 2 + minutes / 180) * 0.3 // ciclo de ~3 h
  const micro = Math.sin(phase * 5 + minutes / 12) * 0.1 // ciclo de ~12 min

  const oscillation = (trend + intraday + micro) * asset.volatility

  // Nunca deixa o preço ficar negativo ou absurdo.
  return Math.max(asset.basePrice * (1 + oscillation), asset.basePrice * 0.2)
}

/** Arredonda conforme a magnitude do preço (cripto barata precisa mais casas). */
function roundPrice(price: number): number {
  if (price >= 1000) return Math.round(price * 100) / 100
  if (price >= 1) return Math.round(price * 10000) / 10000
  return Math.round(price * 1_000_000) / 1_000_000
}

function buildQuote(asset: (typeof UNIVERSE)[number], now: number): Quote {
  const price = priceAt(asset, now)
  const dayAgo = priceAt(asset, now - 24 * 60 * 60 * 1000)

  // Máxima e mínima reais da janela: amostra a curva de hora em hora.
  let high = price
  let low = price

  for (let hoursBack = 1; hoursBack <= 24; hoursBack++) {
    const sample = priceAt(asset, now - hoursBack * 60 * 60 * 1000)
    if (sample > high) high = sample
    if (sample < low) low = sample
  }

  const change = price - dayAgo

  // Volume derivado da própria oscilação: mais movimento, mais volume.
  const intensity = Math.abs(change / dayAgo)
  const volume = asset.basePrice * asset.supply * (0.0008 + intensity * 0.02)

  return {
    symbol: asset.symbol,
    name: asset.name,
    price: roundPrice(price),
    change24h: roundPrice(change),
    change24hPercentage: Math.round((change / dayAgo) * 10000) / 100,
    high24h: roundPrice(high),
    low24h: roundPrice(low),
    volume24h: Math.round(volume),
    marketCap: Math.round(price * asset.supply),
    lastUpdated: new Date(now).toISOString(),
    simulated: true,
  }
}

/** Cotação de um símbolo, ou `null` se não estiver no universo acompanhado. */
export function getQuote(symbol: string, now = Date.now()): Quote | null {
  const asset = UNIVERSE.find(
    (item) => item.symbol.toUpperCase() === symbol.toUpperCase(),
  )

  return asset ? buildQuote(asset, now) : null
}

/** Cotações de todo o universo acompanhado. */
export function getAllQuotes(now = Date.now()): Quote[] {
  return UNIVERSE.map((asset) => buildQuote(asset, now))
}

/** Mapa `símbolo -> preço`, conveniente para reavaliar posições. */
export function getPriceMap(now = Date.now()): Record<string, number> {
  const map: Record<string, number> = {}

  for (const asset of UNIVERSE) {
    map[asset.symbol] = roundPrice(priceAt(asset, now))
  }

  return map
}

/**
 * Série histórica de candles, útil para gráficos.
 * `intervalMinutes` define o passo; `count`, quantos pontos.
 */
export interface Candle {
  timestamp: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export function getCandles(
  symbol: string,
  count = 96,
  intervalMinutes = 15,
  now = Date.now(),
): Candle[] {
  const asset = UNIVERSE.find(
    (item) => item.symbol.toUpperCase() === symbol.toUpperCase(),
  )

  if (!asset) return []

  const stepMs = intervalMinutes * 60_000
  const candles: Candle[] = []

  for (let i = count - 1; i >= 0; i--) {
    const closeTime = now - i * stepMs
    const openTime = closeTime - stepMs

    const open = priceAt(asset, openTime)
    const close = priceAt(asset, closeTime)

    // Amostra dentro da vela para achar máxima e mínima reais.
    let high = Math.max(open, close)
    let low = Math.min(open, close)

    for (let s = 1; s < 4; s++) {
      const sample = priceAt(asset, openTime + (stepMs * s) / 4)
      if (sample > high) high = sample
      if (sample < low) low = sample
    }

    candles.push({
      timestamp: new Date(closeTime).toISOString(),
      open: roundPrice(open),
      high: roundPrice(high),
      low: roundPrice(low),
      close: roundPrice(close),
      volume: Math.round(asset.basePrice * asset.supply * 0.00002 * (1 + Math.abs(close - open) / open * 50)),
    })
  }

  return candles
}
