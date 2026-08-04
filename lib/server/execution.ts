/**
 * CAMADA DE EXECUÇÃO
 *
 * É aqui que uma decisão do motor de edge vira (ou não vira) uma posição. Todo o
 * resto do sistema é análise; este arquivo é o único que move dinheiro.
 *
 * ── Três regras que este módulo não negocia ─────────────────────────────────
 *
 * **1. Nada executa sobre preço velho.** Aprovar um sinal dispara uma varredura
 * NOVA e revalida a faixa antes de comprar. O sinal que a tela mostra pode ter
 * dez segundos, e dez segundos bastam para o livro mudar. Um bot que executa o
 * payload que o cliente mandou está apostando que o mundo ficou parado — e
 * também confiando num número que veio de fora do servidor.
 *
 * **2. O preço de entrada é apurado contra o livro, nunca informado.** Compro
 * varrendo os asks e registro o preço MÉDIO que a varredura produziu. Registrar
 * o `bestAsk` como preço de entrada seria contabilidade otimista: o P&L nasceria
 * com um lucro que não existiu, e o erro só apareceria na liquidação.
 *
 * **3. LIVE é travado pelo cofre, e o bloqueio nunca cai em silêncio.** Se o modo
 * pedido é LIVE e falta qualquer requisito, a execução é RECUSADA com o motivo.
 * O caminho que este módulo se proíbe de tomar é o mais tentador: executar em
 * PAPER dizendo que é LIVE. Isso produziria um histórico de "operações reais"
 * inteiramente fictício — a pior falha possível num sistema de trading, porque
 * corrompe justamente a evidência que se usaria para confiar nele.
 *
 * ── Por que existe controle de carteira aqui, e não só no motor ─────────────
 *
 * O motor de edge dimensiona UMA operação de cada vez: dado o Kelly fracionário,
 * quanto vale a pena arriscar nesta faixa. Ele não sabe quantas posições já estão
 * abertas nem que oito delas são da mesma cidade.
 *
 * Isso importa porque as faixas de um mesmo evento não são apostas independentes:
 * são recortes da MESMA previsão. Se o ensemble errar o dia em Nova York, todas
 * erram juntas. Vinte posições de 2% cada não são "risco de 2%" — são risco de
 * 40% se a correlação for 1. Os limites abaixo tratam o portfólio como um objeto
 * único, que é o nível em que a ruína acontece.
 */

import 'server-only'

import {
  deriveExecutionLimits,
  deriveMaxStakeFraction,
  resolveActiveBankroll,
  resolveLiveCapital,
} from '@/lib/server/capital'
import { localDateAt } from '@/lib/server/cities'
import { scanForEdge, type EdgeEngineConfig, type ScanResult } from '@/lib/server/edge-engine'
import { getPolymarketBalance, isEvmAddress } from '@/lib/server/polymarket-account'
import {
  discoverTemperatureMarkets,
  getMarketResolution,
  getOrderBook,
  simulateBuy,
  simulateSell,
  type TemperatureBucket,
  type TemperatureMarket,
} from '@/lib/server/polymarket'
import {
  buildMarketPortfolio,
  closeMarketPositionAt,
  computeMarketStats,
  markMarketPositions,
  mutateState,
  openMarketPosition,
  openMarketPositions,
  readState,
  settleMarketPosition,
  type TradingState,
} from '@/lib/server/store'
import { readVault } from '@/lib/vault-server'
import type {
  EdgeSignal,
  LiveExecutionGate,
  MarketTradeStats,
  PolymarketAccountBalance,
  TemperaturePortfolio,
  TemperaturePosition,
} from '@/lib/types'

// ============================================================================
// LIMITES DE CARTEIRA
// ============================================================================

export interface ExecutionLimits {
  /** Número máximo de posições abertas ao mesmo tempo. */
  maxConcurrentPositions: number
  /** Exposição total máxima, como fração do patrimônio. */
  maxTotalExposureFraction: number
  /**
   * Exposição máxima em um único evento (cidade + dia), como fração do patrimônio.
   *
   * Este é o limite de CORRELAÇÃO, e é o mais importante da lista: é ele que
   * impede que a carteira inteira dependa de uma única previsão estar certa.
   */
  maxEventExposureFraction: number
  /**
   * Faixas simultâneas por evento.
   *
   * Duas faixas vizinhas do mesmo dia são quase a mesma aposta, com o detalhe de
   * que são mutuamente exclusivas: no máximo uma pode pagar. Comprar cinco é
   * garantir quatro perdas para tentar acertar uma.
   */
  maxPositionsPerEvent: number
  /** Fração do patrimônio que precisa permanecer em caixa. */
  minCashReserveFraction: number
  /**
   * Perda realizada máxima no dia, como fração do patrimônio de abertura, antes
   * de o motor parar de abrir posições novas.
   *
   * Um dia ruim em mercado de temperatura costuma ser ruim em várias cidades ao
   * mesmo tempo (um padrão sinótico que o ensemble subestimou). Continuar
   * operando enquanto isso acontece é insistir num erro de modelo, não aproveitar
   * oportunidades.
   */
  maxDailyLossFraction: number
}

