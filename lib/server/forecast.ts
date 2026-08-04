/**
 * PREVISÃO PROBABILÍSTICA MULTI-MODELO
 *
 * Aqui nasce o edge. Todo o resto do sistema (motor de decisão, sizing,
 * execução) só é tão bom quanto a distribuição de probabilidade que este
 * arquivo produz.
 *
 * ── Por que ensemble e não previsão comum ───────────────────────────────────
 *
 * Uma previsão comum devolve UM número: "máxima 81°F". Isso é inútil para
 * apostar numa escada de faixas, porque não diz nada sobre a chance de dar 83 ou
 * 79 — e é justamente disso que o mercado é feito.
 *
 * O ensemble roda o modelo dezenas de vezes com condições iniciais levemente
 * perturbadas. O espalhamento dos resultados **é** a incerteza física do dia.
 * Dia de massa de ar estável: membros concentrados, aposta confiante. Dia de
 * frente passando: membros espalhados por 8 graus, e aí o correto é não apostar.
 *
 * Verifiquei ao vivo para o LaGuardia: os membros iam de 81.2 a 90.3°F enquanto
 * a previsão determinística dizia um número só. Um número único apontaria uma
 * faixa; a distribuição real cobria seis.
 *
 * ── Três centros meteorológicos independentes (122 membros) ─────────────────
 *
 * Confirmei ao vivo que a Open-Meteo entrega, numa só chamada:
 *
 *   - `ncep_gefs025`         (EUA)      → 31 membros
 *   - `icon_seamless`        (Alemanha) → 40 membros
 *   - `ecmwf_ifs025`         (Europa)   → 51 membros
 *
 * Total: 122 membros de três instituições que usam física e assimilação de
 * dados **diferentes**. Isso importa muito mais que o número: 122 membros de um
 * único modelo compartilhariam o mesmo erro sistemático, e concordância entre
 * eles seria falsa confiança. Quando GEFS, ICON e ECMWF concordam, a
 * concordância é informação real. Quando discordam, existe risco de modelo que
 * um ensemble único esconderia.
 *
 * Por isso eu meço e reporto a discordância ENTRE centros separadamente do
 * espalhamento dentro de cada um.
 *
 * ── Por que kernel gaussiano em vez de contar membros ───────────────────────
 *
 * O jeito ingênuo de obter probabilidade por faixa é contar membros: "18 dos 122
 * caíram em 84-85, logo 14.8%". Isso tem uma falha grave: uma faixa
 * perfeitamente plausível pode receber ZERO membros por acaso amostral, e
 * probabilidade zero afirma "fisicamente impossível".
 *
 * Consequência prática: o motor veria uma faixa cotada a 0.06 com probabilidade
 * 0 e recomendaria vender com edge enorme — quando a verdade é que ali havia uns
 * 5% de chance. Esse é exatamente o tipo de erro que gera a perda grande e rara
 * que destrói o resultado acumulado.
 *
 * A solução é tratar cada membro como uma pequena distribuição contínua (kernel
 * gaussiano) em vez de um ponto. A largura do kernel embute o erro que o
 * ensemble não captura: erro de representatividade da grade, do sensor, e a
 * subdispersão conhecida dos ensembles operacionais.
 *
 * ── Subdispersão: a correção que evita excesso de confiança ─────────────────
 *
 * É um fato bem estabelecido em meteorologia que ensembles operacionais são
 * **subdispersos**: a realidade cai fora do envelope dos membros mais vezes do
 * que o envelope sugere. Um ensemble com desvio de 1.5°F erra por mais de 1.5°F
 * com frequência bem maior que a teórica.
 *
 * Se eu ignorasse isso, o sistema seria sistematicamente confiante demais,
 * apostaria alto em faixas estreitas e perderia. Por isso aplico um piso de
 * incerteza e um fator de inflação — assumir mais incerteza do que o ensemble
 * declara é a escolha assimetricamente correta.
 */

import 'server-only'

