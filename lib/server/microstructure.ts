/**
 * MICROESTRUTURA: O EDGE QUE SOBREVIVE À EXECUÇÃO
 *
 * Um edge que existe na planilha e não existe no livro de ofertas é prejuízo com
 * aparência de oportunidade. Este módulo é o filtro entre os dois.
 *
 * ── O erro clássico que este arquivo evita ──────────────────────────────────
 *
 * O jeito ingênuo de calcular edge é `probabilidade − bestAsk`. O problema:
 * `bestAsk` é só o **melhor preço do topo do livro**, e não diz nada sobre
 * quantos contratos existem naquele preço.
 *
 * Exemplo concreto, com números que vi nesses mercados. A faixa está a 0.35 e eu
 * calculo 45% de probabilidade — edge aparente de 10 pontos. Mas o livro é:
 *
 *     0.35 →  8 contratos
 *     0.41 → 20 contratos
 *     0.52 → 60 contratos
 *
 * Comprar 100 contratos custa em média ~0.48, não 0.35. O edge real é 45% − 48%
 * = **negativo**. A operação que parecia boa perde dinheiro, e perde por um
 * motivo que nenhum indicador de preço mostraria.
 *
 * Por isso todo edge aqui é calculado sobre o **preço médio de varredura** do
 * volume que eu realmente pretendo comprar.
 *
 * ── O risco que mais destrói banca: posição sem saída ───────────────────────
 *
 * Verifiquei ao vivo faixas com `bestBid: undefined`. Isso significa: não existe
 * comprador. Se eu entrar numa faixa assim e a previsão mudar, não há como
 * reduzir a perda — a posição fica presa até resolver em zero. Perda total.
 *
 * Isso ataca exatamente sua preocupação: "não adianta win rate alto se quando
 * perde o valor é muito alto". Uma posição ilíquida transforma toda perda em
 * perda máxima. Por isso, sem bid, não há sinal — por atraente que o edge seja.
 *
 * ── Custos que a maioria dos bots esquece ──────────────────────────────────
 *
 * A Polymarket não cobra taxa de negociação nos mercados de previsão, mas o
 * custo real de entrar e sair é o **spread**: você compra no ask e sairia no
 * bid. Num mercado com spread de 4 centavos, a ida e volta custa 4 pontos de
 * probabilidade. Um edge de 3 pontos é, na prática, negativo. Isso entra
 * explicitamente na avaliação.
 */

import 'server-only'

import {
  askDepthUpTo,
  bidDepthDownTo,
  getOrderBook,
  simulateBuy,
  simulateSell,
  type OrderBook,
  type TemperatureBucket,
} from '@/lib/server/polymarket'

/**
 * Qualidade de execução de uma faixa para um tamanho pretendido.
 */
export interface LiquidityAssessment {
  tokenId: string
  /** Preço médio pago varrendo o livro para o tamanho desejado. */
  effectivePrice: number
  /** Melhor preço do topo do livro (referência). */
  topOfBookAsk: number | null
  /** Quanto o preço médio piora vs. o topo, em pontos de probabilidade. */
  slippage: number
  /** Contratos que o livro consegue entregar. */
  fillableShares: number
  /** O livro suporta o tamanho inteiro? */
  completeFill: boolean
  /** Melhor bid — a saída. `null` significa ausência de saída. */
  bestBid: number | null
  /** Preço médio recebido ao liquidar o tamanho pretendido. */
  exitPrice: number
  /** Custo de ida e volta, em pontos de probabilidade. */
  roundTripCost: number
  /** Profundidade total no ask até um preço razoável. */
  askDepth: number
  /** Profundidade total no bid — capacidade de saída. */
  bidDepth: number
  /** Nota de liquidez 0–1, usada para modular o tamanho da posição. */
  liquidityScore: number
  /** Motivos de reprovação. Vazio = aprovado. */
  blockers: string[]
  book: OrderBook | null
}

/** Parâmetros de tolerância. Valores default deliberadamente conservadores. */
export interface MicrostructureLimits {
  /** Spread máximo aceitável (em unidades de probabilidade, 0–1). */
  maxSpread: number
  /** Slippage máximo tolerado sobre o topo do livro. */
  maxSlippage: number
  /**
   * Múltiplo do tamanho pretendido que o bid deve suportar.
   *
   * Exigir 1.0 seria arriscado: o bid visível agora pode sumir. Exigir folga
   * garante que a saída existe mesmo se parte do livro evaporar.
   */
  minExitDepthMultiple: number
}

export const DEFAULT_LIMITS: MicrostructureLimits = {
  maxSpread: 0.06,
  maxSlippage: 0.035,
  minExitDepthMultiple: 0.6,
}

/**
 * Avalia se e a que preço uma faixa pode ser comprada.
 *
 * `intendedShares` é essencial: liquidez não é uma propriedade do mercado, é uma
 * relação entre o mercado e o **seu tamanho**. O mesmo livro é líquido para 20
 * contratos e ilíquido para 2000.
 */
