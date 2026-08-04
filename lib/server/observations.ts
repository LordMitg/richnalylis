/**
 * OBSERVAÇÃO REAL DO TERMÔMETRO QUE RESOLVE O MERCADO
 *
 * Este é, na minha avaliação, o módulo de maior valor do sistema — e o que
 * separa um bot amador de um profissional.
 *
 * ── O raciocínio ────────────────────────────────────────────────────────────
 *
 * Todo mundo que opera esses mercados olha previsão. Previsão é uma estimativa
 * probabilística: útil, mas incerta. O que quase ninguém usa é o **fato já
 * consumado**.
 *
 * O mercado resolve pela temperatura MÁXIMA do dia numa estação específica.
 * Máxima é um valor **monotônico**: ela só sobe ao longo do dia, nunca desce.
 * Então se às 15h o termômetro do LaGuardia já registrou 84°F, a máxima do dia
 * será *no mínimo* 84°F, com certeza matemática — não com 90% de confiança, com
 * 100%.
 *
 * Consequência operacional direta: **toda faixa inteiramente abaixo de 84°F
 * vale exatamente zero**. Não "provavelmente pouco". Zero.
 *
 * E aqui está o dinheiro: essas faixas frequentemente ainda são negociadas a
 * 0.02, 0.05, às vezes mais, porque o mercado é lento para atualizar. Duas
 * jogadas surgem disso:
 *
 *  1. **Nunca comprar** uma faixa já matematicamente morta (evita perda certa).
 *  2. **Concentrar** a probabilidade nas faixas que ainda são possíveis — o que
 *     aumenta a confiança nas faixas vivas e, portanto, o edge real.
 *
 * ── Por que isso eleva o win rate de verdade ────────────────────────────────
 *
 * Um ensemble às 15h ainda carrega a incerteza de todo o dia, incluindo cenários
 * que a realidade já eliminou. Cortar o espaço de resultados pelo que já foi
 * observado não é uma heurística: é remover impossibilidades. Toda a massa de
 * probabilidade dos cenários mortos é redistribuída para os vivos.
 *
 * ── Fontes (ambas públicas, sem chave) ──────────────────────────────────────
 *
 *  - **METAR / aviationweather.gov (NOAA)**: cobertura ICAO mundial. Verifiquei
 *    ao vivo que devolve KLGA, EGLC, RJTT, LFPB. Atende 35 das 38 estações,
 *    porque quase todas são aeroportos.
 *  - **api.weather.gov (NWS)**: só EUA, mas com temperatura em resolução mais
 *    fina (23.3°C vs. o METAR arredondado a 1°C fora dos EUA). Uso como fonte
 *    preferencial quando disponível.
 *
 * ── A armadilha do arredondamento, de novo ──────────────────────────────────
 *
 * METAR fora dos EUA reporta em graus Celsius **inteiros**. Um METAR de "28°C"
 * significa que a leitura real está em [27.5, 28.5). Para um piso garantido eu
 * preciso ser conservador e assumir o limite INFERIOR desse intervalo, senão eu
 * declararia morta uma faixa que ainda está viva — e descartar uma faixa
 * vencedora é tão caro quanto comprar uma perdedora.
 *
 * Estações americanas reportam em décimos de °C, então lá o intervalo é estreito
 * e o piso é quase exato.
 */

import 'server-only'

import {
  celsiusToFahrenheit,
  localDateAt,
  type ResolutionStation,
  type TemperatureUnit,
} from '@/lib/server/cities'

const METAR_BASE = 'https://aviationweather.gov/api/data/metar'
const NWS_BASE = 'https://api.weather.gov'

const REQUEST_TIMEOUT_MS = 10_000
const CACHE_TTL_MS = 5 * 60 * 1000

/**
 * User-Agent é obrigatório pela política da api.weather.gov; requisições sem
 * ele são rejeitadas.
 */
const USER_AGENT = 'RichAnalytics-TemperatureBot/1.0 (monitoramento de mercados)'

export interface StationObservation {
  stationCode: string
  /** Máxima já observada hoje, na unidade do mercado. */
  maxSoFar: number
  /**
   * Piso **garantido** da máxima do dia, na unidade do mercado.
   *
   * Já descontado o erro de arredondamento da fonte. É este valor — não
   * `maxSoFar` — que deve ser usado para declarar faixas mortas.
   */
  guaranteedFloor: number
  /** Leitura mais recente, na unidade do mercado. */
  latest: number
  /** Horário da leitura mais recente (ISO). */
  latestAt: string
  /** Quantas leituras entraram no cálculo. */
  sampleCount: number
  /** Data local da estação a que essas observações se referem. */
  localDate: string
  /** Fração do dia local já decorrida (0–1). */
  dayProgress: number
  source: 'nws' | 'metar'
  /** Incerteza de arredondamento da fonte, na unidade do mercado. */
  roundingUncertainty: number
}

