/**
 * CLIENTE POLYMARKET — MERCADOS DE TEMPERATURA (DADOS REAIS)
 *
 * Fonte única de verdade sobre o mercado. Nada aqui é inventado: tudo vem da
 * Gamma API (`gamma-api.polymarket.com`) e do CLOB (`clob.polymarket.com`),
 * ambos públicos e sem chave.
 *
 * ── Formato real do mercado (verificado ao vivo, não presumido) ─────────────
 *
 * Cada evento é uma **escada de 11 faixas mutuamente exclusivas** de
 * temperatura máxima do dia, para uma cidade. Exemplo real de Londres:
 *
 *   "25°C or below" | "26°C" | "27°C" | ... | "34°C" | "35°C or above"
 *
 * O evento é `negRisk: true`, então as probabilidades implícitas somam ~1
 * (medi 0.9735 num evento real — some o resíduo de spread).
 *
 * ── Três armadilhas do payload que já custaram bugs ────────────────────────
 *
 * 1. `outcomes`, `outcomePrices` e `clobTokenIds` **são strings de JSON dentro
 *    do JSON**. Vêm como `"[\"Yes\", \"No\"]"`, não como array. Acessar
 *    `market.outcomePrices[0]` devolve o caractere `[`, silenciosamente.
 *
 * 2. `bestBid` pode vir **ausente/undefined** em faixas sem comprador. Isso não
 *    é detalhe: sem bid não existe saída, e uma posição sem saída não é uma
 *    posição, é um prejuízo com data marcada.
 *
 * 3. A **unidade varia por cidade**: EUA em °F com faixas de 2 graus,
 *    resto do mundo em °C com faixas de 1 grau.
 *
 * ── O meio grau que quase todo mundo erra ──────────────────────────────────
 *
 * A fonte de resolução (Wunderground/NOAA) publica temperatura **arredondada
 * para inteiro**. Então a faixa `"74-75°F"` não cobre o intervalo contínuo
 * [74, 75]: ela cobre as *leituras* 74 e 75, o que em temperatura contínua é
 * **[73.5, 75.5)**. Do mesmo modo, `"28°C"` cobre [27.5, 28.5).
 *
 * Tratar a faixa como [74, 75] joga fora um grau inteiro de massa de
 * probabilidade e enviesa toda a comparação com a previsão. Por isso os limites
 * abaixo são calculados em espaço contínuo, com a correção de arredondamento
 * aplicada explicitamente.
 */

import 'server-only'

import {
  localDateAt,
  resolveStation,
  type ResolutionStation,
  type TemperatureUnit,
} from '@/lib/server/cities'
import { fetchJson as sharedFetchJson, TTL } from '@/lib/server/http'

const GAMMA_BASE = 'https://gamma-api.polymarket.com'
const CLOB_BASE = 'https://clob.polymarket.com'

const REQUEST_TIMEOUT_MS = 12_000
const MARKET_CACHE_TTL_MS = 60_000
const BOOK_CACHE_TTL_MS = 15_000

// ============================================================================
// TIPOS
// ============================================================================

/**
 * Uma faixa de temperatura negociável.
 *
 * `lowerBound`/`upperBound` já estão em espaço **contínuo** e na unidade do
 * mercado, com a correção de arredondamento aplicada.
 */
export interface TemperatureBucket {
  /** Rótulo original do mercado, ex. "74-75°F". */
  label: string
  /** Limite inferior contínuo, inclusivo. `-Infinity` na faixa de cauda. */
  lowerBound: number
  /** Limite superior contínuo, exclusivo. `+Infinity` na faixa de cauda. */
  upperBound: number
  /** Token do resultado "Yes" no CLOB. */
  tokenIdYes: string
  /** Token do resultado "No" — usado para vender sem ter posição. */
  tokenIdNo: string | null
  conditionId: string
  marketSlug: string
  /** Probabilidade implícita pelo preço (0–1), já normalizada no evento. */
  impliedProbability: number
  /** Preço bruto do "Yes" antes da normalização. */
  rawPrice: number
  /** Melhor oferta de venda — o que você paga para comprar. */
  bestAsk: number | null
  /** Melhor oferta de compra — o que você recebe para vender. `null` = sem saída. */
  bestBid: number | null
  spread: number | null
  volume: number
  liquidity: number
  acceptingOrders: boolean
  active: boolean
  closed: boolean
  /** Tamanho mínimo de ordem em contratos (visto: 5). */
  minOrderSize: number
  /** Incremento mínimo de preço (visto: 0.001). */
  tickSize: number
}