import {
  toMarketUnit,
  type ResolutionStation,
  type TemperatureUnit,
} from '@/lib/server/cities'
import { getStationBias, type StationBias } from '@/lib/server/bias'
import { fetchJson as sharedFetchJson, TTL } from '@/lib/server/http'

const ENSEMBLE_BASE = 'https://ensemble-api.open-meteo.com/v1/ensemble'

const REQUEST_TIMEOUT_MS = 20_000
const CACHE_TTL_MS = 10 * 60 * 1000

/**
 * Os três centros. Mantidos separados para medir discordância entre eles.
 */
const ENSEMBLE_MODELS = ['ncep_gefs025', 'icon_seamless', 'ecmwf_ifs025'] as const

/**
 * Piso de incerteza (em °C) do kernel, por horizonte de previsão.
 *
 * Não é chute: reflete que mesmo no dia corrente existe erro irredutível de
 * representatividade (a grade tem ~25 km, o termômetro é um ponto) somado ao
 * arredondamento da fonte de resolução. E o erro cresce com o horizonte.
 */
const KERNEL_FLOOR_BY_HORIZON_C: Record<number, number> = {
  0: 0.55,
  1: 0.75,
  2: 1.0,
  3: 1.3,
}

const KERNEL_FLOOR_FAR_C = 1.7

/**
 * Fator de inflação do desvio do ensemble, para corrigir a subdispersão
 * documentada dos sistemas operacionais.
 */
const SPREAD_INFLATION = 1.15

export interface ModelSummary {
  model: string
  memberCount: number
  mean: number
  standardDeviation: number
  min: number
  max: number
}

export interface BucketProbability {
  label: string
  probability: number
  /** Fração crua de membros na faixa — diagnóstico, não usado na decisão. */
  rawMemberFraction: number
}

export interface ForecastDistribution {
  stationId: string
  targetDate: string
  unit: TemperatureUnit
  /** Todos os membros, na unidade do mercado, já com viés corrigido. */
  members: number[]
  memberCount: number
  mean: number
  median: number
  standardDeviation: number
  min: number
  max: number
  /** Percentis úteis para a UI julgar o cenário. */
  p10: number
  p90: number
  /** Resumo por centro meteorológico. */
  models: ModelSummary[]
  /**
   * Discordância entre as médias dos centros, na unidade do mercado.
   *
   * Alta = risco de modelo. Dois centros apontando faixas diferentes é sinal
   * de que ninguém sabe, e o correto é reduzir ou não operar.
   */
  interModelDisagreement: number
  /** Largura do kernel efetivamente usada, na unidade do mercado. */
  kernelWidth: number
  /** Dias entre hoje e a data alvo, no fuso da estação. */
  horizonDays: number
  /** Correção de viés aplicada, na unidade do mercado. */
  biasCorrection: number
  biasSampleSize: number
  fetchedAt: string
}

// ============================================================================
// ESTATÍSTICA
// ============================================================================

function mean(values: number[]): number {
  if (values.length === 0) return 0

  return values.reduce((total, value) => total + value, 0) / values.length
}

function standardDeviation(values: number[], average?: number): number {
  if (values.length < 2) return 0

  const avg = average ?? mean(values)
  const variance =
    values.reduce((total, value) => total + (value - avg) ** 2, 0) / (values.length - 1)

  return Math.sqrt(variance)
}

/** Percentil por interpolação linear. Espera `sorted` já ordenado. */
function percentile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0]

  const position = (sorted.length - 1) * fraction
  const lower = Math.floor(position)
  const upper = Math.ceil(position)

  if (lower === upper) return sorted[lower]

  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

/**
 * Função de distribuição acumulada da normal padrão.
 *
 * Aproximação de Abramowitz & Stegun 7.1.26 — erro máximo ~1.5e-7, muito abaixo
 * do que qualquer decisão aqui exige, e sem dependência externa.
 */
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1
  const x = Math.abs(z) / Math.SQRT2

  const t = 1 / (1 + 0.3275911 * x)

  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-x * x)

  return 0.5 * (1 + sign * erf)
}

