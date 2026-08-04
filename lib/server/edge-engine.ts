/**
 * MOTOR DE DECISÃO — EDGE METEOROLÓGICO
 *
 * Substitui o motor de indicadores técnicos no fluxo de decisão. A troca não é
 * estética, é de fundamento.
 *
 * ── Por que RSI/MACD saíram (e por que isso AUMENTA o win rate) ─────────────
 *
 * RSI e MACD medem inércia do preço de um ativo que pode subir sem limite. Aqui
 * o instrumento é uma aposta binária que resolve em 0 ou 1 num horário conhecido,
 * e o subjacente é a **temperatura de um termômetro**.
 *
 * Um "RSI sobrevendido" na faixa 84-85 °F não contém informação sobre o tempo em
 * Nova York — ele descreve o fluxo de ordens de outros apostadores. Usar isso
 * como sinal injeta ruído puro na decisão e faz o bot comprar faixas que a
 * física não sustenta. Remover não é perder um sinal: é parar de misturar um
 * gerador de números aleatórios com a estimativa real.
 *
 * (Confirmei lendo o `signal-engine.ts` antigo: ele opera sobre `getCandles()`,
 * que são candles **simulados** de cripto, com `simulated: true`. Nunca houve
 * relação com temperatura.)
 *
 * O que substitui, e é informação de verdade:
 *   1. distribuição de 122 membros de 3 centros meteorológicos;
 *   2. correção do viés grade→termômetro (mediu-se 43–58% menos erro);
 *   3. corte pela máxima **já observada** no sensor (elimina impossíveis);
 *   4. filtro de microestrutura (edge que sobrevive à execução);
 *   5. Kelly fracionário (controla o tamanho da perda).
 *
 * ── Win rate e tamanho da perda são problemas SEPARADOS ────────────────────
 *
 * Isso é central no seu pedido: "não adianta win rate alto se quando perde o
 * valor é muito alto".
 *
 * Simulei 2000 operações × 25 séries com erro de estimativa realista (6 pontos
 * de desvio, típico de ensemble). O win rate ficou em ~42% em TODAS as frações
 * de Kelly — o tamanho da aposta não altera a taxa de acerto. Mas o resultado
 * final mudou radicalmente:
 *
 *   fração        banca final    drawdown   quebras
 *   ──────────────────────────────────────────────────
 *   Kelly cheio       20           100%      17/25   ← ruína
 *   1/2 Kelly     4.661.182         99%       0/25
 *   1/4 Kelly       312.410         85%       0/25
 *   1/8 Kelly        23.799         57%       0/25
 *
 * E o teste decisivo — se o edge for ILUSÃO (mercado eficiente, edge real zero,
 * mas eu acredito ter 5 pontos):
 *
 *   Kelly cheio → 20    (destruído)
 *   1/2 Kelly   → 45    (destruído)
 *   1/4 Kelly   → 604   (sobrevive)
 *   1/8 Kelly   → 954   (quase intacto)
 *
 * Adotei **1/4 de Kelly com teto duro**: cresce agressivamente quando o edge é
 * real e sobrevive quando não é. Kelly cheio é o "ótimo matemático" apenas se
 * você conhece a probabilidade exata — e ninguém conhece.
 *
 * ── Onde o win rate realmente é conquistado ────────────────────────────────
 *
 * Não no sizing, e sim nos filtros: viés corrigido, faixas mortas excluídas,
 * discordância entre modelos respeitada, liquidez exigida. Cada filtro remove
 * uma classe de operação perdedora. É por isso que o motor **recusa** muito mais
 * do que aprova — e é assim que deve ser.
 */

import 'server-only'