export async function assessLiquidity(
  bucket: TemperatureBucket,
  intendedShares: number,
  limits: MicrostructureLimits = DEFAULT_LIMITS,
): Promise<LiquidityAssessment> {
  const blockers: string[] = []

  const book = await getOrderBook(bucket.tokenIdYes)

  // Sem livro não há avaliação possível. Recusar é a única resposta segura:
  // assumir que o `bestAsk` da Gamma basta é como comprar no escuro.
  if (!book || book.asks.length === 0) {
    return {
      tokenId: bucket.tokenIdYes,
      effectivePrice: bucket.bestAsk ?? 1,
      topOfBookAsk: bucket.bestAsk,
      slippage: 0,
      fillableShares: 0,
      completeFill: false,
      bestBid: bucket.bestBid,
      exitPrice: 0,
      roundTripCost: 1,
      askDepth: 0,
      bidDepth: 0,
      liquidityScore: 0,
      blockers: ['Livro de ofertas indisponível ou sem vendedores'],
      book,
    }
  }

  const topAsk = book.asks[0].price
  const topBid = book.bids.length > 0 ? book.bids[0].price : null

  const buy = simulateBuy(book, intendedShares)
  const sell = simulateSell(book, intendedShares)

  const effectivePrice = buy.filledShares > 0 ? buy.averagePrice : topAsk
  const slippage = effectivePrice - topAsk

  const spread = topBid !== null ? topAsk - topBid : null

  /**
   * Custo de ida e volta: pago no ask médio, recebo no bid médio.
   *
   * É o custo real de estar errado e precisar sair, e precisa ser comparado com
   * o edge antes de qualquer decisão.
   */
  const roundTripCost =
    sell.filledShares > 0 ? effectivePrice - sell.averagePrice : 1

  const askDepth = askDepthUpTo(book, Math.min(1, topAsk + 0.05))
  const bidDepth = topBid !== null ? bidDepthDownTo(book, Math.max(0, topBid - 0.05)) : 0

  // ── Reprovações ────────────────────────────────────────────────────────

  if (!bucket.acceptingOrders) {
    blockers.push('Mercado não está aceitando ordens')
  }

  if (bucket.closed || !bucket.active) {
    blockers.push('Mercado fechado ou inativo')
  }

  if (topBid === null || topBid <= 0) {
    // O mais importante da lista: sem comprador, toda perda vira perda total.
    blockers.push('Sem bid — a posição não teria saída')
  }

  if (spread !== null && spread > limits.maxSpread) {
    blockers.push(
      `Spread de ${(spread * 100).toFixed(1)} pontos acima do limite de ${(limits.maxSpread * 100).toFixed(1)}`,
    )
  }

  if (!buy.complete) {
    blockers.push(
      `Livro suporta apenas ${buy.filledShares.toFixed(0)} dos ${intendedShares.toFixed(0)} contratos pretendidos`,
    )
  }

  if (slippage > limits.maxSlippage) {
    blockers.push(
      `Slippage de ${(slippage * 100).toFixed(1)} pontos acima do limite de ${(limits.maxSlippage * 100).toFixed(1)}`,
    )
  }

  if (bidDepth < intendedShares * limits.minExitDepthMultiple) {
    blockers.push(
      `Saída insuficiente: bid suporta ${bidDepth.toFixed(0)} contratos, exigido ${(intendedShares * limits.minExitDepthMultiple).toFixed(0)}`,
    )
  }

  if (intendedShares < bucket.minOrderSize) {
    blockers.push(
      `Tamanho ${intendedShares.toFixed(0)} abaixo do mínimo de ${bucket.minOrderSize} contratos`,
    )
  }

  // ── Nota de liquidez ───────────────────────────────────────────────────

  /**
   * Três componentes multiplicativos, todos em 0–1. Multiplicar (em vez de
   * somar) faz com que uma dimensão ruim derrube a nota inteira — que é o
   * comportamento correto: liquidez boa exige que *nada* esteja ruim.
   */
  const spreadScore =
    spread === null ? 0 : Math.max(0, 1 - spread / Math.max(limits.maxSpread, 1e-6))

  const slippageScore = Math.max(
    0,
    1 - Math.max(0, slippage) / Math.max(limits.maxSlippage, 1e-6),
  )

  const exitScore = Math.min(1, bidDepth / Math.max(intendedShares, 1))

  const liquidityScore = spreadScore * slippageScore * exitScore

  return {
    tokenId: bucket.tokenIdYes,
    effectivePrice,
    topOfBookAsk: topAsk,
    slippage,
    fillableShares: buy.filledShares,
    completeFill: buy.complete,
    bestBid: topBid,
    exitPrice: sell.filledShares > 0 ? sell.averagePrice : 0,
    roundTripCost,
    askDepth,
    bidDepth,
    liquidityScore,
    blockers,
    book,
  }
}

/**
 * Maior tamanho comprável sem exceder um slippage alvo.
 *
 * Usado para **reduzir** uma posição ao que o livro aceita, em vez de descartar
 * a oportunidade inteira. Um edge bom num livro raso ainda vale a pena — em
 * tamanho menor.
 */
export function maxSizeWithinSlippage(
  book: OrderBook,
  maxSlippage: number,
): number {
  if (book.asks.length === 0) return 0

  const topAsk = book.asks[0].price
  const priceCeiling = topAsk + maxSlippage

  let shares = 0
  let cost = 0

  for (const level of book.asks) {
    const candidateShares = shares + level.size
    const candidateCost = cost + level.size * level.price

    // Para no nível em que o preço MÉDIO estouraria o teto.
    if (candidateShares > 0 && candidateCost / candidateShares > priceCeiling) {
      // Aproveita parcialmente este nível, se ainda couber alguma coisa.
      const affordable = (priceCeiling * shares - cost) / (level.price - priceCeiling)

      if (Number.isFinite(affordable) && affordable > 0) {
        shares += Math.max(0, affordable)
      }

      break
    }

    shares = candidateShares
    cost = candidateCost
  }

  return Math.floor(shares)
}