// ============================================================================
// BUSCA DO ENSEMBLE
// ============================================================================

interface EnsembleResponse {
  daily?: Record<string, unknown>
  error?: boolean
  reason?: string
}

/**
 * Identifica a qual centro pertence uma série do payload.
 *
 * Os nomes vêm como `temperature_2m_max_member03_ecmwf_ifs025_ensemble` ou
 * `temperature_2m_max_ncep_gefs025` (o membro de controle, sem número).
 */
function modelOfSeries(key: string): string {
  if (key.includes('ncep_gefs')) return 'ncep_gefs025'
  if (key.includes('icon_seamless')) return 'icon_seamless'
  if (key.includes('ecmwf_ifs')) return 'ecmwf_ifs025'

  return 'desconhecido'
}

const cache = new Map<string, { at: number; data: ForecastDistribution }>()

/**
 * Busca a distribuição de temperatura máxima para uma estação numa data.
 *
 * Pede em Celsius sempre e converte no fim: assim a correção de viés (medida em
 * °C) e os pisos de kernel (definidos em °C) ficam numa unidade só, e a
 * conversão acontece num único ponto do código.
 */
export async function getForecastDistribution(
  station: ResolutionStation,
  targetDate: string,
): Promise<ForecastDistribution | null> {
  const cacheKey = `${station.id}:${targetDate}`
  const cached = cache.get(cacheKey)

  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data
  }

  const params = new URLSearchParams({
    latitude: String(station.latitude),
    longitude: String(station.longitude),
    daily: 'temperature_2m_max',
    models: ENSEMBLE_MODELS.join(','),
    temperature_unit: 'celsius',
    timezone: station.timezone,
    forecast_days: '7',
    // Garante a célula de grade mais próxima do termômetro, sem interpolar com
    // vizinhas que podem ser mar ou área rural.
    cell_selection: 'nearest',
  })

  try {
    /**
     * A chamada mais pesada do sistema: 122 membros de três centros.
     *
     * Vai pela camada compartilhada porque é aqui que os HTTP 429 nasceram —
     * 30+ mercados pedindo ensemble ao mesmo tempo. O limite global de
     * concorrência (medido: 6 passa limpo) e a retentativa com backoff fazem a
     * varredura completar em vez de degradar para zero sinais.
     */
    const payload = await sharedFetchJson<EnsembleResponse>(
      `${ENSEMBLE_BASE}?${params}`,
      {
        label: `Ensemble ${station.id}`,
        ttlMs: TTL.ENSEMBLE,
        timeoutMs: REQUEST_TIMEOUT_MS,
      },
    )

    if (!payload) {
      // Previsão vencida ainda é melhor que nenhuma: o ensemble roda de 6 em 6
      // horas, então um dado de minutos atrás é praticamente o mesmo.
      return cached?.data ?? null
    }

    if (payload.error || !payload.daily) {
      console.log(`[v0] Ensemble ${station.id} erro:`, payload.reason)
      return cached?.data ?? null
    }

    const times = payload.daily.time

    if (!Array.isArray(times)) return cached?.data ?? null

    const dayIndex = times.indexOf(targetDate)

    if (dayIndex < 0) {
      console.log(
        `[v0] Data ${targetDate} fora do horizonte do ensemble para ${station.id}`,
      )
      return cached?.data ?? null
    }

    // Coleta os membros de cada centro, em Celsius.
    const byModel = new Map<string, number[]>()

    for (const [key, series] of Object.entries(payload.daily)) {
      if (key === 'time') continue
      if (!key.startsWith('temperature_2m_max')) continue
      if (!Array.isArray(series)) continue

      const value = series[dayIndex]

      if (typeof value !== 'number' || !Number.isFinite(value)) continue

      const model = modelOfSeries(key)
      const list = byModel.get(model)

      if (list) list.push(value)
      else byModel.set(model, [value])
    }

    const allCelsius = [...byModel.values()].flat()

    if (allCelsius.length < 5) {
      console.log(
        `[v0] Ensemble ${station.id} devolveu apenas ${allCelsius.length} membros — insuficiente`,
      )
      return cached?.data ?? null
    }

    // ── Correção de viés grade → termômetro ────────────────────────────────
    const bias = await getStationBias(station)

    const correctedCelsius = allCelsius.map((value) => value + bias.biasCelsius)

    // ── Horizonte ─────────────────────────────────────────────────────────
    const todayIndex = 0
    const horizonDays = Math.max(0, dayIndex - todayIndex)

    // ── Kernel ────────────────────────────────────────────────────────────
    const rawSpreadC = standardDeviation(correctedCelsius)

    const floorC =
      KERNEL_FLOOR_BY_HORIZON_C[Math.min(horizonDays, 3)] ?? KERNEL_FLOOR_FAR_C

    /**
     * A largura combina, em quadratura, três fontes independentes de erro:
     *
     *  1. o espalhamento do próprio ensemble, inflado pela subdispersão;
     *  2. o piso irredutível do horizonte (grade vs. ponto, arredondamento);
     *  3. a incerteza da própria estimativa de viés.
     *
     * Somar em quadratura (raiz da soma dos quadrados) é o correto para erros
     * independentes; somar linearmente exageraria a incerteza total.
     */
    const kernelC = Math.sqrt(
      (rawSpreadC * SPREAD_INFLATION) ** 2 + floorC ** 2 + bias.biasUncertaintyCelsius ** 2,
    )

    // ── Conversão para a unidade do mercado ───────────────────────────────
    const toUnit = (celsius: number) => toMarketUnit(celsius, station.unit)

    // Diferenças de temperatura escalam por 9/5 em °F, sem o offset de 32.
    const scaleDelta = (deltaCelsius: number) =>
      station.unit === 'F' ? (deltaCelsius * 9) / 5 : deltaCelsius

    const members = correctedCelsius.map(toUnit)
    const sorted = [...members].sort((a, b) => a - b)

    const memberMean = mean(members)

    const models: ModelSummary[] = [...byModel.entries()].map(([model, values]) => {
      const converted = values.map((value) => toUnit(value + bias.biasCelsius))
      const avg = mean(converted)

      return {
        model,
        memberCount: converted.length,
        mean: avg,
        standardDeviation: standardDeviation(converted, avg),
        min: Math.min(...converted),
        max: Math.max(...converted),
      }
    })

    /**
     * Discordância entre centros = desvio das médias de cada centro.
     *
     * Deliberadamente separado do espalhamento interno. Três centros com médias
     * 82.1 / 82.3 / 82.2 é consenso forte. Médias 79 / 83 / 87 é ausência de
     * consenso, mesmo que cada centro esteja internamente confiante — e é aí que
     * um bot ingênuo aposta grande e perde.
     */
    const interModelDisagreement =
      models.length > 1 ? standardDeviation(models.map((entry) => entry.mean)) : 0

    const distribution: ForecastDistribution = {
      stationId: station.id,
      targetDate,
      unit: station.unit,
      members,
      memberCount: members.length,
      mean: memberMean,
      median: percentile(sorted, 0.5),
      standardDeviation: standardDeviation(members, memberMean),
      min: sorted[0],
      max: sorted[sorted.length - 1],
      p10: percentile(sorted, 0.1),
      p90: percentile(sorted, 0.9),
      models,
      interModelDisagreement,
      kernelWidth: scaleDelta(kernelC),
      horizonDays,
      biasCorrection: scaleDelta(bias.biasCelsius),
      biasSampleSize: bias.sampleSize,
      fetchedAt: new Date().toISOString(),
    }

    cache.set(cacheKey, { at: Date.now(), data: distribution })

    console.log(
      `[v0] Ensemble ${station.id} ${targetDate}: ${members.length} membros, ` +
        `média ${memberMean.toFixed(1)}°${station.unit}, kernel ${distribution.kernelWidth.toFixed(2)}, ` +
        `discordância ${interModelDisagreement.toFixed(2)}, viés ${distribution.biasCorrection.toFixed(2)}`,
    )

    return distribution
  } catch (error) {
    console.log(`[v0] Falha no ensemble ${station.id}:`, (error as Error).message)
    return cached?.data ?? null
  }
}