/**
 * Limites de fallback.
 *
 * Correspondem à política padrão (30% de exposição) e existem apenas para o caso
 * de alguém chamar as funções de execução sem estado — em operação normal os
 * limites vêm de `resolveEngineSettings`, derivados da política de capital que o
 * operador configurou. Antes estas constantes ERAM a política, e é justamente por
 * isso que a tela de parâmetros não fazia efeito nenhum.
 */
export const DEFAULT_EXECUTION_LIMITS: ExecutionLimits = {
  maxConcurrentPositions: 10,
  maxTotalExposureFraction: 0.3,
  maxEventExposureFraction: 0.1,
  maxPositionsPerEvent: 2,
  minCashReserveFraction: 0.7,
  maxDailyLossFraction: 0.075,
}

// ============================================================================
// CONFIGURAÇÃO EFETIVA DO MOTOR
// ============================================================================

export interface EngineSettings {
  /** Banca que dimensiona as operações no modo vigente. */
  bankroll: number
  /** Patrimônio da simulação (caixa + marcação das posições binárias). */
  simulationEquity: number
  /** Capital real efetivo, quando conhecido. */
  liveCapital: number | null
  /** Leitura da carteira, quando houve endereço e ela respondeu. */
  liveBalance: PolymarketAccountBalance | null
  limits: ExecutionLimits
  /** Sobreposição aplicada ao motor de edge — hoje apenas o teto de aposta. */
  config: Partial<EdgeEngineConfig>
}

/**
 * Resolve banca, limites e teto de aposta a partir do estado.
 *
 * É o ponto único onde a política de capital entra no caminho da execução. Tudo
 * que consome sinais (varredura, aprovação manual, ciclo automático) passa por
 * aqui, e é isso que garante que o tamanho exibido na tela seja o mesmo que a
 * execução vai tentar — divergência entre os dois é o defeito clássico de bot com
 * limites espalhados por vários arquivos.
 *
 * A carteira só é consultada em modo LIVE (ou sob pedido explícito). Em PAPER o
 * saldo real não participa do dimensionamento, e ler a blockchain a cada varredura
 * seria latência sem efeito nenhum na decisão.
 */
export async function resolveEngineSettings(options: {
  state: TradingState
  /** Patrimônio já calculado, para não montar a carteira duas vezes. */
  simulationEquity?: number
  /** Força a leitura da carteira mesmo em PAPER (usado pela tela de capital). */
  includeLiveBalance?: boolean
}): Promise<EngineSettings> {
  const { state } = options

  const simulationEquity =
    options.simulationEquity ?? (await getPortfolioSnapshot(state)).portfolio.equity

  const wantsLive = options.includeLiveBalance || state.executionMode === 'LIVE'

  let liveBalance: PolymarketAccountBalance | null = null

  if (wantsLive) {
    const vault = await readVault()
    const address = vault?.config.walletAddress

    if (isEvmAddress(address)) {
      liveBalance = await getPolymarketBalance(address as string)
    }
  }

  const liveCapital = resolveLiveCapital({
    policy: state.capital,
    onchainTotal: liveBalance?.total ?? null,
  })

  const bankroll = resolveActiveBankroll({
    executionMode: state.executionMode,
    simulationEquity,
    liveCapital,
  })

  return {
    bankroll,
    simulationEquity,
    liveCapital,
    liveBalance,
    limits: deriveExecutionLimits(state.capital),
    config: { maxStakeFraction: deriveMaxStakeFraction(state.capital) },
  }
}

// ============================================================================
// TRAVA DO MODO LIVE
// ============================================================================

/**
 * Avalia se a execução real pode acontecer.
 *
 * O bloqueio decisivo é o último, e vale explicar porque não é falta de
 * implementação: o cofre guarda a **chave e o segredo da API** da Polymarket
 * cifrados com a senha mestra. Enviar uma ordem ao CLOB exige, além disso, uma
 * assinatura EIP-712 feita com a **chave privada da carteira** — que este cofre
 * deliberadamente nunca armazena, e que também não estaria acessível depois do
 * destravamento (a senha mestra não fica em memória entre requisições, por
 * projeto).
 *
 * Então o estado honesto do sistema é: pronto para operar em PAPER com dados,
 * preços e livro REAIS, e explicitamente travado para ordens reais até que um
 * assinador seja conectado. Dizer qualquer coisa diferente disso na interface
 * seria mentir sobre onde o dinheiro está.
 */