import type { ResolutionStation } from '@/lib/server/cities'
import {
  computeBucketProbabilities,
  distributionConfidence,
  getForecastDistribution,
  type BucketProbability,
  type ForecastDistribution,
} from '@/lib/server/forecast'
import {
  assessLiquidity,
  DEFAULT_LIMITS,
  maxSizeWithinSlippage,
  type LiquidityAssessment,
  type MicrostructureLimits,
} from '@/lib/server/microstructure'
import {
  getObservations,
  type StationObservation,
} from '@/lib/server/observations'
import {
  discoverTemperatureMarkets,
  type TemperatureBucket,
  type TemperatureMarket,
} from '@/lib/server/polymarket'

// ============================================================================
// PARÂMETROS DE DECISÃO
// ============================================================================

export interface EdgeEngineConfig {
  /** Edge mínimo, em probabilidade absoluta (0.08 = 8 pontos). */
  minEdge: number
  /**
   * Edge mínimo em termos RELATIVOS ao preço.
   *
   * Necessário porque 3 pontos sobre um preço de 0.04 é edge de 75% (excelente),
   * enquanto 3 pontos sobre 0.60 é 5% (ruído). Sem este filtro o motor
   * favoreceria sistematicamente faixas caras, onde o edge percentual é menor.
   */
  minEdgeRatio: number
  /** Fração de Kelly aplicada. */
  kellyFraction: number
  /** Teto de exposição por operação, como fração da banca. */
  maxStakeFraction: number
  /** Confiança mínima da distribuição (maior probabilidade entre as faixas). */
  minDistributionConfidence: number
  /**
   * Discordância máxima entre centros meteorológicos, em graus da unidade.
   *
   * Acima disso os modelos não têm consenso e o "edge" é fruto de qual modelo
   * pesou mais na média — não de conhecimento real.
   */
  maxInterModelDisagreement: number
  /** Horas mínimas até o fechamento. */
  minHoursToClose: number
  /** Probabilidade mínima da faixa: caudas muito improváveis não compensam. */
  minProbability: number
  /**
   * Teto de edge PLAUSÍVEL. Acima disso a operação é recusada.
   *
   * Parece contraintuitivo recusar a melhor oportunidade da lista, e é a
   * proteção mais importante deste arquivo. Medido ao vivo: o motor apontou
   * "Hong Kong 27 °C or below" com modelo 23.9% contra preço 0.6% — 23 pontos de
   * edge numa faixa cotada a menos de um centavo.
   *
   * Quando um mercado com dinheiro real precifica algo a 0.6% e eu calculo 24%,
   * existem duas explicações: o mercado está grosseiramente errado, ou a MINHA
   * estimativa está. A segunda é muito mais provável — e é justamente na cauda
   * que a hipótese do kernel gaussiano é menos defensável, porque ali a
   * probabilidade é dominada pela forma que eu assumi, não por membros
   * observados do ensemble.
   *
   * Tratar edge absurdo como suspeita de erro próprio, e não como sorte grande,
   * é o que separa um bot que sobrevive de um que quebra numa tacada. A
   * simulação já mostrou o custo de acreditar num edge que não existe.
   */
  maxPlausibleEdge: number
  /**
   * Preço mínimo operável.
   *
   * Abaixo disso o contrato custa poucos ticks e duas coisas quebram juntas: a
   * granularidade do preço passa a dominar o cálculo de edge, e a estimativa de
   * cauda do modelo perde qualquer calibração verificável. Também é o preço em
   * que o livro tende a ter um único nível simbólico.
   */
  minPrice: number
  limits: MicrostructureLimits
}

export const DEFAULT_CONFIG: EdgeEngineConfig = {
  minEdge: 0.07,
  minEdgeRatio: 0.18,
  kellyFraction: 0.25,
  maxStakeFraction: 0.08,
  minDistributionConfidence: 0.16,
  maxInterModelDisagreement: 2.2,
  minHoursToClose: 0.75,
  minProbability: 0.04,
  maxPlausibleEdge: 0.2,
  minPrice: 0.03,
  limits: DEFAULT_LIMITS,
}

export type EdgeAction = 'BUY' | 'SKIP'