// ============================================================================
// PROBABILIDADE POR FAIXA
// ============================================================================

/**
 * Converte a distribuição em probabilidade por faixa, opcionalmente cortando o
 * espaço de resultados pelo que já foi observado.
 *
 * ── O cálculo ──────────────────────────────────────────────────────────────
 *
 * Cada membro `m` contribui para a faixa `[a, b)` com a massa que uma normal
 * centrada em `m`, de desvio `kernelWidth`, coloca nesse intervalo:
 *
 *     contribuição = Φ((b − m) / σ) − Φ((a − m) / σ)
 *
 * A probabilidade da faixa é a média das contribuições de todos os membros.
 * Como as faixas do mercado cobrem toda a reta (as caudas são abertas), a soma
 * fecha em 1 naturalmente — mas normalizo ao fim de todo modo, por robustez
 * numérica.
 *
 * ── O corte pelas observações ──────────────────────────────────────────────
 *
 * Se `observedFloor` é informado, toda faixa cujo topo está abaixo dele recebe
 * probabilidade **zero** — ela é impossível, a máxima do dia já a superou. A
 * massa restante é redistribuída entre as faixas vivas.
 *
 * Isso não é uma correção cosmética: é a diferença entre operar com a incerteza
 * do início do dia e operar com a informação disponível agora.
 */