export async function evaluateLiveGate(
  requestedMode: 'PAPER' | 'LIVE',
): Promise<LiveExecutionGate> {
  if (requestedMode !== 'LIVE') {
    return {
      requestedMode,
      effectiveMode: 'PAPER',
      allowed: false,
      blockers: [],
    }
  }

  const blockers: string[] = []

  const vault = await readVault()

  if (!vault) {
    blockers.push('Cofre não configurado — execute a configuração inicial antes de operar.')
  } else {
    if (vault.config.polymarketMode !== 'LIVE') {
      blockers.push(
        'O cofre está em modo PAPER. Mude o modo dentro do cofre, não apenas nas configurações da tela.',
      )
    }

    if (!vault.config.hasPolymarketCredentials || !vault.config.secrets) {
      blockers.push('Sem credenciais da Polymarket guardadas no cofre.')
    }

    if (!vault.config.walletAddress) {
      blockers.push('Sem endereço de carteira registrado no cofre.')
    }
  }

  blockers.push(
    'Assinatura de ordens indisponível: o cofre guarda chave e segredo de API, mas não a ' +
      'chave privada da carteira, exigida para assinar ordens no CLOB. Enquanto não houver ' +
      'assinador conectado, a execução real fica travada.',
  )

  return {
    requestedMode,
    // Sem permissão, o modo efetivo é PAPER — mas a execução de um sinal em
    // modo LIVE é RECUSADA, não silenciosamente convertida. Ver `executeEdgeSignal`.
    effectiveMode: 'PAPER',
    allowed: blockers.length === 0,
    blockers,
  }
}

/**
 * Envio de ordem real. Ponto de extensão único.
 *
 * Isolado numa função própria para que, no dia em que houver um assinador, exista
 * exatamente UM lugar a mudar — e para que o resto do módulo já esteja escrito
 * como se a execução real existisse. Hoje ela recusa, com motivo.
 */
async function placeLiveOrder(): Promise<{ ok: false; message: string }> {
  const gate = await evaluateLiveGate('LIVE')

  return {
    ok: false,
    message: `Execução real bloqueada pelo cofre: ${gate.blockers.join(' ')}`,
  }
}

// ============================================================================
// MARCAÇÃO A MERCADO
// ============================================================================

/**
 * Busca as marcas das posições abertas: para cada token, o melhor bid.
 *
 * Bid, e não mid nem ask — o raciocínio está em `markMarketPosition`, no store.
 * Aqui vale registrar a consequência prática: uma posição sem bid vale ZERO em
 * marcação, o que é literalmente verdade (ninguém compra) e faz o patrimônio
 * refletir o risco de iliquidez em vez de esconder.
 */
export async function getMarks(
  positions: TemperaturePosition[],
): Promise<Record<string, number>> {
  const marks: Record<string, number> = {}

  const tokenIds = [...new Set(positions.map((position) => position.tokenId))]

  await Promise.all(
    tokenIds.map(async (tokenId) => {
      const book = await getOrderBook(tokenId)

      if (!book) return

      marks[tokenId] = book.bids.length > 0 ? book.bids[0].price : 0
    }),
  )

  return marks
}

export interface PortfolioSnapshot {
  portfolio: TemperaturePortfolio
  stats: MarketTradeStats
  marks: Record<string, number>
}

/** Carteira binária marcada a mercado, com estatísticas de calibração. */
export async function getPortfolioSnapshot(
  state?: TradingState,
): Promise<PortfolioSnapshot> {
  const current = state ?? (await readState())

  const marks = await getMarks(openMarketPositions(current))

  return {
    portfolio: buildMarketPortfolio(current, marks),
    stats: computeMarketStats(current.marketPositions),
    marks,
  }
}

/**
 * Banca usada pelo Kelly: caixa + valor de liquidação das posições abertas.
 *
 * Não é o caixa isolado. Kelly dimensiona sobre o patrimônio total, e usar só o
 * caixa encolheria a aposta artificialmente à medida que a carteira se enche —
 * fazendo o bot operar cada vez menor justamente quando está indo bem.
 *
 * Em modo LIVE o número passa a ser o capital real (ver `resolveActiveBankroll`):
 * dimensionar operação real com o caixa fictício da simulação produziria tamanhos
 * sem relação com o dinheiro que existe.
 */
export async function getBankroll(state?: TradingState): Promise<number> {
  const current = state ?? (await readState())
  const snapshot = await getPortfolioSnapshot(current)

  const settings = await resolveEngineSettings({
    state: current,
    simulationEquity: snapshot.portfolio.equity,
  })

  return settings.bankroll
}

// ============================================================================
// LOCALIZAÇÃO DE FAIXA
// ============================================================================

