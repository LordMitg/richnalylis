/**
 * INDICADORES TÉCNICOS
 *
 * Implementações puras, sem dependência externa, calculadas sobre a série de
 * fechamentos. São as mesmas fórmulas usadas por plataformas de mercado —
 * nenhum valor aqui é inventado: tudo deriva dos preços recebidos.
 */

/** Média móvel simples do último ponto. */
export function sma(values: number[], period: number): number | null {
  if (values.length < period) return null

  const window = values.slice(-period)
  return window.reduce((sum, value) => sum + value, 0) / period
}

/** Série completa de média móvel exponencial. */
export function emaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return []

  const multiplier = 2 / (period + 1)
  const series: number[] = []

  // Semente: SMA dos primeiros `period` pontos (padrão da indústria).
  const seedCount = Math.min(period, values.length)
  let previous =
    values.slice(0, seedCount).reduce((sum, value) => sum + value, 0) / seedCount

  series.push(previous)

  for (let i = 1; i < values.length; i++) {
    previous = (values[i] - previous) * multiplier + previous
    series.push(previous)
  }

  return series
}

/** Média móvel exponencial do último ponto. */
export function ema(values: number[], period: number): number | null {
  if (values.length < period) return null

  const series = emaSeries(values, period)
  return series[series.length - 1] ?? null
}

/**
 * Índice de Força Relativa (Wilder, suavização exponencial).
 * Retorna 0–100, ou `null` se não houver dados suficientes.
 */
export function rsi(values: number[], period = 14): number | null {
  if (values.length < period + 1) return null

  let gainSum = 0
  let lossSum = 0

  // Primeira média: simples, sobre as `period` variações iniciais.
  for (let i = 1; i <= period; i++) {
    const delta = values[i] - values[i - 1]
    if (delta >= 0) gainSum += delta
    else lossSum -= delta
  }

  let avgGain = gainSum / period
  let avgLoss = lossSum / period

  // Depois: suavização de Wilder.
  for (let i = period + 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1]
    const gain = delta > 0 ? delta : 0
    const loss = delta < 0 ? -delta : 0

    avgGain = (avgGain * (period - 1) + gain) / period
    avgLoss = (avgLoss * (period - 1) + loss) / period
  }

  // Sem perdas na janela: força máxima.
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100

  const rs = avgGain / avgLoss
  return 100 - 100 / (1 + rs)
}

export interface MacdResult {
  macd: number
  signal: number
  histogram: number
}

/** MACD clássico (12, 26, 9). */
export function macd(
  values: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
): MacdResult | null {
  if (values.length < slowPeriod + signalPeriod) return null

  const fast = emaSeries(values, fastPeriod)
  const slow = emaSeries(values, slowPeriod)

  // Linha MACD ponto a ponto, para poder calcular a EMA de sinal sobre ela.
  const macdLine = values.map((_, i) => fast[i] - slow[i])
  const signalLine = emaSeries(macdLine.slice(slowPeriod - 1), signalPeriod)

  const macdValue = macdLine[macdLine.length - 1]
  const signalValue = signalLine[signalLine.length - 1]

  return {
    macd: macdValue,
    signal: signalValue,
    histogram: macdValue - signalValue,
  }
}

export interface BollingerResult {
  upper: number
  middle: number
  lower: number
  /** Posição do preço dentro da banda: 0 = banda inferior, 1 = superior. */
  percentB: number
}

/** Bandas de Bollinger (20, 2σ). */
export function bollinger(
  values: number[],
  period = 20,
  deviations = 2,
): BollingerResult | null {
  if (values.length < period) return null

  const window = values.slice(-period)
  const middle = window.reduce((sum, value) => sum + value, 0) / period

  const variance =
    window.reduce((sum, value) => sum + (value - middle) ** 2, 0) / period
  const stdDev = Math.sqrt(variance)

  const upper = middle + stdDev * deviations
  const lower = middle - stdDev * deviations

  const price = values[values.length - 1]
  const width = upper - lower

  return {
    upper,
    middle,
    lower,
    percentB: width === 0 ? 0.5 : (price - lower) / width,
  }
}

/** Average True Range — usado para dimensionar stop loss. */
export function atr(
  highs: number[],
  lows: number[],
  closes: number[],
  period = 14,
): number | null {
  if (closes.length < period + 1) return null

  const trueRanges: number[] = []

  for (let i = 1; i < closes.length; i++) {
    trueRanges.push(
      Math.max(
        highs[i] - lows[i],
        Math.abs(highs[i] - closes[i - 1]),
        Math.abs(lows[i] - closes[i - 1]),
      ),
    )
  }

  const window = trueRanges.slice(-period)
  return window.reduce((sum, value) => sum + value, 0) / window.length
}

/** Volatilidade realizada (desvio padrão dos retornos), em percentual. */
export function realizedVolatility(values: number[], period = 20): number | null {
  if (values.length < period + 1) return null

  const returns: number[] = []

  for (let i = values.length - period; i < values.length; i++) {
    returns.push((values[i] - values[i - 1]) / values[i - 1])
  }

  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length
  const variance =
    returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / returns.length

  return Math.sqrt(variance) * 100
}

/**
 * Correlação de Pearson entre duas séries de retornos.
 * Retorna 0 quando não há variância (séries constantes).
 */
export function correlation(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length)
  if (length < 2) return 0

  const seriesA = a.slice(-length)
  const seriesB = b.slice(-length)

  const meanA = seriesA.reduce((sum, value) => sum + value, 0) / length
  const meanB = seriesB.reduce((sum, value) => sum + value, 0) / length

  let covariance = 0
  let varianceA = 0
  let varianceB = 0

  for (let i = 0; i < length; i++) {
    const deltaA = seriesA[i] - meanA
    const deltaB = seriesB[i] - meanB

    covariance += deltaA * deltaB
    varianceA += deltaA ** 2
    varianceB += deltaB ** 2
  }

  if (varianceA === 0 || varianceB === 0) return 0

  return covariance / Math.sqrt(varianceA * varianceB)
}

/** Converte uma série de preços em série de retornos simples. */
export function toReturns(values: number[]): number[] {
  const returns: number[] = []

  for (let i = 1; i < values.length; i++) {
    returns.push((values[i] - values[i - 1]) / values[i - 1])
  }

  return returns
}