export interface TemperatureMarket {
  eventSlug: string
  eventTitle: string
  /** Rótulo da cidade extraído do título. */
  cityLabel: string
  station: ResolutionStation
  unit: TemperatureUnit
  /** Data alvo do mercado (`YYYY-MM-DD`) no fuso da estação. */
  targetDate: string
  /** Fim do evento em ISO, conforme a Gamma. */
  endDate: string | null
  buckets: TemperatureBucket[]
  totalVolume: number
  totalLiquidity: number
  negRisk: boolean
  /** Soma das probabilidades brutas — diagnóstico de qualidade da cotação. */
  rawProbabilitySum: number
}

export interface OrderBookLevel {
  price: number
  size: number
}

export interface OrderBook {
  tokenId: string
  bids: OrderBookLevel[]
  asks: OrderBookLevel[]
  fetchedAt: string
}

// ============================================================================
// UTILIDADES DE PARSE DEFENSIVO
// ============================================================================

/**
 * Lê um campo que pode ser array de verdade **ou** string com JSON dentro.
 *
 * Nunca lança: campo malformado devolve `[]` e o mercado é descartado adiante.
 * Preferimos perder um mercado a operar com dado corrompido.
 */
function parseJsonArrayField(value: unknown): unknown[] {
  if (Array.isArray(value)) return value

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []

    try {
      const parsed = JSON.parse(trimmed)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  return []
}

/** Converte para número finito ou devolve `null`. Trata string, `undefined` e `NaN`. */
function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null

  const parsed = typeof value === 'number' ? value : Number(value)

  return Number.isFinite(parsed) ? parsed : null
}

/** Igual ao anterior, mas com valor padrão — para campos onde 0 é aceitável. */
function toNumberOr(value: unknown, fallback: number): number {
  return toFiniteNumber(value) ?? fallback
}

/**
 * Interpreta o rótulo de uma faixa e devolve os limites em espaço contínuo.
 *
 * Formatos reais suportados:
 *
 *   "25°C or below"   → (-Infinity, 25.5)    faixa de cauda inferior
 *   "28°C"            → [27.5, 28.5)         faixa de 1 grau (métrico)
 *   "74-75°F"         → [73.5, 75.5)         faixa de 2 graus (americano)
 *   "92°F or higher"  → [91.5, +Infinity)    faixa de cauda superior
 *
 * A correção de ±0.5 vem do arredondamento da fonte de resolução, explicado no
 * cabeçalho deste arquivo.
 */