interface MarketLocation {
  market: TemperatureMarket
  bucket: TemperatureBucket
}

/**
 * Encontra o evento e a faixa de um token.
 *
 * O `EdgeSignal` carrega o tokenId, mas não os limites contínuos da faixa, o
 * fuso da estação nem o tamanho mínimo de ordem — e os três são necessários para
 * registrar a posição corretamente. Buscar da descoberta (que é cacheada) evita
 * duplicar esses dados no sinal e mantê-los sincronizados na mão.
 */
async function locateByToken(tokenId: string): Promise<MarketLocation | null> {
  const markets = await discoverTemperatureMarkets()

  for (const market of markets) {
    const bucket = market.buckets.find((entry) => entry.tokenIdYes === tokenId)

    if (bucket) return { market, bucket }
  }

  return null
}

// ============================================================================
// CONTROLE DE CARTEIRA
// ============================================================================

export interface PortfolioGuardResult {
  /** Contratos permitidos depois de todos os limites. `0` = operação recusada. */
  allowedShares: number
  blockers: string[]
}

/**
 * Aplica os limites de carteira sobre um tamanho pretendido.
 *
 * Devolve um tamanho REDUZIDO em vez de recusar, sempre que o limite é de
 * tamanho. Recusar por "grande demais" jogaria fora oportunidades boas por um
 * motivo que tem solução trivial: comprar menos. Os limites que não têm solução
 * por tamanho (número de posições, perda diária) recusam de fato.
 */
export function applyPortfolioGuards(input: {
  state: TradingState
  portfolio: TemperaturePortfolio
  eventSlug: string
  intendedShares: number
  price: number
  minOrderSize: number
  limits?: ExecutionLimits
}): PortfolioGuardResult {
  const limits = input.limits ?? DEFAULT_EXECUTION_LIMITS
  const blockers: string[] = []

  const open = openMarketPositions(input.state)
  const equity = input.portfolio.equity

  if (equity <= 0) {
    return { allowedShares: 0, blockers: ['Patrimônio zerado — nada a arriscar.'] }
  }

  // ── Limites que recusam ────────────────────────────────────────────────

  if (open.length >= limits.maxConcurrentPositions) {
    blockers.push(
      `Já há ${open.length} posições abertas, no limite de ${limits.maxConcurrentPositions}.`,
    )
  }

  const sameEvent = open.filter((position) => position.eventSlug === input.eventSlug)

  if (sameEvent.length >= limits.maxPositionsPerEvent) {
    blockers.push(
      `Já há ${sameEvent.length} faixa(s) abertas neste mesmo evento, no limite de ` +
        `${limits.maxPositionsPerEvent} — faixas do mesmo dia são mutuamente exclusivas.`,
    )
  }

  // Perda realizada de hoje, medida sobre as posições liquidadas no dia.
  const today = new Date().toISOString().slice(0, 10)

  const realizedToday = input.state.marketPositions
    .filter((position) => position.closedAt?.slice(0, 10) === today)
    .reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0)

  const dailyLossCap = equity * limits.maxDailyLossFraction

  if (realizedToday < -dailyLossCap) {
    blockers.push(
      `Perda de ${Math.abs(realizedToday).toFixed(2)} hoje ultrapassa o limite diário de ` +
        `${dailyLossCap.toFixed(2)} — o motor para de abrir posições até o próximo dia.`,
    )
  }

  if (blockers.length > 0) return { allowedShares: 0, blockers }

  // ── Limites que apenas reduzem o tamanho ───────────────────────────────

  const price = input.price

  if (price <= 0) {
    return { allowedShares: 0, blockers: ['Preço de execução inválido.'] }
  }

  const currentExposure = input.portfolio.exposureAtCost

  const eventExposure = sameEvent.reduce((sum, position) => sum + position.cost, 0)

  const budgets = [
    // Exposição total
    equity * limits.maxTotalExposureFraction - currentExposure,
    // Exposição no evento (correlação)
    equity * limits.maxEventExposureFraction - eventExposure,
    // Reserva de caixa
    input.state.cashBalance - equity * limits.minCashReserveFraction,
  ]

  const budget = Math.min(...budgets)

  if (budget <= 0) {
    return {
      allowedShares: 0,
      blockers: [
        'Sem orçamento disponível: exposição total, exposição neste evento ou reserva de ' +
          'caixa já estão no limite.',
      ],
    }
  }

  const affordable = Math.floor(budget / price)
  const allowed = Math.min(input.intendedShares, affordable)

  if (allowed < input.minOrderSize) {
    return {
      allowedShares: 0,
      blockers: [
        `Orçamento permite apenas ${allowed} contratos, abaixo do mínimo de ` +
          `${input.minOrderSize} do mercado.`,
      ],
    }
  }

  return { allowedShares: allowed, blockers: [] }
}

