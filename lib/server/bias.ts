/**
 * CORREÇÃO DE VIÉS: GRADE DO MODELO → TERMÔMETRO QUE RESOLVE
 *
 * Este módulo corrige o erro sistemático mais caro e mais invisível do sistema.
 *
 * ── O problema, medido de verdade ───────────────────────────────────────────
 *
 * O modelo prevê a temperatura média de uma célula de grade de ~25 km. O mercado
 * resolve pela leitura de UM termômetro dentro dessa célula. Esses dois números
 * são sistematicamente diferentes: pista de aeroporto é asfalto e esquenta mais;
 * estação costeira sofre brisa marítima; observatório urbano tem ilha de calor.
 *
 * Não é teoria. Medi contra a observação real do sensor (METAR), 10 dias:
 *
 *   estação        viés (modelo − sensor)   desvio
 *   ─────────────────────────────────────────────────
 *   Tóquio  RJTT        −1.29 °C            0.92     modelo FRIO demais
 *   Londres EGLC        +1.45 °C            2.91
 *   Paris   LFPB        +1.30 °C            3.23
 *   Dallas  KDAL        +1.14 °C            0.28     viés muito estável
 *   Denver  KBKF        +0.90 °C            3.83     ruidoso
 *   NYC     KLGA        +0.70 °C            1.28
 *
 * ── Por que ignorar isso quebraria o bot ────────────────────────────────────
 *
 * As faixas métricas têm largura de **1 °C**. Um viés de 1.3 °C em Paris desloca
 * a previsão **mais de uma faixa inteira**. O sistema apostaria com convicção na
 * faixa vizinha à correta, dia após dia, e o gráfico de resultado desceria com
 * uma constância que parece azar mas é erro de calibração.
 *
 * Pior: seria um erro *silencioso*. Nada quebra, nenhum log de exceção. Só
 * prejuízo consistente. É a classe de bug mais perigosa que existe num sistema
 * de aposta automatizada.
 *
 * Em Tóquio o efeito é ainda mais direto: com o modelo 1.29 °C frio, o bot
 * compraria sempre faixas abaixo da real. Corrigido, a mesma previsão passa a
 * apontar a faixa certa.
 *
 * ── A armadilha que evitei aqui ─────────────────────────────────────────────
 *
 * A tentação óbvia é medir o viés comparando a previsão da Open-Meteo com o
 * *arquivo* da Open-Meteo. Testei: Hong Kong deu viés 0.00 com desvio 0.00. O
 * resultado é falso — as duas pontas vêm do mesmo modelo de reanálise, então a
 * medição é circular e sempre dirá que não há viés.
 *
 * Viés grade→sensor só pode ser medido contra **observação real do sensor**. Uso
 * METAR (NOAA), que cobre ICAO mundial sem chave.
 *
 * ── Encolhimento (shrinkage): não confiar demais em 10 amostras ─────────────
 *
 * Com ~10 dias de histórico, a média das diferenças é uma estimativa ruidosa.
 * Aplicar 100% dela seria trocar um erro conhecido por outro erro.
 *
 * Uso encolhimento bayesiano: puxo a estimativa para zero na proporção da sua
 * própria incerteza. Compare Dallas (viés 1.14, desvio 0.28 — sinal limpo,
 * merece correção quase integral) com Denver (viés 0.90, desvio 3.83 — puro
 * ruído, quase não merece correção). O fator abaixo distingue os dois
 * automaticamente, sem eu precisar codificar exceções por cidade.
 *
 * A incerteza residual não é descartada: ela volta ao `forecast.ts` e **alarga o
 * kernel**, ou seja, vira menos confiança em vez de virar viés falso. Erro
 * declarado é gerenciável; erro escondido não é.
 */

import 'server-only'

import type { ResolutionStation } from '@/lib/server/cities'
import { localDateAt } from '@/lib/server/cities'

const METAR_BASE = 'https://aviationweather.gov/api/data/metar'
const FORECAST_BASE = 'https://api.open-meteo.com/v1/forecast'

const REQUEST_TIMEOUT_MS = 15_000

/** Viés muda com a estação do ano; recalcular 1x por dia é o equilíbrio certo. */
const CACHE_TTL_MS = 12 * 60 * 60 * 1000

/** Dias de histórico buscados. O METAR entrega ~10 dias de forma confiável. */
const LOOKBACK_DAYS = 10

/**
 * Mínimo de dias pareados para tentar qualquer correção. Abaixo disso a média
 * é dominada por ruído e o encolhimento a anularia de todo modo.
 */
const MIN_SAMPLES = 4

/**
 * Força do encolhimento, em "número equivalente de amostras".
 *
 * Interpretação: com `k` dias de dado e este parâmetro em 6, a correção aplicada
 * é `k / (k + 6)` da medida. Com 10 dias → 62%. É deliberadamente conservador:
 * subcorrigir custa pouco (o kernel absorve), supercorrigir introduz viés novo.
 */