export function parseBucketLabel(
  label: string,
): { lowerBound: number; upperBound: number } | null {
  const cleaned = label.replace(/\s+/g, ' ').trim()

  if (!cleaned) return null

  /**
   * Todos os números do rótulo, aceitando negativos reais (Wellington no inverno,
   * cidades continentais) sem confundir o hífen que separa um intervalo.
   *
   * O lookbehind `(?<![\d.])` é o detalhe crítico: em "90-91°F" o `-` vem logo
   * depois do dígito `0`, então não é sinal negativo e sim separador — a regex o
   * ignora e lê `91`. Já em "-5°C" e em "-5--3°C" o `-` aparece no início ou
   * depois de outro `-`, onde é sinal legítimo e é preservado.
   *
   * Sem esse cuidado, "90-91" virava [90, -91] e a faixa saía como
   * [-91.5, 90.5]: praticamente nenhum membro do ensemble caía dentro dela e a
   * probabilidade de toda a escada colapsava para perto de zero.
   */
  const numbers = [...cleaned.matchAll(/(?<![\d.])-?\d+(?:\.\d+)?/g)]
    .map((match) => Number(match[0]))
    .filter((value) => Number.isFinite(value))

  if (numbers.length === 0) return null

  const isBelow = /or below|or less|or lower|below/i.test(cleaned)
  const isAbove = /or above|or higher|or more|above/i.test(cleaned)

  // Cauda inferior: "25°C or below" cobre qualquer leitura ≤ 25.
  if (isBelow) {
    return { lowerBound: Number.NEGATIVE_INFINITY, upperBound: numbers[0] + 0.5 }
  }

  // Cauda superior: "92°F or higher" cobre qualquer leitura ≥ 92.
  if (isAbove) {
    return { lowerBound: numbers[0] - 0.5, upperBound: Number.POSITIVE_INFINITY }
  }

  // Faixa com dois números: "74-75°F" cobre as leituras 74 e 75.
  if (numbers.length >= 2) {
    const low = Math.min(numbers[0], numbers[1])
    const high = Math.max(numbers[0], numbers[1])

    return { lowerBound: low - 0.5, upperBound: high + 0.5 }
  }

  // Faixa de um número: "28°C" cobre a leitura 28.
  return { lowerBound: numbers[0] - 0.5, upperBound: numbers[0] + 0.5 }
}

/** Extrai o rótulo da cidade do título do evento. */
function parseCityLabel(title: string): string | null {
  const match = title.match(/temperature in (.+?) on /i)

  return match ? match[1].trim() : null
}

/**
 * Extrai a data alvo do mercado.
 *
 * Tenta primeiro o slug (`...-on-august-4-2026`), que é inequívoco. Se falhar,
 * cai para o título com o ano vindo do `endDate`.
 */