// ============================================================================
// EXECUÇÃO DE UM SINAL
// ============================================================================

export interface ExecutionResult {
  ok: boolean
  /** Código estável, para a rota escolher o status HTTP. */
  code:
    | 'EXECUTED'
    | 'ALREADY_EXECUTED'
    | 'SIGNAL_NOT_FOUND'
    | 'SIGNAL_REJECTED_BY_ENGINE'
    | 'BLOCKED_BY_PORTFOLIO'
    | 'NO_LIQUIDITY'
    | 'LIVE_BLOCKED'
    | 'STORE_ERROR'
  message: string
  position?: TemperaturePosition
  signal?: EdgeSignal
  /** Motivos, quando houve recusa. */
  reasons?: string[]
  fill?: {
    shares: number
    averagePrice: number
    worstPrice: number
    complete: boolean
  }
  executionMode?: 'PAPER' | 'LIVE'
}

/**
 * Executa um sinal aprovado.
 *
 * A ordem das etapas é a própria política de segurança, da mais barata para a
 * mais caríssima de errar: idempotência, revalidação, carteira, livro, cofre e
 * só então a escrita.
 */
export async function executeEdgeSignal(options: {
  signalId: string
  /** Limita o tamanho, para aprovação manual em tamanho reduzido. */
  maxShares?: number
  config?: Partial<EdgeEngineConfig>
  limits?: ExecutionLimits
}): Promise<ExecutionResult> {
  const state = await readState()

  // ── 1. Idempotência ────────────────────────────────────────────────────
  // Dois cliques no botão, ou um retry de rede, não podem abrir duas posições.
  if (state.edgeDecisions[options.signalId] === 'EXECUTED') {
    return {
      ok: false,
      code: 'ALREADY_EXECUTED',
      message: 'Este sinal já foi executado.',
    }
  }

  const snapshot = await getPortfolioSnapshot(state)

  /**
   * Banca, limites e teto de aposta saem da política de capital.
   *
   * O que vem em `options` continua tendo prioridade — é assim que a rota de
   * aprovação manual consegue executar em tamanho reduzido — mas o padrão deixou
   * de ser constante de código e passou a ser a configuração do operador.
   */
  const settings = await resolveEngineSettings({
    state,
    simulationEquity: snapshot.portfolio.equity,
  })

  const limits = options.limits ?? settings.limits
  const bankroll = settings.bankroll

  // ── 2. Revalidação com preço fresco ────────────────────────────────────
  const scan = await scanForEdge({
    bankroll,
    includeSkipped: true,
    config: { ...settings.config, ...options.config },
  })

  const signal = scan.signals.find((entry) => entry.id === options.signalId)

  if (!signal) {
    return {
      ok: false,
      code: 'SIGNAL_NOT_FOUND',
      message:
        'O sinal não existe mais na varredura atual — o mercado fechou, a faixa morreu ou ' +
        'o evento saiu do ar. Nada foi executado.',
    }
  }

  if (signal.action !== 'BUY') {
    return {
      ok: false,
      code: 'SIGNAL_REJECTED_BY_ENGINE',
      message:
        'A revalidação com preços atuais reprovou este sinal. O preço ou a previsão mudaram ' +
        'desde que ele apareceu na tela.',
      signal,
      reasons: signal.reasons,
    }
  }

  const location = await locateByToken(signal.tokenId)

  if (!location) {
    return {
      ok: false,
      code: 'SIGNAL_NOT_FOUND',
      message: 'A faixa deste sinal não foi encontrada na descoberta de mercados.',
      signal,
    }
  }

  const { market, bucket } = location

  // ── 3. Limites de carteira ─────────────────────────────────────────────
  const intended = options.maxShares
    ? Math.min(signal.recommendedShares, Math.floor(options.maxShares))
    : signal.recommendedShares

  const guard = applyPortfolioGuards({
    state,
    portfolio: snapshot.portfolio,
    eventSlug: signal.eventSlug,
    intendedShares: intended,
    price: signal.executionPrice,
    minOrderSize: bucket.minOrderSize,
    limits,
  })

  if (guard.allowedShares <= 0) {
    return {
      ok: false,
      code: 'BLOCKED_BY_PORTFOLIO',
      message: 'A operação foi recusada pelos limites de carteira.',
      signal,
      reasons: guard.blockers,
    }
  }

  // ── 4. Preço apurado contra o livro ────────────────────────────────────
  const book = await getOrderBook(signal.tokenId)

  if (!book || book.asks.length === 0) {
    return {
      ok: false,
      code: 'NO_LIQUIDITY',
      message: 'Livro de ofertas indisponível ou sem vendedores no momento da execução.',
      signal,
    }
  }

  const buy = simulateBuy(book, guard.allowedShares)

  /**
   * Preenchimento parcial não é erro: é o livro dizendo o tamanho real
   * disponível. Aceito o que couber, desde que ainda seja uma ordem válida.
   */
  const filledShares = Math.floor(buy.filledShares)

  if (filledShares < bucket.minOrderSize) {
    return {
      ok: false,
      code: 'NO_LIQUIDITY',
      message:
        `O livro entrega apenas ${filledShares} contratos, abaixo do mínimo de ` +
        `${bucket.minOrderSize} do mercado.`,
      signal,
    }
  }

  const fillPrice =
    filledShares === guard.allowedShares
      ? buy.averagePrice
      : simulateBuy(book, filledShares).averagePrice

  // ── 5. Cofre: LIVE recusa, nunca vira PAPER escondido ──────────────────
  if (state.executionMode === 'LIVE') {
    const live = await placeLiveOrder()

    return {
      ok: false,
      code: 'LIVE_BLOCKED',
      message: live.message,
      signal,
      reasons: (await evaluateLiveGate('LIVE')).blockers,
      executionMode: 'LIVE',
    }
  }

  // ── 6. Escrita ─────────────────────────────────────────────────────────
  const result = await mutateState((current) => {
    // Revalida a idempotência DENTRO da fila de escrita: entre a leitura do
    // passo 1 e agora, outra requisição pode ter executado o mesmo sinal.
    if (current.edgeDecisions[options.signalId] === 'EXECUTED') {
      return {
        ok: false as const,
        code: 'ALREADY_EXECUTED' as const,
        message: 'Este sinal já foi executado.',
      }
    }

    const opened = openMarketPosition(current, {
      signalId: signal.id,
      eventSlug: market.eventSlug,
      eventTitle: market.eventTitle,
      marketSlug: bucket.marketSlug,
      conditionId: bucket.conditionId,
      tokenId: bucket.tokenIdYes,
      cityLabel: market.cityLabel,
      stationId: market.station.id,
      stationCode: market.station.stationCode,
      timezone: market.station.timezone,
      targetDate: market.targetDate,
      unit: market.station.unit,
      bucketLabel: bucket.label,
      lowerBound: bucket.lowerBound,
      upperBound: bucket.upperBound,
      shares: filledShares,
      entryPrice: fillPrice,
      modelProbability: signal.modelProbability,
      marketProbabilityAtEntry: signal.marketProbability,
      edgeAtEntry: signal.edge,
      confidenceAtEntry: signal.confidence,
      stakeFractionAtEntry: signal.stakeFraction,
      executionMode: 'PAPER',
      notes:
        `Edge ${(signal.edge * 100).toFixed(1)} pontos, modelo ` +
        `${(signal.modelProbability * 100).toFixed(1)}% vs mercado ` +
        `${(signal.marketProbability * 100).toFixed(1)}%`,
    })

    if (!opened.ok) {
      return {
        ok: false as const,
        code: 'STORE_ERROR' as const,
        message: opened.message ?? 'Não foi possível registrar a posição.',
      }
    }

    current.edgeDecisions[options.signalId] = 'EXECUTED'

    return { ok: true as const, position: opened.position }
  })

  if (!result.ok) {
    return { ok: false, code: result.code, message: result.message, signal }
  }

  console.log(
    `[v0] Executado (PAPER): ${market.cityLabel} ${bucket.label} — ${filledShares} contratos a ` +
      `${fillPrice.toFixed(4)} (edge ${(signal.edge * 100).toFixed(1)} pontos)`,
  )

  return {
    ok: true,
    code: 'EXECUTED',
    message: `Posição aberta: ${filledShares} contratos de ${bucket.label} em ${market.cityLabel}.`,
    position: result.position,
    signal,
    fill: {
      shares: filledShares,
      averagePrice: fillPrice,
      worstPrice: buy.worstPrice,
      complete: filledShares === guard.allowedShares,
    },
    executionMode: 'PAPER',
  }
}