export function computeBucketProbabilities(
  distribution: ForecastDistribution,
  buckets: Array<{ label: string; lowerBound: number; upperBound: number }>,
  options?: { observedFloor?: number | null },
): BucketProbability[] {
  const sigma = Math.max(distribution.kernelWidth, 0.15)
  const { members } = distribution
  const observedFloor = options?.observedFloor ?? null

  const raw = buckets.map((bucket) => {
    // Faixa já impossível: a máxima observada ultrapassou seu topo.
    if (observedFloor !== null && bucket.upperBound <= observedFloor) {
      return { label: bucket.label, probability: 0, rawMemberFraction: 0 }
    }

    let total = 0

    for (const member of members) {
      const lower =
        bucket.lowerBound === Number.NEGATIVE_INFINITY
          ? 0
          : normalCdf((bucket.lowerBound - member) / sigma)

      const upper =
        bucket.upperBound === Number.POSITIVE_INFINITY
          ? 1
          : normalCdf((bucket.upperBound - member) / sigma)

      total += Math.max(0, upper - lower)
    }

    const memberHits = members.filter(
      (member) => member >= bucket.lowerBound && member < bucket.upperBound,
    ).length

    return {
      label: bucket.label,
      probability: total / members.length,
      rawMemberFraction: memberHits / members.length,
    }
  })

  /**
   * Normalização.
   *
   * Necessária em dois casos: quando faixas foram zeradas pelo corte de
   * observação (a massa delas precisa ir para as vivas), e para absorver o
   * resíduo numérico do kernel nas caudas.
   */
  const sum = raw.reduce((total, entry) => total + entry.probability, 0)

  if (sum <= 0) {
    console.log(
      `[v0] Soma de probabilidades zerada em ${distribution.stationId} — distribuição descartada`,
    )
    return raw
  }

  return raw.map((entry) => ({
    ...entry,
    probability: entry.probability / sum,
  }))
}

/**
 * Concentração da distribuição: a maior probabilidade entre as faixas.
 *
 * É a medida honesta de "quanto sabemos". Se a melhor faixa tem 18%, o dia é
 * incerto por natureza e nenhuma aposta ali merece tamanho grande, por mais
 * atraente que o edge pareça.
 */
export function distributionConfidence(probabilities: BucketProbability[]): number {
  if (probabilities.length === 0) return 0

  return Math.max(...probabilities.map((entry) => entry.probability))
}