function toUnit(celsius: number, unit: TemperatureUnit): number {
  return unit === 'F' ? celsiusToFahrenheit(celsius) : celsius
}

async function fetchJson<T>(url: string, label: string): Promise<T | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { accept: 'application/json', 'User-Agent': USER_AGENT },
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

/**
 * Hora local na estação, em fração do dia (0 = meia-noite, 0.5 = meio-dia).
 *
 * Serve para dois julgamentos: quanto do dia ainda pode esquentar, e se já
 * passamos do horário típico de pico (meados da tarde).
 */
function localDayProgress(timezone: string, reference: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(reference)

  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0')
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0')

  // `hour12: false` pode devolver "24" à meia-noite em alguns runtimes.
  const normalizedHour = hour >= 24 ? 0 : hour

  return (normalizedHour * 60 + minute) / 1440
}

/** Extrai a data local (YYYY-MM-DD) de um instante, no fuso da estação. */
function localDateOf(timestamp: string, timezone: string): string | null {
  const date = new Date(timestamp)

  if (Number.isNaN(date.getTime())) return null

  return localDateAt(timezone, date)
}

// ============================================================================
// FONTE 1 — NWS (EUA, resolução em décimos de grau)
// ============================================================================

interface NwsObservationsResponse {
  features?: Array<{
    properties?: {
      timestamp?: string
      temperature?: { value?: number | null }
    }
  }>
}

async function fetchFromNws(
  station: ResolutionStation,
): Promise<StationObservation | null> {
  const response = await fetchJson<NwsObservationsResponse>(
    `${NWS_BASE}/stations/${encodeURIComponent(station.stationCode)}/observations?limit=250`,
    `NWS ${station.stationCode}`,
  )

  if (!response?.features?.length) return null

  const today = localDateAt(station.timezone)

  const readings: Array<{ celsius: number; at: string }> = []

  for (const feature of response.features) {
    const timestamp = feature.properties?.timestamp
    const celsius = feature.properties?.temperature?.value

    if (!timestamp || celsius === null || celsius === undefined) continue
    if (!Number.isFinite(celsius)) continue

    // Só interessa o dia local da estação: é esse o "dia" do mercado.
    if (localDateOf(timestamp, station.timezone) !== today) continue

    readings.push({ celsius, at: timestamp })
  }

  if (readings.length === 0) return null

  readings.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  const maxCelsius = Math.max(...readings.map((reading) => reading.celsius))

  // NWS publica em décimos de °C; o arredondamento é desprezível, mas mantenho
  // uma margem mínima em vez de assumir precisão perfeita do sensor.
  const roundingCelsius = 0.05

  return {
    stationCode: station.stationCode,
    maxSoFar: toUnit(maxCelsius, station.unit),
    guaranteedFloor: toUnit(maxCelsius - roundingCelsius, station.unit),
    latest: toUnit(readings[0].celsius, station.unit),
    latestAt: readings[0].at,
    sampleCount: readings.length,
    localDate: today,
    dayProgress: localDayProgress(station.timezone),
    source: 'nws',
    roundingUncertainty: station.unit === 'F' ? roundingCelsius * 1.8 : roundingCelsius,
  }
}

// ============================================================================
// FONTE 2 — METAR (cobertura ICAO mundial)
// ============================================================================

interface MetarEntry {
  icaoId?: string
  reportTime?: string
  temp?: number | string | null
}

/**
 * Busca METARs de várias estações numa única chamada.
 *
 * A API aceita lista de ICAOs em `ids`, então 38 cidades custam uma requisição,
 * não 38 — importante porque o scanner roda em loop.
 */
async function fetchMetarBatch(
  stations: ResolutionStation[],
): Promise<Map<string, MetarEntry[]>> {
  const grouped = new Map<string, MetarEntry[]>()

  if (stations.length === 0) return grouped

  const ids = stations.map((station) => station.stationCode).join(',')

  // 30 horas cobre o dia local inteiro de qualquer fuso, com folga.
  const response = await fetchJson<MetarEntry[]>(
    `${METAR_BASE}?ids=${encodeURIComponent(ids)}&format=json&hours=30`,
    'METAR lote',
  )

  if (!Array.isArray(response)) return grouped

  for (const entry of response) {
    const icao = entry.icaoId?.toUpperCase()

    if (!icao) continue

    const list = grouped.get(icao)

    if (list) list.push(entry)
    else grouped.set(icao, [entry])
  }

  return grouped
}