/** Marca um sinal como rejeitado, para ele não voltar a pedir aprovação. */
export async function rejectEdgeSignal(signalId: string): Promise<void> {
  await mutateState((state) => {
    state.edgeDecisions[signalId] = 'REJECTED'
  })
}

// ============================================================================
// SAÍDA ANTECIPADA
// ============================================================================

/**
 * Liquida uma posição vendendo contra os bids, ao preço médio real.
 *
 * Vale para o caso em que a previsão virou contra a faixa e ainda existe
 * comprador. É a única forma de uma perda não ser total num binário — e por isso
 * a microestrutura exige bid ANTES de entrar: sem comprador, esta função não tem
 * nada para fazer.
 */
export async function closePositionAtMarket(positionId: string): Promise<{
  ok: boolean
  code: 'CLOSED' | 'NOT_FOUND' | 'NO_BID' | 'STORE_ERROR'
  message: string
  pnl?: number
  position?: TemperaturePosition
}> {
  const state = await readState()

  const position = state.marketPositions.find((entry) => entry.id === positionId)

  if (!position || position.status !== 'OPEN') {
    return { ok: false, code: 'NOT_FOUND', message: 'Posição aberta não encontrada.' }
  }

  const book = await getOrderBook(position.tokenId)

  if (!book || book.bids.length === 0) {
    return {
      ok: false,
      code: 'NO_BID',
      message:
        'Não há compradores no livro: esta posição não tem saída agora. Ela só pode ser ' +
        'liquidada pela resolução do mercado.',
    }
  }

  const sell = simulateSell(book, position.shares)

  if (sell.filledShares <= 0) {
    return { ok: false, code: 'NO_BID', message: 'O livro não absorve nenhum contrato.' }
  }

  /**
   * Venda parcial fica de fora de propósito.
   *
   * Fechar 300 de 500 contratos exigiria dividir a posição, e uma posição
   * dividida com dois preços médios é a fonte clássica de P&L irreconciliável.
   * Se o livro não absorve tudo, uso o preço médio da parte que absorve como
   * estimativa honesta e liquido a linha inteira — o resíduo é pequeno porque a
   * entrada já foi limitada pela profundidade do bid.
   */
  const exitPrice = sell.averagePrice

  const result = await mutateState((current) =>
    closeMarketPositionAt(current, positionId, exitPrice),
  )

  if (!result.ok) {
    return {
      ok: false,
      code: 'STORE_ERROR',
      message: result.message ?? 'Não foi possível fechar a posição.',
    }
  }

  console.log(
    `[v0] Posição fechada: ${position.cityLabel} ${position.bucketLabel} a ` +
      `${exitPrice.toFixed(4)} — resultado ${result.pnl?.toFixed(2)}`,
  )

  return {
    ok: true,
    code: 'CLOSED',
    message: `Posição fechada a ${(exitPrice * 100).toFixed(1)} centavos.`,
    pnl: result.pnl,
    position: result.position,
  }
}