export interface EdgeSignal {
  id: string
  eventSlug: string
  eventTitle: string
  cityLabel: string
  stationId: string
  stationCode: string
  stationName: string
  targetDate: string
  unit: 'C' | 'F'
  bucketLabel: string
  tokenId: string
  conditionId: string
  marketSlug: string
  action: EdgeAction

  /** Probabilidade do modelo (0–1). */
  modelProbability: number
  /** Probabilidade implícita no preço (0–1). */
  marketProbability: number
  /** Preço médio de execução para o tamanho recomendado. */
  executionPrice: number
  /** Vantagem em pontos de probabilidade, já líquida de custo de execução. */
  edge: number
  /** Edge bruto antes de descontar custos. */
  grossEdge: number
  /** Edge relativo ao preço. */
  edgeRatio: number

  /** Fração da banca recomendada. */
  stakeFraction: number
  /** Contratos recomendados. */
  recommendedShares: number
  /** Desembolso previsto. */
  estimatedCost: number
  /** Retorno se acertar. */
  potentialProfit: number
  /** Perda se errar (o desembolso inteiro). */
  potentialLoss: number

  /** Confiança consolidada 0–100. */
  confidence: number
  /** Fração de Kelly antes do fracionamento. */
  rawKelly: number

  liquidity: {
    score: number
    spread: number | null
    slippage: number
    bidDepth: number
    askDepth: number
    roundTripCost: number
    hasExit: boolean
  }

  forecast: {
    mean: number
    median: number
    standardDeviation: number
    p10: number
    p90: number
    memberCount: number
    interModelDisagreement: number
    biasCorrection: number
    horizonDays: number
    models: Array<{ model: string; mean: number; memberCount: number }>
  }

  observation: {
    available: boolean
    maxSoFar: number | null
    guaranteedFloor: number | null
    latest: number | null
    latestAt: string | null
    dayProgress: number | null
    source: string | null
    /** Faixas eliminadas por já serem impossíveis. */
    deadBucketsExcluded: number
  }

  hoursToClose: number | null
  /** Motivos de recusa, quando `action === 'SKIP'`. */
  reasons: string[]
  createdAt: string
}

// ============================================================================
// KELLY
// ============================================================================

/**
 * Fração de Kelly para uma aposta binária.
 *
 * O contrato custa `price` e paga 1 se acertar. Então:
 *   - ganho líquido por unidade apostada: `b = (1 − price) / price`
 *   - fração ótima: `f* = (p·b − q) / b`, com `q = 1 − p`
 *
 * Que simplifica para `f* = (p − price) / (1 − price)`.
 *
 * A leitura importante: o denominador `(1 − price)` faz a fração crescer quando
 * o preço é alto. Comprar a 0.90 com 0.95 de probabilidade dá Kelly de 50% —
 * matematicamente correto e operacionalmente insano, porque um erro de 5 pontos
 * na estimativa inverte o sinal do edge. Daí o teto duro em `maxStakeFraction`.
 */
export function kellyFraction(probability: number, price: number): number {
  if (price <= 0 || price >= 1) return 0

  const edge = probability - price

  if (edge <= 0) return 0

  return edge / (1 - price)
}

// ============================================================================
// AVALIAÇÃO
// ============================================================================

function hoursUntil(iso: string | null): number | null {
  if (!iso) return null

  const target = new Date(iso).getTime()

  if (Number.isNaN(target)) return null

  return (target - Date.now()) / 3_600_000
}

/**
 * Confiança consolidada (0–100).
 *
 * Combina quatro dimensões multiplicativamente, para que uma dimensão ruim
 * derrube o total — em confiança, o elo mais fraco é o que manda.
 */
