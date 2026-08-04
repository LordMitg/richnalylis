/**
 * ANÁLISE AVANÇADA DE RISCO
 *
 * Tudo aqui é calculado a partir de duas coisas que existem de verdade: as
 * posições abertas do usuário e a série de preços do mercado. Sem posição
 * aberta não há risco a medir, e as funções devolvem `null` em vez de números
 * plausíveis — um VaR inventado é pior que nenhum VaR.
 *
 * Escolhas de método:
 *  - VaR histórico e CVaR: não assumem distribuição normal, que subestima
 *    grosseiramente a cauda em cripto.
 *  - Cornish-Fisher: corrige o quantil normal por assimetria e curtose, então
 *    aproveita a cauda gorda observada em vez de ignorá-la.
 *  - Hill: estima o índice de cauda direto das piores observações.
 *  - Decomposição de risco: contribuição marginal via covariância com o
 *    portfólio, que é a única forma de as partes somarem o total.
 */

import 'server-only'

import type { Position } from '@/lib/types'

import { correlation, toReturns } from './indicators'
import { getCandles } from './market'

const CANDLE_COUNT = 240
const CANDLE_INTERVAL_MINUTES = 15
/** Períodos de 15 min em um dia — usado para anualizar/diarizar a volatilidade. */
const PERIODS_PER_DAY = (24 * 60) / CANDLE_INTERVAL_MINUTES

function round(value: number, decimals = 4): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0

  const avg = mean(values)
  const variance =
    values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length - 1)

  return Math.sqrt(variance)
}

function skewness(values: number[]): number {
  const sd = stdDev(values)
  if (sd === 0 || values.length < 3) return 0

  const avg = mean(values)

  return values.reduce((sum, value) => sum + ((value - avg) / sd) ** 3, 0) / values.length
}

/** Curtose em excesso: 0 é o valor de uma normal. */
function excessKurtosis(values: number[]): number {
  const sd = stdDev(values)
  if (sd === 0 || values.length < 4) return 0

  const avg = mean(values)

  return (
    values.reduce((sum, value) => sum + ((value - avg) / sd) ** 4, 0) / values.length - 3
  )
}

/** Quantil por interpolação linear entre as observações vizinhas. */
function quantile(values: number[], probability: number): number {
  if (values.length === 0) return 0

  const sorted = [...values].sort((a, b) => a - b)
  const position = (sorted.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)

  if (lower === upper) return sorted[lower]

  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

/** Quantil da normal padrão (aproximação de Acklam, erro < 1e-9). */
function normalQuantile(probability: number): number {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924]
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857]
  const c = [-7.78489400243029e-3, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878]
  const d = [7.78469570904146e-3, 0.32246712907004, 2.445134137143, 3.75440866190742]

  const pLow = 0.02425

  if (probability < pLow) {
    const q = Math.sqrt(-2 * Math.log(probability))
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    )
  }

  if (probability <= 1 - pLow) {
    const q = probability - 0.5
    const r = q * q
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    )
  }

  return -normalQuantile(1 - probability)
}

/**
 * Índice de cauda de Hill sobre as `k` piores perdas.
 * Valor mais baixo significa cauda mais gorda (eventos extremos mais prováveis).
 */
function hillTailIndex(returns: number[]): number | null {
  const losses = returns.filter((value) => value < 0).map((value) => -value).sort((a, b) => b - a)

  // Com menos de 10 observações na cauda o estimador é puro ruído.
  const k = Math.min(Math.floor(losses.length * 0.1), losses.length - 1)

  if (losses.length < 10 || k < 5) return null

  const threshold = losses[k]

  if (threshold <= 0) return null

  const sum = losses
    .slice(0, k)
    .reduce((total, value) => total + Math.log(value / threshold), 0)

  if (sum === 0) return null

  return round(k / sum, 3)
}

export interface RiskExposure {
  positionId: string
  symbol: string
  type: Position['type']
  /** Exposição nocional assinada: SHORT entra negativo. */
  signedExposure: number
  grossExposure: number
  weight: number
  volatilityDaily: number
  /** Contribuição para o risco total do portfólio, em fração. */
  riskContribution: number
  /** Sensibilidade do P&L a 1% de variação do preço, em dólar. */
  deltaPerPercent: number
}