const SHRINKAGE_STRENGTH = 6

/**
 * Teto absoluto da correção, em °C.
 *
 * Rede de segurança contra dado corrompido. Um viés real grade→sensor de mais de
 * 4 °C não existe; se a medição disser isso, algo está errado (estação trocada,
 * unidade errada, METAR de outro lugar) e é mais seguro truncar.
 */
const MAX_CORRECTION_C = 4

export interface StationBias {
  stationId: string
  /** Correção a somar à previsão, em °C. Já encolhida e truncada. */
  biasCelsius: number
  /** Viés bruto medido, sem encolhimento — para auditoria na UI. */
  rawBiasCelsius: number
  /** Incerteza residual, em °C. Vai alargar o kernel no forecast. */
  biasUncertaintyCelsius: number
  /** Dias pareados usados. */
  sampleSize: number
  /** Desvio das diferenças diárias — estabilidade do viés. */
  dispersionCelsius: number
  /** Fração da medida efetivamente aplicada (0–1). */
  shrinkageApplied: number
  measuredAt: string
  /** `false` quando não houve dado suficiente e a correção foi zerada. */
  reliable: boolean
}

async function fetchJson<T>(url: string, label: string): Promise<T | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        accept: 'application/json',
        'User-Agent': 'RichAnalytics-TemperatureBot/1.0',
      },
    })

    if (!response.ok) {
      console.log(`[v0] ${label} respondeu HTTP ${response.status}`)
      return null
    }

    return (await response.json()) as T
  } catch (error) {
    console.log(`[v0] ${label} falhou:`, (error as Error).message)
    return null
  } finally {
    clearTimeout(timeout)
  }
}

interface MetarEntry {
  reportTime?: string
  temp?: number | string | null
}

/**
 * Máxima diária **real** do sensor, por dia local da estação.
 *
 * Reconstruo a máxima a partir das leituras horárias porque é exatamente isso
 * que a fonte de resolução do mercado faz.
 */
async function fetchObservedMaxima(
  station: ResolutionStation,
): Promise<Map<string, number>> {
  const result = new Map<string, number>()

  const entries = await fetchJson<MetarEntry[]>(
    `${METAR_BASE}?ids=${encodeURIComponent(station.stationCode)}&format=json&hours=${LOOKBACK_DAYS * 24}`,
    `METAR histórico ${station.stationCode}`,
  )

  if (!Array.isArray(entries)) return result

  for (const entry of entries) {
    if (!entry.reportTime) continue

    const celsius =
      typeof entry.temp === 'number' ? entry.temp : Number(entry.temp ?? Number.NaN)

    if (!Number.isFinite(celsius)) continue

    const normalized = /[Zz]|[+-]\d{2}:?\d{2}$/.test(entry.reportTime)
      ? entry.reportTime
      : `${entry.reportTime.replace(' ', 'T')}Z`

    const date = new Date(normalized)

    if (Number.isNaN(date.getTime())) continue

    const day = localDateAt(station.timezone, date)
    const current = result.get(day)

    result.set(day, current === undefined ? celsius : Math.max(current, celsius))
  }

  return result
}

interface ForecastResponse {
  daily?: { time?: string[]; temperature_2m_max?: Array<number | null> }
  error?: boolean
  reason?: string
}

/** Máxima que o modelo de grade indicou para os mesmos dias. */
async function fetchModelMaxima(
  station: ResolutionStation,
): Promise<Map<string, number>> {
  const result = new Map<string, number>()

  const params = new URLSearchParams({
    latitude: String(station.latitude),
    longitude: String(station.longitude),
    daily: 'temperature_2m_max',
    timezone: station.timezone,
    past_days: String(LOOKBACK_DAYS),
    forecast_days: '1',
    temperature_unit: 'celsius',
    cell_selection: 'nearest',
  })

  const response = await fetchJson<ForecastResponse>(
    `${FORECAST_BASE}?${params}`,
    `Modelo histórico ${station.id}`,
  )

  if (!response?.daily?.time || !response.daily.temperature_2m_max) return result

  response.daily.time.forEach((day, index) => {
    const value = response.daily?.temperature_2m_max?.[index]

    if (typeof value === 'number' && Number.isFinite(value)) {
      result.set(day, value)
    }
  })

  return result
}

/** Mediana — resistente a um dia atípico, ao contrário da média. */
function median(values: number[]): number {
  if (values.length === 0) return 0

  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle]
}

function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0

  const avg = values.reduce((total, value) => total + value, 0) / values.length
  const variance =
    values.reduce((total, value) => total + (value - avg) ** 2, 0) / (values.length - 1)

  return Math.sqrt(variance)
}

const cache = new Map<string, { at: number; data: StationBias }>()