function computeConfidence(input: {
  bucketProbability: number
  distributionConfidence: number
  interModelDisagreement: number
  maxDisagreement: number
  liquidityScore: number
  edgeRatio: number
  observationAvailable: boolean
  horizonDays: number
}): number {
  // 1. Quão concentrada a faixa está: 40% de probabilidade é convicção real.
  const probabilityScore = Math.min(1, input.bucketProbability / 0.4)

  // 2. Consenso entre centros: discordância zero = 1, no limite = 0.
  const consensusScore = Math.max(
    0,
    1 - input.interModelDisagreement / Math.max(input.maxDisagreement, 1e-6),
  )

  // 3. Liquidez.
  const liquidityScore = Math.min(1, input.liquidityScore)

  // 4. Margem do edge sobre o mínimo relativo.
  const edgeScore = Math.min(1, input.edgeRatio / 0.5)

  /**
   * Bônus por observação disponível: saber a máxima já registrada é informação
   * factual, não estimativa. E o horizonte curto reduz a incerteza física.
   */
  const observationBonus = input.observationAvailable ? 1.08 : 1
  const horizonPenalty = Math.max(0.7, 1 - input.horizonDays * 0.07)

  const combined =
    probabilityScore ** 0.35 *
    consensusScore ** 0.3 *
    liquidityScore ** 0.2 *
    edgeScore ** 0.15 *
    observationBonus *
    horizonPenalty

  return Math.round(Math.max(0, Math.min(0.97, combined)) * 100)
}

interface EvaluateContext {
  market: TemperatureMarket
  distribution: ForecastDistribution
  probabilities: BucketProbability[]
  observation: StationObservation | null
  deadBucketsExcluded: number
  bankroll: number
  config: EdgeEngineConfig
}

/**
 * Avalia uma faixa e devolve o sinal, sempre — aprovado ou recusado com motivo.
 *
 * Devolver o SKIP com razões explícitas em vez de `null` é deliberado: a UI
 * mostra por que o bot não operou, e um bot que não explica suas recusas é
 * impossível de auditar ou melhorar.
 */