function buildFromMetar(
  station: ResolutionStation,
  entries: MetarEntry[],
): StationObservation | null {
  const today = localDateAt(station.timezone)

  const readings: Array<{ celsius: number; at: string }> = []

  for (const entry of entries) {
    const timestamp = entry.reportTime

    if (!timestamp) continue

    const celsius =
      typeof entry.temp === 'number' ? entry.temp : Number(entry.temp ?? Number.NaN)

    if (!Number.isFinite(celsius)) continue

    // `reportTime` vem sem sufixo de fuso em alguns registros, mas é UTC.
    const normalized = /[Zz]|[+-]\d{2}:?\d{2}$/.test(timestamp)
      ? timestamp
      : `${timestamp.replace(' ', 'T')}Z`

    if (localDateOf(normalized, station.timezone) !== today) continue

    readings.push({ celsius, at: normalized })
  }

  if (readings.length === 0) return null

  readings.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  const maxCelsius = Math.max(...readings.map((reading) => reading.celsius))

  /**
   * METAR internacional reporta °C inteiro. Uma leitura de "28" significa que
   * a temperatura real está em [27.5, 28.5).
   *
   * Para o piso garantido eu assumo 27.5 — o extremo conservador. Ser otimista
   * aqui faria o sistema declarar morta uma faixa ainda viva, e jogar fora uma
   * faixa vencedora custa o mesmo que comprar uma perdedora.
   */
  const isIntegerReported = readings.every(
    (reading) => Number.isInteger(reading.celsius),
  )

  const roundingCelsius = isIntegerReported ? 0.5 : 0.05

  return {
    stationCode: station.stationCode,
    maxSoFar: toUnit(maxCelsius, station.unit),
    guaranteedFloor: toUnit(maxCelsius - roundingCelsius, station.unit),
    latest: toUnit(readings[0].celsius, station.unit),
    latestAt: readings[0].at,
    sampleCount: readings.length,
    localDate: today,
    dayProgress: localDayProgress(station.timezone),
    source: 'metar',
    roundingUncertainty: station.unit === 'F' ? roundingCelsius * 1.8 : roundingCelsius,
  }
}

// ============================================================================
// API PÚBLICA
// ============================================================================

const cache = new Map<string, { at: number; data: StationObservation }>()

/**
 * Observações de várias estações.
 *
 * Estratégia: um único lote METAR para todas (cobertura mundial), e em paralelo
 * o NWS para as estações americanas, cuja resolução é melhor. Onde as duas
 * existem, o NWS ganha.
 *
 * Estação sem observação disponível simplesmente não aparece no mapa — o motor
 * então opera só com a previsão, o que é degradação graciosa e não falha.
 */
export async function getObservations(
  stations: ResolutionStation[],
): Promise<Map<string, StationObservation>> {
  const result = new Map<string, StationObservation>()

  if (stations.length === 0) return result

  const pending: ResolutionStation[] = []

  for (const station of stations) {
    const cached = cache.get(station.id)

    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      result.set(station.id, cached.data)
    } else {
      pending.push(station)
    }
  }

  if (pending.length === 0) return result

  // Estações com ICAO de 4 letras têm METAR. "HKO" (Hong Kong Observatory) não
  // é aeroporto e fica fora — o motor cai para previsão pura naquela cidade.
  const metarCapable = pending.filter((station) =>
    /^[A-Z]{4}$/.test(station.stationCode.toUpperCase()),
  )

  const usStations = pending.filter((station) =>
    /^[KPC]/.test(station.stationCode.toUpperCase()) &&
    (station.timezone.startsWith('America/') || station.timezone.startsWith('Pacific/')),
  )

  const [metarGroups, nwsResults] = await Promise.all([
    fetchMetarBatch(metarCapable),
    Promise.allSettled(usStations.map((station) => fetchFromNws(station))),
  ])

  // Primeiro o METAR, como base de cobertura ampla.
  for (const station of metarCapable) {
    const entries = metarGroups.get(station.stationCode.toUpperCase())

    if (!entries?.length) continue

    const observation = buildFromMetar(station, entries)

    if (observation) {
      result.set(station.id, observation)
      cache.set(station.id, { at: Date.now(), data: observation })
    }
  }

  // Depois o NWS sobrescreve onde existir: resolução de décimos vence.
  nwsResults.forEach((settled, index) => {
    if (settled.status !== 'fulfilled' || !settled.value) return

    const station = usStations[index]

    result.set(station.id, settled.value)
    cache.set(station.id, { at: Date.now(), data: settled.value })
  })

  return result
}

/** Observação de uma estação isolada. */
export async function getObservation(
  station: ResolutionStation,
): Promise<StationObservation | null> {
  const map = await getObservations([station])

  return map.get(station.id) ?? null
}

/**
 * Uma faixa está **matematicamente morta**?
 *
 * Verdadeiro quando o topo da faixa já ficou abaixo do piso garantido da
 * máxima do dia. Nesse caso a faixa resolve em 0 com certeza, e comprá-la é
 * perda garantida por mais barata que esteja.
 *
 * Só vale para o dia corrente na estação: um mercado de amanhã não tem nada
 * observado ainda.
 */
export function isBucketDead(
  bucket: { upperBound: number },
  observation: StationObservation | null,
  targetDate: string,
): boolean {
  if (!observation) return false
  if (observation.localDate !== targetDate) return false

  return bucket.upperBound <= observation.guaranteedFloor
}