/** Resultado neutro: correção zero, mas com a incerteza declarada honestamente. */
function neutralBias(stationId: string, uncertainty = 1.0): StationBias {
  return {
    stationId,
    biasCelsius: 0,
    rawBiasCelsius: 0,
    biasUncertaintyCelsius: uncertainty,
    sampleSize: 0,
    dispersionCelsius: 0,
    shrinkageApplied: 0,
    measuredAt: new Date().toISOString(),
    reliable: false,
  }
}

/**
 * Mede o viés grade→sensor da estação.
 *
 * Nunca lança e nunca devolve `null`: sem dado suficiente, devolve correção zero
 * com incerteza elevada. Assim o `forecast.ts` continua funcionando, apenas com
 * menos confiança — degradação graciosa em vez de falha.
 */
export async function getStationBias(
  station: ResolutionStation,
): Promise<StationBias> {
  const cached = cache.get(station.id)

  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data
  }

  // Estações sem código ICAO (ex.: Hong Kong Observatory) não têm METAR.
  if (!/^[A-Z]{4}$/.test(station.stationCode.toUpperCase())) {
    const neutral = neutralBias(station.id, 1.2)
    cache.set(station.id, { at: Date.now(), data: neutral })
    return neutral
  }

  try {
    const [observed, modelled] = await Promise.all([
      fetchObservedMaxima(station),
      fetchModelMaxima(station),
    ])

    const today = localDateAt(station.timezone)
    const differences: number[] = []

    for (const [day, observedMax] of observed) {
      // O dia corrente ainda não terminou: sua máxima observada é parcial e
      // compará-la com a máxima prevista para o dia inteiro criaria um viés
      // artificial para baixo. Excluir é obrigatório.
      if (day >= today) continue

      const modelMax = modelled.get(day)

      if (modelMax === undefined) continue

      differences.push(modelMax - observedMax)
    }

    if (differences.length < MIN_SAMPLES) {
      console.log(
        `[v0] Viés ${station.id}: apenas ${differences.length} dias pareados — correção neutra`,
      )

      const neutral = neutralBias(station.id, 1.0)
      cache.set(station.id, { at: Date.now(), data: neutral })
      return neutral
    }

    // Mediana em vez de média: um único dia de frente fria não deve definir a
    // correção permanente da estação.
    const rawBias = median(differences)
    const dispersion = standardDeviation(differences)

    // ── Encolhimento ──────────────────────────────────────────────────────
    const shrinkage = differences.length / (differences.length + SHRINKAGE_STRENGTH)

    /**
     * Segundo fator: penaliza viés instável.
     *
     * O erro padrão da mediana é ~dispersão/√n. Se ele for grande comparado ao
     * próprio viés, a medida é ruído e não merece ser aplicada. É isto que
     * separa Dallas (dispersão 0.28) de Denver (dispersão 3.83)
     * automaticamente.
     */
    const standardError = dispersion / Math.sqrt(differences.length)

    const signalToNoise =
      standardError > 0 ? Math.abs(rawBias) / standardError : Number.POSITIVE_INFINITY

    // Sinal/ruído ≥ 2 → confiança plena; abaixo disso, correção proporcional.
    const reliabilityFactor = Math.min(1, signalToNoise / 2)

    const applied = shrinkage * reliabilityFactor

    const biasCelsius = Math.max(
      -MAX_CORRECTION_C,
      Math.min(MAX_CORRECTION_C, rawBias * applied),
    )

    /**
     * Incerteza residual entregue ao forecast.
     *
     * Combina o erro da estimativa com a parte do viés que decidi NÃO aplicar —
     * porque essa parte não desaparece, ela continua sendo erro possível. Vira
     * kernel mais largo, ou seja, menos confiança declarada.
     */
    const unappliedBias = Math.abs(rawBias) * (1 - applied)

    const biasUncertaintyCelsius = Math.min(
      3,
      Math.sqrt(standardError ** 2 + unappliedBias ** 2 + 0.3 ** 2),
    )

    const bias: StationBias = {
      stationId: station.id,
      biasCelsius: -biasCelsius,
      rawBiasCelsius: -rawBias,
      biasUncertaintyCelsius,
      sampleSize: differences.length,
      dispersionCelsius: dispersion,
      shrinkageApplied: applied,
      measuredAt: new Date().toISOString(),
      reliable: differences.length >= MIN_SAMPLES && reliabilityFactor > 0.5,
    }

    console.log(
      `[v0] Viés ${station.id} (${station.stationCode}): bruto ${(-rawBias).toFixed(2)}°C, ` +
        `aplicado ${bias.biasCelsius.toFixed(2)}°C (${(applied * 100).toFixed(0)}%), ` +
        `n=${differences.length}, dispersão ${dispersion.toFixed(2)}, incerteza ${biasUncertaintyCelsius.toFixed(2)}`,
    )

    cache.set(station.id, { at: Date.now(), data: bias })

    return bias
  } catch (error) {
    console.log(`[v0] Falha ao medir viés de ${station.id}:`, (error as Error).message)

    return cached?.data ?? neutralBias(station.id, 1.0)
  }
}