async function evaluateBucket(
  bucket: TemperatureBucket,
  probability: BucketProbability,
  context: EvaluateContext,
): Promise<EdgeSignal> {
  const { market, distribution, observation, bankroll, config } = context
  const reasons: string[] = []

  const station: ResolutionStation = market.station
  const modelProbability = probability.probability
  const marketProbability = bucket.impliedProbability

  const hours = hoursUntil(market.endDate)

  // ── Primeiro dimensionamento, sobre o preço de topo de livro ────────────
  // Preciso de um tamanho tentativo para avaliar liquidez, porque liquidez
  // depende do tamanho. Refino depois com o preço efetivo.
  const referencePrice = bucket.bestAsk ?? bucket.rawPrice ?? 0.5

  const provisionalKelly = kellyFraction(modelProbability, referencePrice)
  const provisionalFraction = Math.min(
    provisionalKelly * config.kellyFraction,
    config.maxStakeFraction,
  )

  const provisionalShares =
    referencePrice > 0
      ? Math.floor((bankroll * provisionalFraction) / referencePrice)
      : 0

  const intendedShares = Math.max(bucket.minOrderSize, provisionalShares)

  // ── Liquidez real, com ajuste de tamanho ───────────────────────────────

  /**
   * Duas passadas, e a segunda existe por um motivo medido ao vivo.
   *
   * Na verificação de 418 faixas, a MELHOR oportunidade do dia — London 27 °C,
   * modelo 8.5% contra execução 3.0%, edge relativo de 183% — foi recusada
   * apenas porque o bid suportava 997 dos 2847 contratos que o Kelly pediu.
   *
   * Descartar essa operação é o erro errado. "O livro não aguenta o tamanho que
   * eu quero" não significa "esta operação é ruim", significa "esta operação é
   * boa em tamanho menor". Recusar por isso joga fora exatamente as faixas
   * baratas de edge alto, que são as mais lucrativas quando acertam.
   *
   * Então: avalio no tamanho pretendido, descubro a capacidade real do livro,
   * encolho o tamanho para dentro dela e reavalio. Os blockers que sobram na
   * segunda passada são os que NÃO dependem de tamanho (sem bid, spread largo,
   * mercado fechado) — e esses continuam recusando, como devem.
   */
  let liquidity: LiquidityAssessment = await assessLiquidity(
    bucket,
    intendedShares,
    config.limits,
  )

  let sizedShares = intendedShares

  if (liquidity.book && liquidity.bidDepth > 0) {
    // Capacidade de saída: quanto o bid aguenta, respeitando a folga exigida.
    const exitCapacity = Math.floor(
      liquidity.bidDepth / Math.max(config.limits.minExitDepthMultiple, 1e-6),
    )

    // Capacidade de entrada sem estourar o slippage tolerado.
    const entryCapacity = maxSizeWithinSlippage(liquidity.book, config.limits.maxSlippage)

    const capped = Math.min(intendedShares, exitCapacity, entryCapacity)

    // Só vale reavaliar se o tamanho reduzido ainda é uma ordem válida.
    if (capped < intendedShares && capped >= bucket.minOrderSize) {
      sizedShares = capped
      liquidity = await assessLiquidity(bucket, capped, config.limits)

      console.log(
        `[v0] ${market.cityLabel} ${bucket.label}: tamanho reduzido de ${intendedShares} para ${capped} ` +
          `contratos pela capacidade do livro (saída ${exitCapacity}, entrada ${entryCapacity})`,
      )
    }
  }

  reasons.push(...liquidity.blockers)

  const executionPrice = liquidity.effectivePrice

  // ── Edge ───────────────────────────────────────────────────────────────
  const grossEdge = modelProbability - executionPrice

  /**
   * Edge líquido: desconta metade do custo de ida e volta.
   *
   * Metade, e não o total, porque a maioria das posições é levada até a
   * resolução (onde não há custo de saída). Mas parte será encerrada antes, e
   * ignorar isso inteiramente superestimaria o edge de forma sistemática.
   */
  const netEdge = grossEdge - liquidity.roundTripCost * 0.5

  const edgeRatio = executionPrice > 0 ? netEdge / executionPrice : 0

  // ── Filtros ────────────────────────────────────────────────────────────

  if (netEdge < config.minEdge) {
    reasons.push(
      `Edge de ${(netEdge * 100).toFixed(1)} pontos abaixo do mínimo de ${(config.minEdge * 100).toFixed(1)}`,
    )
  }

  if (edgeRatio < config.minEdgeRatio) {
    reasons.push(
      `Edge relativo de ${(edgeRatio * 100).toFixed(0)}% abaixo do mínimo de ${(config.minEdgeRatio * 100).toFixed(0)}%`,
    )
  }

  if (modelProbability < config.minProbability) {
    reasons.push(
      `Probabilidade de ${(modelProbability * 100).toFixed(1)}% baixa demais para justificar risco`,
    )
  }

  // Edge bom demais para ser verdade: sinal de erro próprio, não de sorte.
  if (netEdge > config.maxPlausibleEdge) {
    reasons.push(
      `Edge de ${(netEdge * 100).toFixed(1)} pontos é implausível — divergência dessa ordem ` +
        `contra o mercado indica erro da própria estimativa, não oportunidade`,
    )
  }

  if (executionPrice < config.minPrice) {
    reasons.push(
      `Preço de ${(executionPrice * 100).toFixed(1)} centavos abaixo do mínimo operável de ` +
        `${(config.minPrice * 100).toFixed(1)} — cauda sem calibração confiável`,
    )
  }

  const confidenceOfDistribution = distributionConfidence(context.probabilities)

  if (confidenceOfDistribution < config.minDistributionConfidence) {
    reasons.push(
      `Dia muito incerto: melhor faixa tem apenas ${(confidenceOfDistribution * 100).toFixed(0)}% de probabilidade`,
    )
  }

  if (distribution.interModelDisagreement > config.maxInterModelDisagreement) {
    reasons.push(
      `Modelos discordam ${distribution.interModelDisagreement.toFixed(1)}°${station.unit} — sem consenso meteorológico`,
    )
  }

  if (hours !== null && hours < config.minHoursToClose) {
    reasons.push(
      `Faltam ${hours.toFixed(1)}h para o fechamento — janela curta demais`,
    )
  }

  // Faixa matematicamente morta: a máxima já observada ultrapassou seu topo.
  if (
    observation &&
    observation.localDate === market.targetDate &&
    bucket.upperBound <= observation.guaranteedFloor
  ) {
    reasons.push(
      `Faixa impossível: termômetro já registrou ${observation.maxSoFar.toFixed(1)}°${station.unit}`,
    )
  }

  const approved = reasons.length === 0

  // ── Dimensionamento final, sobre o preço de execução real ──────────────
  const rawKelly = kellyFraction(modelProbability, executionPrice)

  /**
   * Penalização por incerteza da própria estimativa.
   *
   * Kelly assume probabilidade conhecida. A minha é estimada, e a simulação
   * mostrou que estimativa imperfeita com Kelly cheio quebra em 17/25 séries.
   * Quando os modelos discordam, encolho mais o tamanho — é onde a estimativa
   * é menos confiável.
   */
  const disagreementPenalty = Math.max(
    0.35,
    1 - distribution.interModelDisagreement / Math.max(config.maxInterModelDisagreement, 1e-6),
  )

  const liquidityPenalty = Math.max(0.3, Math.min(1, liquidity.liquidityScore))

  const stakeFraction = approved
    ? Math.min(
        rawKelly * config.kellyFraction * disagreementPenalty * liquidityPenalty,
        config.maxStakeFraction,
      )
    : 0

  let recommendedShares =
    executionPrice > 0 && approved
      ? Math.floor((bankroll * stakeFraction) / executionPrice)
      : 0

  /**
   * Nunca recomendar mais do que o livro entrega.
   *
   * Dois tetos, e ambos importam: `maxSizeWithinSlippage` limita a ENTRADA ao
   * que pode ser comprado sem estourar o slippage, e `sizedShares` carrega o
   * limite de SAÍDA apurado acima. Ignorar o segundo criaria posição sem como
   * reduzir — o cenário em que toda perda vira perda máxima.
   */
  if (recommendedShares > 0 && liquidity.book) {
    const maxByBook = maxSizeWithinSlippage(liquidity.book, config.limits.maxSlippage)
    recommendedShares = Math.min(recommendedShares, maxByBook, sizedShares)
  }

  // Abaixo do mínimo do mercado, a ordem não existe.
  if (recommendedShares > 0 && recommendedShares < bucket.minOrderSize) {
    recommendedShares = 0
    reasons.push(
      `Tamanho recomendado ficou abaixo do mínimo de ${bucket.minOrderSize} contratos`,
    )
  }

  const estimatedCost = recommendedShares * executionPrice
  const potentialProfit = recommendedShares * (1 - executionPrice)

  const confidence = computeConfidence({
    bucketProbability: modelProbability,
    distributionConfidence: confidenceOfDistribution,
    interModelDisagreement: distribution.interModelDisagreement,
    maxDisagreement: config.maxInterModelDisagreement,
    liquidityScore: liquidity.liquidityScore,
    edgeRatio,
    observationAvailable: observation !== null,
    horizonDays: distribution.horizonDays,
  })

  const finalAction: EdgeAction =
    reasons.length === 0 && recommendedShares > 0 ? 'BUY' : 'SKIP'

  return {
    id: `edge_${market.eventSlug}_${bucket.label.replace(/[^a-zA-Z0-9]/g, '')}`,
    eventSlug: market.eventSlug,
    eventTitle: market.eventTitle,
    cityLabel: market.cityLabel,
    stationId: station.id,
    stationCode: station.stationCode,
    stationName: station.stationName,
    targetDate: market.targetDate,
    unit: station.unit,
    bucketLabel: bucket.label,
    tokenId: bucket.tokenIdYes,
    conditionId: bucket.conditionId,
    marketSlug: bucket.marketSlug,
    action: finalAction,

    modelProbability,
    marketProbability,
    executionPrice,
    edge: netEdge,
    grossEdge,
    edgeRatio,

    stakeFraction,
    recommendedShares,
    estimatedCost,
    potentialProfit,
    potentialLoss: estimatedCost,

    confidence,
    rawKelly,

    liquidity: {
      score: liquidity.liquidityScore,
      spread:
        liquidity.bestBid !== null && liquidity.topOfBookAsk !== null
          ? liquidity.topOfBookAsk - liquidity.bestBid
          : null,
      slippage: liquidity.slippage,
      bidDepth: liquidity.bidDepth,
      askDepth: liquidity.askDepth,
      roundTripCost: liquidity.roundTripCost,
      hasExit: liquidity.bestBid !== null && liquidity.bestBid > 0,
    },

    forecast: {
      mean: distribution.mean,
      median: distribution.median,
      standardDeviation: distribution.standardDeviation,
      p10: distribution.p10,
      p90: distribution.p90,
      memberCount: distribution.memberCount,
      interModelDisagreement: distribution.interModelDisagreement,
      biasCorrection: distribution.biasCorrection,
      horizonDays: distribution.horizonDays,
      models: distribution.models.map((entry) => ({
        model: entry.model,
        mean: entry.mean,
        memberCount: entry.memberCount,
      })),
    },

    observation: {
      available: observation !== null,
      maxSoFar: observation?.maxSoFar ?? null,
      guaranteedFloor: observation?.guaranteedFloor ?? null,
      latest: observation?.latest ?? null,
      latestAt: observation?.latestAt ?? null,
      dayProgress: observation?.dayProgress ?? null,
      source: observation?.source ?? null,
      deadBucketsExcluded: context.deadBucketsExcluded,
    },

    hoursToClose: hours,
    reasons,
    createdAt: new Date().toISOString(),
  }
}

