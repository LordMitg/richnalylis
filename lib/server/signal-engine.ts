/**
 * MOTOR DE SINAIS
 *
 * Combina indicadores técnicos em um sinal com direção, força e confiança.
 * A lógica é explícita e auditável: cada indicador vota, o voto é ponderado,
 * e a confiança sai do grau de CONCORDÂNCIA entre os indicadores.
 *
 * Isso importa para o winrate: um sinal onde RSI, MACD, tendência e Bollinger
 * apontam para o mesmo lado é estatisticamente mais confiável do que um sinal
 * onde os indicadores se contradizem. Em vez de esconder essa discordância
 * atrás de um número, ela é medida e reportada.
 */

import 'server-only'

import type { SignalIndicator, TradingSignal } from '@/lib/types'

import {
  atr,
  bollinger,
  ema,
  macd,
  realizedVolatility,
  rsi,
} from './indicators'
import { getCandles, TRACKED_SYMBOLS, type Candle } from './market'

/** Voto de um indicador: -1 (venda) a +1 (compra). */
interface IndicatorVote {
  name: string
  /** Valor bruto exibido na UI. */
  value: number
  /** Direção normalizada de -1 a 1. */
  score: number
  /** Peso relativo na decisão final. */
  weight: number
}

function directionOf(score: number): 'BUY' | 'SELL' | 'NEUTRAL' {
  if (score > 0.2) return 'BUY'
  if (score < -0.2) return 'SELL'
  return 'NEUTRAL'
}

/** Limita a -1..1. */
function clampScore(value: number): number {
  return Math.max(-1, Math.min(1, value))
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Avalia um símbolo e devolve o sinal, ou `null` quando não há dados
 * suficientes para uma leitura honesta.
 */
export function evaluateSymbol(symbol: string, now = Date.now()): TradingSignal | null {
  const candles: Candle[] = getCandles(symbol, 120, 15, now)

  if (candles.length < 60) return null

  const closes = candles.map((candle) => candle.close)
  const highs = candles.map((candle) => candle.high)
  const lows = candles.map((candle) => candle.low)

  const price = closes[closes.length - 1]

  const rsiValue = rsi(closes, 14)
  const macdValue = macd(closes)
  const bollingerValue = bollinger(closes, 20, 2)
  const emaFast = ema(closes, 20)
  const emaSlow = ema(closes, 50)
  const atrValue = atr(highs, lows, closes, 14)
  const volatility = realizedVolatility(closes, 20)

  const votes: IndicatorVote[] = []

  // ---- RSI: sobrevendido compra, sobrecomprado vende ----------------------
  if (rsiValue !== null) {
    // 50 é neutro; 30 e 70 são os extremos clássicos.
    votes.push({
      name: 'RSI (14)',
      value: round(rsiValue),
      score: clampScore((50 - rsiValue) / 20),
      weight: 1.1,
    })
  }

  // ---- MACD: histograma positivo = momentum de alta -----------------------
  if (macdValue !== null) {
    // Normaliza o histograma pelo preço para comparar ativos de escalas diferentes.
    const normalized = (macdValue.histogram / price) * 400
    votes.push({
      name: 'MACD',
      value: round(macdValue.histogram, 4),
      score: clampScore(normalized),
      weight: 1.3,
    })
  }

  // ---- Tendência: cruzamento de médias ------------------------------------
  if (emaFast !== null && emaSlow !== null) {
    const spread = ((emaFast - emaSlow) / emaSlow) * 100
    votes.push({
      name: 'EMA 20/50',
      value: round(spread),
      score: clampScore(spread / 2.5),
      weight: 1.4, // tendência pesa mais: operar contra ela derruba o winrate
    })
  }

  // ---- Bollinger: reversão nas bordas ------------------------------------
  if (bollingerValue !== null) {
    votes.push({
      name: 'Bollinger %B',
      value: round(bollingerValue.percentB, 3),
      score: clampScore((0.5 - bollingerValue.percentB) * 2.2),
      weight: 0.9,
    })
  }

  if (votes.length === 0) return null

  // ---- Consolidação -------------------------------------------------------

  const totalWeight = votes.reduce((sum, vote) => sum + vote.weight, 0)
  const weighted = votes.reduce((sum, vote) => sum + vote.score * vote.weight, 0)
  const consensus = weighted / totalWeight // -1..1

  // Concordância: fração do peso que aponta para o mesmo lado do consenso.
  const agreeingWeight = votes
    .filter((vote) => Math.sign(vote.score) === Math.sign(consensus) && vote.score !== 0)
    .reduce((sum, vote) => sum + vote.weight, 0)

  const agreement = totalWeight === 0 ? 0 : agreeingWeight / totalWeight

  // Força: intensidade do consenso (0–100).
  const strength = Math.round(Math.abs(consensus) * 100)

  // Confiança: intensidade PONDERADA pela concordância, penalizada por
  // volatilidade alta (mercado errático reduz a validade do sinal).
  const volatilityPenalty = volatility === null ? 1 : Math.max(0.55, 1 - volatility / 12)
  const confidence = Math.round(
    Math.min(97, Math.abs(consensus) * 55 + agreement * 45) * volatilityPenalty,
  )

  const type: TradingSignal['type'] =
    consensus > 0.18 ? 'BUY' : consensus < -0.18 ? 'SELL' : 'HOLD'

  const sentiment: TradingSignal['sentiment'] =
    consensus > 0.12 ? 'BULLISH' : consensus < -0.12 ? 'BEARISH' : 'NEUTRAL'

  const indicators: SignalIndicator[] = votes.map((vote) => ({
    name: vote.name,
    value: vote.value,
    signal: directionOf(vote.score),
  }))

  // ---- Níveis operacionais -----------------------------------------------
  // Stop e alvo derivam do ATR: em mercado volátil o stop precisa ser mais
  // largo, senão o ruído estoura a posição antes da tese se realizar.
  const risk = atrValue ?? price * 0.015
  const isLong = type !== 'SELL'

  const stopLoss = isLong ? price - risk * 1.5 : price + risk * 1.5
  const targetPrice = isLong ? price + risk * 3 : price - risk * 3

  const createdAt = new Date(now)
  const expiresAt = new Date(now + 4 * 60 * 60 * 1000) // 4 h de validade

  return {
    id: `sig_${symbol.toLowerCase()}_${Math.floor(now / (15 * 60_000))}`,
    symbol,
    type,
    strength,
    confidence,
    technicalScore: strength,
    fundamentalScore: Math.round(agreement * 100),
    sentiment,
    indicators,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    status: 'PENDING',
    price: round(price, 6),
    stopLoss: round(Math.max(stopLoss, 0), 6),
    targetPrice: round(Math.max(targetPrice, 0), 6),
    riskRewardRatio: 2,
    volatility: volatility === null ? null : round(volatility),
    simulated: true,
  }
}

/**
 * Avalia todo o universo acompanhado, do sinal mais forte para o mais fraco.
 */
export function generateSignals(now = Date.now()): TradingSignal[] {
  return TRACKED_SYMBOLS.map((symbol) => evaluateSymbol(symbol, now))
    .filter((signal): signal is TradingSignal => signal !== null)
    .sort((a, b) => b.confidence - a.confidence)
}