export interface RiskReport {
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
    /** Todos os VaR em dólar, horizonte de 1 dia, perda positiva. */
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

/**
 * Monta o relatório de risco. `equity` é a base (caixa + margem) usada para
 * expressar os impactos em percentual do patrimônio.
 */
export function buildRiskReport(
  positions: Position[],
  equity: number,
  now = Date.now(),
): RiskReport {
  const open = positions.filter((position) => position.status === 'OPEN')
  const measuredAt = new Date(now).toISOString()

  if (open.length === 0) {
    return {
      hasPositions: false,
      positionCount: 0,
      grossExposure: 0,
      netExposure: 0,
      concentration: null,
      volatility: null,
      tailRisk: null,
      correlation: null,
      exposures: [],
      stressScenarios: [],
      observations: [
        'Nenhuma posição aberta: não há exposição a medir. As métricas aparecem assim que a primeira posição for aberta.',
      ],
      measuredAt,
    }
  }

  // ---------------------------------------------------------------- exposições
  const symbols = Array.from(new Set(open.map((position) => position.symbol)))

  const returnsBySymbol = new Map<string, number[]>()

  for (const symbol of symbols) {
    const candles = getCandles(symbol, CANDLE_COUNT, CANDLE_INTERVAL_MINUTES, now)
    returnsBySymbol.set(symbol, toReturns(candles.map((candle) => candle.close)))
  }

  const exposureOf = (position: Position) => {
    const price = position.currentPrice || position.entryPrice
    return price * position.quantity
  }

  const grossExposure = open.reduce((sum, position) => sum + exposureOf(position), 0)
  const netExposure = open.reduce(
    (sum, position) => sum + exposureOf(position) * (position.type === 'SHORT' ? -1 : 1),
    0,
  )

  // ------------------------------------------------------------- concentração
  const byWeight = open
    .map((position) => ({
      position,
      weight: grossExposure === 0 ? 0 : exposureOf(position) / grossExposure,
    }))
    .sort((a, b) => b.weight - a.weight)

  const herfindahlIndex = byWeight.reduce((sum, item) => sum + item.weight ** 2, 0)
  const maxWeight = byWeight[0]?.weight ?? 0
  const top3Concentration = byWeight.slice(0, 3).reduce((sum, item) => sum + item.weight, 0)

  const level: 'baixa' | 'moderada' | 'alta' =
    maxWeight > 0.5 ? 'alta' : maxWeight > 0.3 ? 'moderada' : 'baixa'

  // ------------------------------------------------- série de P&L do portfólio
  // Cada ponto é o resultado em dólar que o portfólio ATUAL teria tido naquele
  // período. É isso que torna o VaR interpretável: perda na moeda, não em
  // desvios padrão abstratos.
  const seriesLength = Math.min(
    ...symbols.map((symbol) => returnsBySymbol.get(symbol)?.length ?? 0),
  )

  const portfolioPnl: number[] = []

  for (let index = 0; index < seriesLength; index++) {
    let pnl = 0

    for (const position of open) {
      const returns = returnsBySymbol.get(position.symbol)
      const value = returns?.[returns.length - seriesLength + index]

      if (value === undefined) continue

      const direction = position.type === 'SHORT' ? -1 : 1
      pnl += exposureOf(position) * value * direction
    }

    portfolioPnl.push(pnl)
  }

  const pnlStdDev = stdDev(portfolioPnl)
  const dailyVol = pnlStdDev * Math.sqrt(PERIODS_PER_DAY)

  // Escala os retornos de 15 min para 1 dia antes de tirar os quantis, para o
  // VaR ficar no horizonte que o usuário entende.
  const dailyPnl = portfolioPnl.map((value) => value * Math.sqrt(PERIODS_PER_DAY))

  const skew = skewness(dailyPnl)
  const kurt = excessKurtosis(dailyPnl)

  // Cornish-Fisher: ajusta o quantil normal pelos momentos observados.
  const z99 = normalQuantile(0.01)
  const zCf =
    z99 +
    (skew / 6) * (z99 ** 2 - 1) +
    (kurt / 24) * (z99 ** 3 - 3 * z99) -
    (skew ** 2 / 36) * (2 * z99 ** 3 - 5 * z99)

  const cfVar = Math.max(0, -(mean(dailyPnl) + zCf * stdDev(dailyPnl)))

  const var95 = Math.max(0, -quantile(dailyPnl, 0.05))
  const var99 = Math.max(0, -quantile(dailyPnl, 0.01))

  const tailLosses = dailyPnl.filter((value) => value <= quantile(dailyPnl, 0.05))
  const cvar95 = tailLosses.length === 0 ? var95 : Math.max(0, -mean(tailLosses))

  // -------------------------------------------------- decomposição e correlação
  const matrix = symbols.map((rowSymbol) =>
    symbols.map((columnSymbol) => {
      if (rowSymbol === columnSymbol) return 1

      const a = returnsBySymbol.get(rowSymbol) ?? []
      const b = returnsBySymbol.get(columnSymbol) ?? []
      const size = Math.min(a.length, b.length)

      if (size < 10) return 0

      return round(correlation(a.slice(-size), b.slice(-size)), 3)
    }),
  )

  let pairSum = 0
  let pairCount = 0
  let highestPair: { a: string; b: string; value: number } | null = null

  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      const value = matrix[i][j]
      pairSum += value
      pairCount++

      if (!highestPair || value > highestPair.value) {
        highestPair = { a: symbols[i], b: symbols[j], value }
      }
    }
  }

  const exposures: RiskExposure[] = open.map((position) => {
    const returns = returnsBySymbol.get(position.symbol) ?? []
    const direction = position.type === 'SHORT' ? -1 : 1
    const exposure = exposureOf(position)

    // Contribuição marginal: covariância entre o P&L desta posição e o do
    // portfólio, normalizada pela variância total. Soma exatamente 1.
    const positionPnl = portfolioPnl.map((_, index) => {
      const value = returns[returns.length - seriesLength + index] ?? 0
      return exposure * value * direction
    })

    const portfolioVariance = pnlStdDev ** 2
    let covariance = 0

    if (positionPnl.length > 1 && portfolioVariance > 0) {
      const meanPosition = mean(positionPnl)
      const meanPortfolio = mean(portfolioPnl)

      covariance =
        positionPnl.reduce(
          (sum, value, index) =>
            sum + (value - meanPosition) * (portfolioPnl[index] - meanPortfolio),
          0,
        ) /
        (positionPnl.length - 1)
    }

    return {
      positionId: position.id,
      symbol: position.symbol,
      type: position.type,
      signedExposure: round(exposure * direction, 2),
      grossExposure: round(exposure, 2),
      weight: round(grossExposure === 0 ? 0 : exposure / grossExposure, 4),
      volatilityDaily: round(stdDev(returns) * Math.sqrt(PERIODS_PER_DAY) * 100, 2),
      riskContribution: round(portfolioVariance === 0 ? 0 : covariance / portfolioVariance, 4),
      deltaPerPercent: round(exposure * 0.01 * direction, 2),
    }
  })

  // ------------------------------------------------------------------- estresse
  const base = equity > 0 ? equity : grossExposure

  const shockAll = (shock: number) =>
    open.reduce(
      (sum, position) =>
        sum + exposureOf(position) * shock * (position.type === 'SHORT' ? -1 : 1),
      0,
    )

  const largest = byWeight[0]?.position ?? null

  const largestShock = largest
    ? exposureOf(largest) * -0.3 * (largest.type === 'SHORT' ? -1 : 1)
    : 0

  const stressScenarios: RiskReport['stressScenarios'] = [
    {
      id: 'market-down-10',
      description: 'Queda generalizada de 10% no mercado',
      impactValue: round(shockAll(-0.1), 2),
      impactPercentage: base === 0 ? 0 : round((shockAll(-0.1) / base) * 100, 2),
      affectedPositions: open.length,
      criticalSymbol: largest?.symbol ?? null,
    },
    {
      id: 'market-up-10',
      description: 'Alta generalizada de 10% no mercado',
      impactValue: round(shockAll(0.1), 2),
      impactPercentage: base === 0 ? 0 : round((shockAll(0.1) / base) * 100, 2),
      affectedPositions: open.length,
      criticalSymbol: largest?.symbol ?? null,
    },
    {
      id: 'largest-down-30',
      description: `Queda de 30% apenas no maior ativo${largest ? ` (${largest.symbol})` : ''}`,
      impactValue: round(largestShock, 2),
      impactPercentage: base === 0 ? 0 : round((largestShock / base) * 100, 2),
      affectedPositions: largest ? 1 : 0,
      criticalSymbol: largest?.symbol ?? null,
    },
    {
      id: 'var99-realized',
      description: 'VaR 99% de 1 dia se materializando',
      impactValue: round(-var99, 2),
      impactPercentage: base === 0 ? 0 : round((-var99 / base) * 100, 2),
      affectedPositions: open.length,
      criticalSymbol: largest?.symbol ?? null,
    },
  ]

  // --------------------------------------------------------------- observações
  const observations: string[] = []

  if (maxWeight > 0.3) {
    observations.push(
      `${byWeight[0].position.symbol} responde por ${(maxWeight * 100).toFixed(1)}% da exposição bruta — acima do limite de 30% recomendado.`,
    )
  }

  if (pairCount > 0 && pairSum / pairCount > 0.7) {
    observations.push(
      `Correlação média de ${((pairSum / pairCount) * 100).toFixed(0)}% entre os ativos: a diversificação é menor do que o número de posições sugere.`,
    )
  }

  if (kurt > 3) {
    observations.push(
      `Curtose em excesso de ${kurt.toFixed(1)}: a cauda é bem mais gorda que a normal, então o VaR histórico é mais confiável que o paramétrico.`,
    )
  }

  if (base > 0 && var99 / base > 0.1) {
    observations.push(
      `O VaR 99% equivale a ${((var99 / base) * 100).toFixed(1)}% do patrimônio. Um único dia ruim consome uma fatia relevante da conta.`,
    )
  }

  if (open.some((position) => (position.leverage ?? 1) > 1)) {
    observations.push('Há posições alavancadas: as perdas são amplificadas em relação à margem empenhada.')
  }

  if (observations.length === 0) {
    observations.push('Concentração, correlação e cauda estão dentro das faixas habituais.')
  }

  return {
    hasPositions: true,
    positionCount: open.length,
    grossExposure: round(grossExposure, 2),
    netExposure: round(netExposure, 2),
    concentration: {
      herfindahlIndex: round(herfindahlIndex, 4),
      maxWeight: round(maxWeight, 4),
      maxSymbol: byWeight[0]?.position.symbol ?? null,
      top3Concentration: round(top3Concentration, 4),
      // Número efetivo de posições: 1/HHI. Cinco posições com uma dominando
      // podem valer "duas posições" em termos de diversificação.
      equivalentPositions: herfindahlIndex === 0 ? 0 : round(1 / herfindahlIndex, 2),
      level,
      isConcentrated: maxWeight > 0.3,
    },
    volatility: {
      dailyPercentage: base === 0 ? 0 : round((dailyVol / base) * 100, 2),
      annualizedPercentage: base === 0 ? 0 : round(((dailyVol * Math.sqrt(365)) / base) * 100, 2),
      observations: portfolioPnl.length,
    },
    tailRisk: {
      historicalVar95: round(var95, 2),
      historicalVar99: round(var99, 2),
      conditionalVar95: round(cvar95, 2),
      cornishFisherVar99: round(cfVar, 2),
      worstObserved: round(Math.max(0, -Math.min(...dailyPnl)), 2),
      skewness: round(skew, 3),
      excessKurtosis: round(kurt, 3),
      tailIndex: hillTailIndex(dailyPnl),
    },
    correlation: {
      symbols,
      matrix,
      averagePairwise: pairCount === 0 ? 1 : round(pairSum / pairCount, 3),
      highestPair,
    },
    exposures,
    stressScenarios,
    observations,
    measuredAt,
  }
}