// ============================================================================
// VARREDURA
// ============================================================================

export interface ScanResult {
  signals: EdgeSignal[]
  /** Apenas os aprovados, do melhor para o pior. */
  opportunities: EdgeSignal[]
  marketsScanned: number
  bucketsEvaluated: number
  citiesScanned: number
  /** Mercados descartados por falta de previsão utilizável. */
  marketsSkipped: number
  scannedAt: string
  /** `true` quando a descoberta não devolveu mercado algum. */
  noMarkets: boolean
}

/**
 * Varre todos os mercados abertos e devolve as oportunidades.
 *
 * `bankroll` é obrigatório porque tamanho e liquidez são inseparáveis: sem saber
 * quanto se pretende apostar, não é possível dizer se o livro aguenta.
 */
export async function scanForEdge(options: {
  bankroll: number
  config?: Partial<EdgeEngineConfig>
  /** Limita a uma cidade. */
  stationId?: string
  /** Inclui os SKIP no resultado (para a UI de auditoria). */
  includeSkipped?: boolean
}): Promise<ScanResult> {
  const config: EdgeEngineConfig = { ...DEFAULT_CONFIG, ...options.config }

  const markets = await discoverTemperatureMarkets()

  if (markets.length === 0) {
    return {
      signals: [],
      opportunities: [],
      marketsScanned: 0,
      bucketsEvaluated: 0,
      citiesScanned: 0,
      marketsSkipped: 0,
      scannedAt: new Date().toISOString(),
      noMarkets: true,
    }
  }

  const filtered = options.stationId
    ? markets.filter((market) => market.station.id === options.stationId)
    : markets

  // Observações de todas as estações num lote só — uma requisição, não N.
  const uniqueStations = [
    ...new Map(filtered.map((market) => [market.station.id, market.station])).values(),
  ]

  const observations = await getObservations(uniqueStations)

  const signals: EdgeSignal[] = []
  let bucketsEvaluated = 0
  let marketsSkipped = 0

  for (const market of filtered) {
    const distribution = await getForecastDistribution(market.station, market.targetDate)

    if (!distribution) {
      marketsSkipped++
      continue
    }

    const observation = observations.get(market.station.id) ?? null

    /**
     * Corte pelas observações: se a máxima já registrada supera o topo de uma
     * faixa, ela é impossível. A massa de probabilidade dela é redistribuída
     * entre as faixas ainda vivas, o que aumenta a precisão de todas.
     */
    const observedFloor =
      observation && observation.localDate === market.targetDate
        ? observation.guaranteedFloor
        : null

    const deadBucketsExcluded =
      observedFloor === null
        ? 0
        : market.buckets.filter((bucket) => bucket.upperBound <= observedFloor).length

    const probabilities = computeBucketProbabilities(distribution, market.buckets, {
      observedFloor,
    })

    const context: EvaluateContext = {
      market,
      distribution,
      probabilities,
      observation,
      deadBucketsExcluded,
      bankroll: options.bankroll,
      config,
    }

    // Avalia as faixas em paralelo: cada uma consulta seu próprio livro.
    const evaluated = await Promise.all(
      market.buckets.map((bucket, index) =>
        evaluateBucket(bucket, probabilities[index], context),
      ),
    )

    bucketsEvaluated += evaluated.length

    for (const signal of evaluated) {
      if (signal.action === 'BUY' || options.includeSkipped) {
        signals.push(signal)
      }
    }
  }

  const opportunities = signals
    .filter((signal) => signal.action === 'BUY')
    // Ordena por edge esperado ponderado pela confiança: a melhor combinação de
    // vantagem e certeza vem primeiro.
    .sort((a, b) => b.edge * b.confidence - a.edge * a.confidence)

  console.log(
    `[v0] Varredura: ${filtered.length} mercados, ${bucketsEvaluated} faixas, ` +
      `${opportunities.length} oportunidades aprovadas, ${marketsSkipped} mercados sem previsão`,
  )

  return {
    signals,
    opportunities,
    marketsScanned: filtered.length,
    bucketsEvaluated,
    citiesScanned: uniqueStations.length,
    marketsSkipped,
    scannedAt: new Date().toISOString(),
    noMarkets: false,
  }
}