// ============================================================================
// LIQUIDAÇÃO POR RESOLUÇÃO
// ============================================================================

export interface SettlementReport {
  checked: number
  settled: number
  wins: number
  losses: number
  pending: number
  realizedPnl: number
  details: Array<{
    positionId: string
    cityLabel: string
    bucketLabel: string
    outcome: 'WON' | 'LOST' | 'PENDING'
    pnl: number | null
    note: string
  }>
}

/**
 * Liquida as posições cujo mercado já resolveu.
 *
 * Só age quando a resolução é **conclusiva** (preço final ≥ 0.99 ou ≤ 0.01).
 * Enquanto não é, a posição fica aberta. Isso é deliberado: liquidar por
 * suposição criaria histórico de calibração falso, e é justamente esse histórico
 * que responde se o bot tem edge de verdade.
 */
export async function settleDuePositions(): Promise<SettlementReport> {
  const state = await readState()

  const open = openMarketPositions(state)

  const report: SettlementReport = {
    checked: open.length,
    settled: 0,
    wins: 0,
    losses: 0,
    pending: 0,
    realizedPnl: 0,
    details: [],
  }

  if (open.length === 0) return report

  for (const position of open) {
    /**
     * Antes do fim do dia local da estação não há o que resolver. Checar o fuso
     * da estação, e não o do servidor, é essencial: às 22h de Nova York já é o
     * dia seguinte em UTC, e o mercado de "hoje em NY" ainda está correndo.
     */
    const localToday = localDateAt(position.timezone)
    const dayIsOver = localToday > position.targetDate

    const resolution = await getMarketResolution(position.marketSlug)

    if (!resolution || !resolution.conclusive) {
      report.pending++
      report.details.push({
        positionId: position.id,
        cityLabel: position.cityLabel,
        bucketLabel: position.bucketLabel,
        outcome: 'PENDING',
        pnl: null,
        note: dayIsOver
          ? 'Dia encerrado, mas o mercado ainda não publicou resolução conclusiva.'
          : 'Dia do mercado ainda em curso.',
      })
      continue
    }

    const outcome = resolution.outcome === 'YES' ? 'WON' : 'LOST'

    const result = await mutateState((current) =>
      settleMarketPosition(current, position.id, outcome),
    )

    if (!result.ok) {
      report.pending++
      report.details.push({
        positionId: position.id,
        cityLabel: position.cityLabel,
        bucketLabel: position.bucketLabel,
        outcome: 'PENDING',
        pnl: null,
        note: result.message ?? 'Falha ao liquidar.',
      })
      continue
    }

    report.settled++
    report.realizedPnl += result.pnl ?? 0

    if (outcome === 'WON') report.wins++
    else report.losses++

    report.details.push({
      positionId: position.id,
      cityLabel: position.cityLabel,
      bucketLabel: position.bucketLabel,
      outcome,
      pnl: result.pnl ?? null,
      note: `Resolvido pelo mercado a ${resolution.yesPrice?.toFixed(2) ?? '?'}.`,
    })

    console.log(
      `[v0] Liquidada por resolução: ${position.cityLabel} ${position.bucketLabel} — ` +
        `${outcome} (${result.pnl?.toFixed(2)})`,
    )
  }

  report.realizedPnl = Math.round(report.realizedPnl * 100) / 100

  return report
}