function parseTargetDate(
  slug: string,
  title: string,
  endDate: string | null,
  timezone: string,
): string {
  const MONTHS: Record<string, number> = {
    january: 1,
    february: 2,
    march: 3,
    april: 4,
    may: 5,
    june: 6,
    july: 7,
    august: 8,
    september: 9,
    october: 10,
    november: 11,
    december: 12,
  }

  const fromSlug = slug.match(/-on-([a-z]+)-(\d{1,2})-(\d{4})$/i)

  if (fromSlug) {
    const month = MONTHS[fromSlug[1].toLowerCase()]

    if (month) {
      const day = Number(fromSlug[2])
      const year = Number(fromSlug[3])

      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  const fromTitle = title.match(/on ([A-Za-z]+) (\d{1,2})/)

  if (fromTitle) {
    const month = MONTHS[fromTitle[1].toLowerCase()]

    if (month) {
      const day = Number(fromTitle[2])
      const year = endDate
        ? new Date(endDate).getUTCFullYear()
        : Number(localDateAt(timezone).slice(0, 4))

      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  // Último recurso: o dia local da estação.
  return localDateAt(timezone)
}

// ============================================================================
// HTTP
// ============================================================================

/**
 * GET com JSON tipado, delegando à camada HTTP compartilhada.
 *
 * A assinatura local foi preservada de propósito: todos os pontos de chamada
 * continuam idênticos, mas agora ganham cache com TTL, deduplicação de
 * requisições em voo, limite global de concorrência e retentativa com backoff.
 *
 * Sem isso, uma varredura completa dispara mais de 150 requisições de uma vez e
 * a Gamma/CLOB responde HTTP 429 — foi exatamente o que derrubou o primeiro
 * teste ao vivo, com a varredura degradando para zero sinais.
 */
async function fetchJson<T>(
  url: string,
  label: string,
  ttlMs: number = TTL.MARKETS,
): Promise<T | null> {
  return sharedFetchJson<T>(url, { label, ttlMs, timeoutMs: REQUEST_TIMEOUT_MS })
}

// ============================================================================
// DESCOBERTA DE MERCADOS
// ============================================================================

interface GammaMarket {
  question?: string
  slug?: string
  groupItemTitle?: string
  conditionId?: string
  outcomes?: unknown
  outcomePrices?: unknown
  clobTokenIds?: unknown
  bestBid?: unknown
  bestAsk?: unknown
  lastTradePrice?: unknown
  volumeNum?: unknown
  liquidityNum?: unknown
  spread?: unknown
  orderMinSize?: unknown
  orderPriceMinTickSize?: unknown
  acceptingOrders?: unknown
  active?: unknown
  closed?: unknown
  description?: string
}

interface GammaEvent {
  slug?: string
  title?: string
  description?: string
  endDate?: string
  closed?: unknown
  negRisk?: unknown
  volume?: unknown
  liquidity?: unknown
  markets?: GammaMarket[]
}

/**
 * Consultas usadas para descobrir os eventos.
 *
 * **Por que busca dinâmica e não lista fixa de slugs:** os slugs carregam a
 * data (`...-on-august-4-2026`), então uma lista fixa fica inválida amanhã.
 * Buscar é a única forma do bot continuar funcionando sem manutenção diária.
 *
 * Uso várias consultas porque a busca da Gamma limita resultados por chamada e
 * nenhuma consulta isolada trouxe todas as 38 cidades.
 */
const DISCOVERY_QUERIES = [
  'highest temperature',
  'temperature on',
  'highest temperature in london',
  'highest temperature in tokyo',
  'highest temperature in nyc',
  'highest temperature in miami',
]

interface PublicSearchResponse {
  events?: GammaEvent[]
}

/**
 * Converte um evento da Gamma em `TemperatureMarket`.
 *
 * Devolve `null` — descartando o mercado — quando falta qualquer coisa
 * essencial. Descartar é a decisão certa: um mercado meio-parseado gera sinal
 * com aparência de válido e viés invisível.
 */
function mapEvent(event: GammaEvent): TemperatureMarket | null {
  const eventSlug = event.slug
  const eventTitle = event.title

  if (!eventSlug || !eventTitle) return null
  if (event.closed === true) return null

  const cityLabel = parseCityLabel(eventTitle)

  if (!cityLabel) return null

  const rawMarkets = Array.isArray(event.markets) ? event.markets : []

  if (rawMarkets.length === 0) return null

  // A descrição do mercado costuma ser mais completa que a do evento, e é dela
  // que sai a estação de resolução.
  const description = event.description || rawMarkets[0]?.description || ''

  const station = resolveStation({ cityLabel, description })

  // Sem estação confirmada não há previsão confiável. Ver comentário em
  // `resolveStation`: adivinhar coordenada é pior que ignorar o mercado.
  if (!station) {
    console.log(`[v0] Estação não resolvida para "${cityLabel}" (${eventSlug}) — mercado ignorado`)
    return null
  }

  const buckets: TemperatureBucket[] = []

  for (const market of rawMarkets) {
    const label = market.groupItemTitle?.trim()

    if (!label) continue

    const bounds = parseBucketLabel(label)

    if (!bounds) {
      console.log(`[v0] Rótulo de faixa não interpretado: "${label}" (${eventSlug})`)
      continue
    }

    const tokenIds = parseJsonArrayField(market.clobTokenIds).filter(
      (id): id is string => typeof id === 'string' && id.length > 0,
    )

    if (tokenIds.length === 0) continue

    const prices = parseJsonArrayField(market.outcomePrices)
    const outcomes = parseJsonArrayField(market.outcomes).map((value) =>
      typeof value === 'string' ? value.toLowerCase() : '',
    )

    // O índice do "Yes" normalmente é 0, mas confirmamos pelo array de
    // `outcomes` em vez de assumir — a ordem não é contratual.
    const yesIndex = outcomes.indexOf('yes')
    const indexOfYes = yesIndex >= 0 ? yesIndex : 0

    const rawPrice =
      toFiniteNumber(prices[indexOfYes]) ?? toFiniteNumber(market.lastTradePrice) ?? 0

    buckets.push({
      label,
      lowerBound: bounds.lowerBound,
      upperBound: bounds.upperBound,
      tokenIdYes: tokenIds[indexOfYes] ?? tokenIds[0],
      tokenIdNo: tokenIds[indexOfYes === 0 ? 1 : 0] ?? null,
      conditionId: market.conditionId ?? '',
      marketSlug: market.slug ?? '',
      impliedProbability: rawPrice,
      rawPrice,
      // `bestBid` ausente é informação, não erro: significa "sem comprador".
      bestAsk: toFiniteNumber(market.bestAsk),
      bestBid: toFiniteNumber(market.bestBid),
      spread: toFiniteNumber(market.spread),
      volume: toNumberOr(market.volumeNum, 0),
      liquidity: toNumberOr(market.liquidityNum, 0),
      acceptingOrders: market.acceptingOrders !== false,
      active: market.active !== false,
      closed: market.closed === true,
      minOrderSize: toNumberOr(market.orderMinSize, 5),
      tickSize: toNumberOr(market.orderPriceMinTickSize, 0.001),
    })
  }

  if (buckets.length === 0) return null

  // Ordena pela temperatura, para a escada aparecer na ordem natural na UI.
  buckets.sort((a, b) => {
    const left = a.lowerBound === Number.NEGATIVE_INFINITY ? -Infinity : a.lowerBound
    const right = b.lowerBound === Number.NEGATIVE_INFINITY ? -Infinity : b.lowerBound
    return left - right
  })

  // Normaliza as probabilidades para somar 1. O evento é `negRisk`, então a
  // soma teórica é 1; na prática dá ~0.97 por causa do spread. Normalizar evita
  // que o resíduo apareça como "edge" onde não há edge nenhum.
  const rawProbabilitySum = buckets.reduce((total, bucket) => total + bucket.rawPrice, 0)

  if (rawProbabilitySum > 0) {
    for (const bucket of buckets) {
      bucket.impliedProbability = bucket.rawPrice / rawProbabilitySum
    }
  }

  return {
    eventSlug,
    eventTitle,
    cityLabel,
    station,
    unit: station.unit,
    targetDate: parseTargetDate(eventSlug, eventTitle, event.endDate ?? null, station.timezone),
    endDate: event.endDate ?? null,
    buckets,
    totalVolume: toNumberOr(event.volume, 0),
    totalLiquidity: toNumberOr(event.liquidity, 0),
    negRisk: event.negRisk === true,
    rawProbabilitySum,
  }
}

let marketCache: { at: number; data: TemperatureMarket[] } | null = null
let inFlight: Promise<TemperatureMarket[]> | null = null

/**
 * Descobre todos os mercados de temperatura abertos.
 *
 * Em falha total de rede devolve o último resultado conhecido (mesmo vencido) —
 * um dado com minutos de atraso é utilizável; um array vazio faria a UI mentir
 * que não há mercado.
 */
export async function discoverTemperatureMarkets(options?: {
  force?: boolean
}): Promise<TemperatureMarket[]> {
  if (
    !options?.force &&
    marketCache &&
    Date.now() - marketCache.at < MARKET_CACHE_TTL_MS
  ) {
    return marketCache.data
  }

  // Coalescência: várias abas fazendo polling não devem virar N buscas.
  if (inFlight) return inFlight

  inFlight = (async () => {
    try {
      const results = await Promise.allSettled(
        DISCOVERY_QUERIES.map((query) =>
          fetchJson<PublicSearchResponse>(
            `${GAMMA_BASE}/public-search?q=${encodeURIComponent(query)}&limit_per_type=100`,
            `Gamma public-search "${query}"`,
          ),
        ),
      )

      const bySlug = new Map<string, GammaEvent>()

      for (const result of results) {
        if (result.status !== 'fulfilled' || !result.value) continue

        for (const event of result.value.events ?? []) {
          if (!event?.slug) continue
          if (!/highest temperature in/i.test(event.title ?? '')) continue
          if (!bySlug.has(event.slug)) bySlug.set(event.slug, event)
        }
      }

      const markets: TemperatureMarket[] = []

      for (const event of bySlug.values()) {
        const mapped = mapEvent(event)
        if (mapped) markets.push(mapped)
      }

      // Mais perto de resolver primeiro: é onde a previsão tem mais perícia.
      markets.sort((a, b) => a.targetDate.localeCompare(b.targetDate))

      if (markets.length === 0) {
        console.log('[v0] Nenhum mercado de temperatura aberto encontrado')
        return marketCache?.data ?? []
      }

      console.log(
        `[v0] ${markets.length} mercados de temperatura reais carregados (${new Set(markets.map((m) => m.station.id)).size} cidades)`,
      )

      marketCache = { at: Date.now(), data: markets }

      return markets
    } catch (error) {
      console.log('[v0] Falha na descoberta de mercados:', (error as Error).message)
      return marketCache?.data ?? []
    } finally {
      inFlight = null
    }
  })()

  return inFlight
}

/** Busca um evento específico pelo slug, sem passar pelo cache de descoberta. */
export async function getMarketBySlug(slug: string): Promise<TemperatureMarket | null> {
  const events = await fetchJson<GammaEvent[]>(
    `${GAMMA_BASE}/events?slug=${encodeURIComponent(slug)}`,
    `Gamma events ${slug}`,
  )

  if (!events || events.length === 0) return null

  return mapEvent(events[0])
}

// ============================================================================
// RESOLUÇÃO
// ============================================================================

export interface MarketResolution {
  marketSlug: string
  closed: boolean
  /** Preço final do "Yes" (0–1) segundo a Gamma. */
  yesPrice: number | null
  /** `true` quando o preço já é conclusivo (≥ 0.99 ou ≤ 0.01). */
  conclusive: boolean
  outcome: 'YES' | 'NO' | null
}

/**
 * Estado de resolução de UMA faixa, consultado direto no endpoint de mercados.
 *
 * Existe porque `discoverTemperatureMarkets` e `getMarketBySlug` descartam
 * eventos com `closed: true` — comportamento correto para operar, e inútil para
 * liquidar: exatamente quando preciso saber o resultado, o evento já fechou e
 * desapareceu da descoberta. Sem esta consulta, uma posição aberta ficaria presa
 * para sempre à espera de um mercado que o motor não vê mais.
 *
 * Uso o preço final como fonte de verdade em vez da máxima observada por uma
 * razão: é o mercado que paga. Se a Polymarket resolveu contra a leitura que eu
 * mediria, o dinheiro segue a resolução dela, e meu histórico precisa refletir o
 * caixa real — não o que eu acho que deveria ter acontecido.
 *
 * `conclusive: false` significa "ainda não sei". Nesse caso a posição fica
 * aberta: liquidar por chute produziria uma estatística de calibração falsa.
 */
export async function getMarketResolution(
  marketSlug: string,
): Promise<MarketResolution | null> {
  if (!marketSlug) return null

  const markets = await fetchJson<GammaMarket[]>(
    `${GAMMA_BASE}/markets?slug=${encodeURIComponent(marketSlug)}`,
    `Gamma resolução ${marketSlug}`,
    // Resolução não muda depois de decidida; 2 min evitam repetir a consulta
    // para cada posição da mesma cidade no mesmo ciclo de liquidação.
    TTL.MARKETS,
  )

  if (!Array.isArray(markets) || markets.length === 0) return null

  const market = markets[0]

  const outcomes = parseJsonArrayField(market.outcomes).map((value) =>
    typeof value === 'string' ? value.toLowerCase() : '',
  )
  const prices = parseJsonArrayField(market.outcomePrices)

  const yesIndex = outcomes.indexOf('yes')
  const indexOfYes = yesIndex >= 0 ? yesIndex : 0

  const yesPrice = toFiniteNumber(prices[indexOfYes])

  const closed = market.closed === true

  const conclusive =
    closed && yesPrice !== null && (yesPrice >= 0.99 || yesPrice <= 0.01)

  return {
    marketSlug,
    closed,
    yesPrice,
    conclusive,
    outcome: conclusive ? (yesPrice !== null && yesPrice >= 0.99 ? 'YES' : 'NO') : null,
  }
}

// ============================================================================
// LIVRO DE OFERTAS
// ============================================================================

interface ClobBookResponse {
  bids?: Array<{ price?: unknown; size?: unknown }>
  asks?: Array<{ price?: unknown; size?: unknown }>
}

const bookCache = new Map<string, { at: number; data: OrderBook }>()

/**
 * Livro de ofertas real de um token.
 *
 * Necessário porque `bestAsk` da Gamma é só o topo do livro: ele não diz
 * **quantos contratos** existem naquele preço. Comprar 200 contratos num topo
 * de livro de 10 significa varrer para preços piores. É assim que um edge
 * calculado de 8% virar prejuízo na execução.
 */
export async function getOrderBook(tokenId: string): Promise<OrderBook | null> {
  const cached = bookCache.get(tokenId)

  if (cached && Date.now() - cached.at < BOOK_CACHE_TTL_MS) {
    return cached.data
  }

  const response = await fetchJson<ClobBookResponse>(
    `${CLOB_BASE}/book?token_id=${encodeURIComponent(tokenId)}`,
    `CLOB book ${tokenId.slice(0, 8)}`,
    // Livro muda a todo instante: TTL curtíssimo, o suficiente para deduplicar
    // as várias faixas que a varredura consulta no mesmo ciclo.
    TTL.ORDERBOOK,
  )

  if (!response) return cached?.data ?? null

  const mapLevels = (levels: Array<{ price?: unknown; size?: unknown }> | undefined) =>
    (levels ?? [])
      .map((level) => ({
        price: toFiniteNumber(level.price),
        size: toFiniteNumber(level.size),
      }))
      .filter(
        (level): level is OrderBookLevel =>
          level.price !== null && level.size !== null && level.size > 0,
      )

  // Bids em ordem decrescente (melhor primeiro), asks crescente.
  const bids = mapLevels(response.bids).sort((a, b) => b.price - a.price)
  const asks = mapLevels(response.asks).sort((a, b) => a.price - b.price)

  const book: OrderBook = {
    tokenId,
    bids,
    asks,
    fetchedAt: new Date().toISOString(),
  }

  bookCache.set(tokenId, { at: Date.now(), data: book })

  return book
}

/**
 * Simula a varredura do livro para comprar `shares` contratos.
 *
 * Devolve o preço médio efetivamente pago e quanto da ordem o livro suporta.
 * É esse preço médio — não o `bestAsk` — que deve entrar no cálculo de edge.
 */
export function simulateBuy(
  book: OrderBook,
  shares: number,
): { averagePrice: number; filledShares: number; worstPrice: number; complete: boolean } {
  let remaining = shares
  let cost = 0
  let filled = 0
  let worstPrice = 0

  for (const level of book.asks) {
    if (remaining <= 0) break

    const take = Math.min(remaining, level.size)

    cost += take * level.price
    filled += take
    remaining -= take
    worstPrice = level.price
  }

  return {
    averagePrice: filled > 0 ? cost / filled : 0,
    filledShares: filled,
    worstPrice,
    complete: remaining <= 0,
  }
}

/**
 * Simula a venda de `shares` contratos contra os bids.
 *
 * Usado para responder a pergunta que importa antes de entrar: "se eu precisar
 * sair agora, quanto recebo?"
 */
export function simulateSell(
  book: OrderBook,
  shares: number,
): { averagePrice: number; filledShares: number; worstPrice: number; complete: boolean } {
  let remaining = shares
  let proceeds = 0
  let filled = 0
  let worstPrice = 0

  for (const level of book.bids) {
    if (remaining <= 0) break

    const take = Math.min(remaining, level.size)

    proceeds += take * level.price
    filled += take
    remaining -= take
    worstPrice = level.price
  }

  return {
    averagePrice: filled > 0 ? proceeds / filled : 0,
    filledShares: filled,
    worstPrice,
    complete: remaining <= 0,
  }
}

/** Soma de contratos disponíveis do lado da venda até um preço limite. */
export function askDepthUpTo(book: OrderBook, maxPrice: number): number {
  return book.asks
    .filter((level) => level.price <= maxPrice)
    .reduce((total, level) => total + level.size, 0)
}

/** Soma de contratos disponíveis do lado da compra a partir de um preço mínimo. */
export function bidDepthDownTo(book: OrderBook, minPrice: number): number {
  return book.bids
    .filter((level) => level.price >= minPrice)
    .reduce((total, level) => total + level.size, 0)
}