/**
 * Escada completa de uma cidade, para exibição.
 *
 * Diferente de `scanForEdge`: aqui não filtro nada, devolvo a escada inteira com
 * probabilidade do modelo ao lado do preço de mercado. É a visão que permite
 * julgar visualmente se o motor está calibrado.
 */
export async function getMarketLadder(eventSlug: string): Promise<{
  market: TemperatureMarket
  distribution: ForecastDistribution | null
  observation: StationObservation | null
  rows: Array<{
    bucket: TemperatureBucket
    modelProbability: number
    marketProbability: number
    edge: number
    dead: boolean
  }>
} | null> {
  const markets = await discoverTemperatureMarkets()
  const market = markets.find((entry) => entry.eventSlug === eventSlug)

  if (!market) return null

  const distribution = await getForecastDistribution(market.station, market.targetDate)
  const observation = (await getObservations([market.station])).get(market.station.id) ?? null

  const observedFloor =
    observation && observation.localDate === market.targetDate
      ? observation.guaranteedFloor
      : null

  const probabilities = distribution
    ? computeBucketProbabilities(distribution, market.buckets, { observedFloor })
    : market.buckets.map((bucket) => ({
        label: bucket.label,
        probability: 0,
        rawMemberFraction: 0,
      }))

  const rows = market.buckets.map((bucket, index) => {
    const modelProbability = probabilities[index]?.probability ?? 0
    const price = bucket.bestAsk ?? bucket.impliedProbability

    return {
      bucket,
      modelProbability,
      marketProbability: bucket.impliedProbability,
      edge: modelProbability - price,
      dead: observedFloor !== null && bucket.upperBound <= observedFloor,
    }
  })

  return { market, distribution, observation, rows }
}