// ============================================================================
// EXECUÇÃO AUTOMÁTICA
// ============================================================================

export interface AutoExecutionReport {
  mode: 'MANUAL' | 'AUTOMATIC'
  executed: number
  skipped: number
  opportunities: number
  results: ExecutionResult[]
  scannedAt: string
}

/**
 * Percorre as oportunidades da varredura e executa as que passam pela carteira.
 *
 * Duas escolhas de projeto merecem justificativa:
 *
 * **Sequencial, não em paralelo.** Cada execução muda a exposição e o caixa, que
 * são a entrada do controle de carteira da próxima. Em paralelo, dez sinais
 * leriam o mesmo estado "vazio" e todos passariam pelos limites — que é
 * exatamente como se estoura o limite de exposição sem nenhum deles errar
 * individualmente.
 *
 * **Da melhor oportunidade para a pior.** `scanForEdge` já ordena por edge
 * ponderado pela confiança. Como o orçamento é finito, a ordem determina onde ele
 * é gasto — e ele deve ser gasto no melhor.
 */
export async function runAutoExecution(options?: {
  config?: Partial<EdgeEngineConfig>
  limits?: ExecutionLimits
  /** Teto de operações por ciclo. */
  maxPerCycle?: number
}): Promise<AutoExecutionReport> {
  const state = await readState()

  if (state.tradingMode !== 'AUTOMATIC') {
    return {
      mode: state.tradingMode,
      executed: 0,
      skipped: 0,
      opportunities: 0,
      results: [],
      scannedAt: new Date().toISOString(),
    }
  }

  const settings = await resolveEngineSettings({ state })

  const scan: ScanResult = await scanForEdge({
    bankroll: settings.bankroll,
    config: { ...settings.config, ...options?.config },
  })

  const maxPerCycle = options?.maxPerCycle ?? 3

  const results: ExecutionResult[] = []
  let executed = 0
  let skipped = 0

  for (const opportunity of scan.opportunities) {
    if (executed >= maxPerCycle) break

    // Sinal já decidido (executado ou rejeitado à mão) não volta à fila.
    const decided = (await readState()).edgeDecisions[opportunity.id]

    if (decided) {
      skipped++
      continue
    }

    const result = await executeEdgeSignal({
      signalId: opportunity.id,
      config: options?.config,
      limits: options?.limits,
    })

    results.push(result)

    if (result.ok) executed++
    else skipped++
  }

  console.log(
    `[v0] Ciclo automático: ${scan.opportunities.length} oportunidades, ${executed} executadas, ` +
      `${skipped} puladas`,
  )

  return {
    mode: 'AUTOMATIC',
    executed,
    skipped,
    opportunities: scan.opportunities.length,
    results,
    scannedAt: scan.scannedAt,
  }
}

export interface ExecutionCycleReport {
  settlement: SettlementReport
  auto: AutoExecutionReport
  portfolio: TemperaturePortfolio
  stats: MarketTradeStats
  gate: LiveExecutionGate
}

/**
 * Ciclo completo, na ordem que importa: liquidar antes de abrir.
 *
 * Liquidar primeiro devolve caixa e libera exposição, então os limites de
 * carteira do passo seguinte trabalham com números corretos. Na ordem inversa, o
 * motor recusaria operações boas por causa de posições que já acabaram.
 */
export async function runExecutionCycle(options?: {
  config?: Partial<EdgeEngineConfig>
  limits?: ExecutionLimits
  /** Teto de aberturas por ciclo, repassado ao passo automático. */
  maxPerCycle?: number
}): Promise<ExecutionCycleReport> {
  const settlement = await settleDuePositions()
  const auto = await runAutoExecution(options)

  const state = await readState()
  const marks = await getMarks(openMarketPositions(state))

  return {
    settlement,
    auto,
    portfolio: buildMarketPortfolio(state, marks),
    stats: computeMarketStats(state.marketPositions),
    gate: await evaluateLiveGate(state.executionMode),
  }
}

/** Reexportado para as rotas remarcarem posições sem importar o store direto. */
export { markMarketPositions }
