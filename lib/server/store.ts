/**
 * ESTADO DE TRADING PERSISTIDO
 *
 * Guarda o que é do usuário e precisa sobreviver a reinício: posições, trades,
 * alertas, preferências e modo de operação. Preços e sinais NÃO são guardados
 * aqui — são derivados ao vivo (ver `market.ts` e `signal-engine.ts`).
 *
 * Decisões de implementação:
 *  - Escrita atômica (arquivo temporário + rename) para nunca deixar o JSON
 *    truncado se o processo morrer no meio da gravação.
 *  - Fila de escrita serializada: Route Handlers do Next rodam em paralelo, e
 *    dois `read-modify-write` simultâneos perderiam uma das alterações.
 */

import 'server-only'

import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import type {
  Alert,
  AlertEvent,
  CapitalPolicy,
  MarketOutcome,
  MarketTradeStats,
  Portfolio,
  Position,
  TemperaturePortfolio,
  TemperaturePosition,
  Trade,
  UserSettings,
} from '@/lib/types'

import { DEFAULT_CAPITAL_POLICY, normalizeCapitalPolicy } from './capital'
import { getPriceMap, getQuote } from './market'

const DATA_DIR = process.env.VAULT_DIR || path.join(process.cwd(), '.data')
const STORE_FILE = path.join(DATA_DIR, 'trading.json')

export type TradingMode = 'MANUAL' | 'AUTOMATIC'
export type ExecutionMode = 'PAPER' | 'LIVE'

export interface TelegramState {
  /** Token do bot. Fica só no servidor — a rota devolve apenas um resumo. */
  botToken?: string
  chatId?: string
  botUsername?: string
  connectedAt?: string
  notificationSettings: {
    alerts: boolean
    signals: boolean
    positions: boolean
    dailyReport: boolean
    criticalAlerts: boolean
  }
}

export interface TradingState {
  version: number
  updatedAt: string
  /** Caixa disponível, em dólar. */
  cashBalance: number
  tradingMode: TradingMode
  executionMode: ExecutionMode
  positions: Position[]
  trades: Trade[]
  alerts: Alert[]
  alertEvents: AlertEvent[]
  settings: UserSettings
  /** Ids do catálogo de cidades que o usuário acompanha. */
  cities: string[]
  /** Configuração do Telegram. `botToken` nunca sai do servidor. */
  telegram: TelegramState
  /** Decisão tomada em cada sinal, no modo manual. */
  signalDecisions: Record<string, 'APPROVED' | 'REJECTED' | 'EXECUTED'>

  /**
   * Livro de posições em mercados binários de temperatura.
   *
   * Separado de `positions` de propósito. Não é duplicação: são instrumentos com
   * matemática diferente (ver o comentário longo em `lib/types.ts`). Misturar os
   * dois num único array obrigaria todo cálculo de P&L, exposição e risco a
   * ramificar por tipo — e o primeiro `if` esquecido produziria um número errado
   * sem erro de tipo para avisar.
   */
  marketPositions: TemperaturePosition[]
  /** Decisão tomada em cada sinal do motor de edge. */
  edgeDecisions: Record<string, 'APPROVED' | 'REJECTED' | 'EXECUTED'>

  /**
   * Política de capital: banca da simulação, capital real e exposição permitida.
   *
   * Fica no estado do servidor, e não no cliente, pelo mesmo motivo que
   * `tradingMode`: é daqui que a execução tira seus limites. Guardar isso em
   * `localStorage` — como a tela de parâmetros fazia — significa que o motor
   * nunca lê a configuração e o operador ajusta controles que não fazem nada.
   */
  capital: CapitalPolicy
}

// ============================================================================
// ESTADO INICIAL
// ============================================================================

function defaultSettings(): UserSettings {
  return {
    id: 'settings_1',
    userId: 'vault',
    theme: 'dark',
    currency: 'USD',
    language: 'pt-BR',
    timeZone: 'America/Sao_Paulo',
    notifications: {
      email: false,
      telegram: false,
      inApp: true,
      soundEnabled: true,
      vibrationEnabled: false,
      doNotDisturb: { enabled: false },
    },
    chartPreferences: {
      defaultTimeframe: '15m',
      chartType: 'candlestick',
      indicators: ['RSI', 'MACD', 'EMA'],
      showVolume: true,
      showMacd: true,
      showBollinger: false,
      showRsi: true,
    },
    tradingPreferences: {
      defaultLeverage: 1,
      defaultRiskPercentage: 2,
      autoStopLoss: true,
      autoTakeProfit: true,
      confirmTrades: true,
      enablePaperTrading: true,
    },
  }
}

function defaultTelegram(): TelegramState {
  return {
    notificationSettings: {
      alerts: true,
      signals: true,
      positions: true,
      dailyReport: false,
      criticalAlerts: true,
    },
  }
}

/**
 * Estado inicial em modo PAPER: caixa de simulação e nenhuma posição aberta.
 * Começar vazio é intencional — números inventados na primeira abertura dariam
 * a impressão de um histórico que nunca existiu.
 */
function initialState(): TradingState {
  const now = new Date().toISOString()

  return {
    version: 1,
    updatedAt: now,
    // O caixa inicial é o mesmo da política de capital: um único número manda,
    // então zerar a simulação e abrir o app pela primeira vez dão o mesmo estado.
    cashBalance: DEFAULT_CAPITAL_POLICY.simulationStartingBalance,
    tradingMode: 'MANUAL',
    executionMode: 'PAPER',
    positions: [],
    trades: [],
    alerts: [],
    alertEvents: [],
    settings: defaultSettings(),
    cities: [],
    telegram: defaultTelegram(),
    signalDecisions: {},
    marketPositions: [],
    edgeDecisions: {},
    capital: { ...DEFAULT_CAPITAL_POLICY },
  }
}

// ============================================================================
// LEITURA / ESCRITA
// ============================================================================

async function readRaw(): Promise<TradingState> {
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf8')
    const parsed = JSON.parse(raw) as Partial<TradingState>

    // Mescla com o padrão para tolerar arquivos de versões anteriores que
    // não tinham todos os campos.
    const base = initialState()

    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      positions: parsed.positions ?? [],
      trades: parsed.trades ?? [],
      alerts: parsed.alerts ?? [],
      alertEvents: parsed.alertEvents ?? [],
      cities: parsed.cities ?? [],
      telegram: {
        ...base.telegram,
        ...(parsed.telegram ?? {}),
        notificationSettings: {
          ...base.telegram.notificationSettings,
          ...(parsed.telegram?.notificationSettings ?? {}),
        },
      },
      signalDecisions: parsed.signalDecisions ?? {},
      // Arquivos gravados antes do livro binário existir não têm estes campos.
      // O `??` é a migração: nenhum estado antigo precisa ser convertido, e uma
      // instalação existente não perde as posições de cripto que já tinha.
      marketPositions: parsed.marketPositions ?? [],
      edgeDecisions: parsed.edgeDecisions ?? {},
      // Instalações anteriores à política de capital não têm este bloco. A
      // normalização também conserta valor fora de faixa gravado à mão no JSON.
      capital: normalizeCapitalPolicy(parsed.capital),
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code

    if (code !== 'ENOENT') {
      console.log('[v0] Falha ao ler o estado de trading:', (error as Error).message)
    }

    return initialState()
  }
}

async function writeRaw(state: TradingState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true })

  const payload: TradingState = { ...state, updatedAt: new Date().toISOString() }
  const tmp = `${STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`

  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 })
  await fs.rename(tmp, STORE_FILE)
}

/**
 * Fila de escrita. Cada mutação espera a anterior terminar, o que evita que
 * duas requisições concorrentes leiam o mesmo estado e uma sobrescreva a outra.
 */
let writeChain: Promise<unknown> = Promise.resolve()

export function readState(): Promise<TradingState> {
  return readRaw()
}

export function mutateState<T>(
  mutator: (state: TradingState) => T | Promise<T>,
): Promise<T> {
  const run = async (): Promise<T> => {
    const state = await readRaw()
    const result = await mutator(state)
    await writeRaw(state)
    return result
  }

  // Encadeia mesmo em caso de erro, para a fila não travar.
  const next = writeChain.then(run, run)
  writeChain = next.catch(() => undefined)

  return next
}

// ============================================================================
// IDs
// ============================================================================

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`
}

// ============================================================================
// REAVALIAÇÃO DE POSIÇÕES
// ============================================================================

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Recalcula preço atual, P&L e P&L% de uma posição com o preço de mercado.
 * Posição SHORT lucra quando o preço cai — o sinal é invertido.
 */
export function revalue(position: Position, priceMap: Record<string, number>): Position {
  const currentPrice = priceMap[position.symbol] ?? position.currentPrice ?? position.entryPrice
  const leverage = position.leverage && position.leverage > 0 ? position.leverage : 1

  const direction = position.type === 'SHORT' ? -1 : 1
  const grossPnL = (currentPrice - position.entryPrice) * position.quantity * direction

  const notional = position.entryPrice * position.quantity
  const margin = notional / leverage

  return {
    ...position,
    currentPrice: round(currentPrice, 6),
    pnl: round(grossPnL, 2),
    // O retorno é sobre a margem empenhada, não sobre o nocional:
    // é isso que o usuário realmente arriscou.
    pnlPercentage: margin === 0 ? 0 : round((grossPnL / margin) * 100, 2),
  }
}

export function revalueAll(
  positions: Position[],
  priceMap: Record<string, number> = getPriceMap(),
): Position[] {
  return positions.map((position) => revalue(position, priceMap))
}

// ============================================================================
// PORTFÓLIO DERIVADO
// ============================================================================

/**
 * Monta o portfólio a partir das posições abertas reavaliadas.
 * Nada aqui é guardado em disco: é sempre calculado, então nunca fica
 * inconsistente com as posições.
 */
export function buildPortfolio(state: TradingState, now = Date.now()): Portfolio {
  const priceMap = getPriceMap(now)
  const open = revalueAll(
    state.positions.filter((position) => position.status === 'OPEN'),
    priceMap,
  )

  const investedBalance = open.reduce((sum, position) => {
    const leverage = position.leverage && position.leverage > 0 ? position.leverage : 1
    return sum + (position.entryPrice * position.quantity) / leverage
  }, 0)

  const totalPnL = open.reduce((sum, position) => sum + position.pnl, 0)
  const totalBalance = state.cashBalance + investedBalance + totalPnL

  // Base de custo para o retorno percentual: caixa + margem empenhada.
  const costBasis = state.cashBalance + investedBalance

  // Concentração no maior ativo determina o nível de risco.
  const exposures = open.map(
    (position) => position.currentPrice * position.quantity,
  )
  const grossExposure = exposures.reduce((sum, value) => sum + value, 0)
  const largest = exposures.length > 0 ? Math.max(...exposures) : 0
  const concentration = grossExposure === 0 ? 0 : (largest / grossExposure) * 100

  const leveraged = open.some(
    (position) => (position.leverage ?? 1) > 1,
  )

  let riskLevel: Portfolio['riskLevel'] = 'LOW'

  if (concentration > 60 || leveraged) riskLevel = 'HIGH'
  else if (concentration > 35 || open.length > 4) riskLevel = 'MEDIUM'

  return {
    id: 'portfolio_vault',
    userId: 'vault',
    totalBalance: round(totalBalance),
    availableBalance: round(state.cashBalance),
    investedBalance: round(investedBalance),
    totalPnL: round(totalPnL),
    totalPnLPercentage: costBasis === 0 ? 0 : round((totalPnL / costBasis) * 100),
    positions: open,
    riskLevel,
    lastUpdated: new Date(now).toISOString(),
  }
}

// ============================================================================
// ESTATÍSTICAS DE HISTÓRICO
// ============================================================================

export interface TradeStats {
  totalTrades: number
  closedTrades: number
  openTrades: number
  wins: number
  losses: number
  winRate: number
  totalPnL: number
  averagePnL: number
  bestTrade: number
  worstTrade: number
  /** Lucro bruto / prejuízo bruto. Acima de 1 significa estratégia lucrativa. */
  profitFactor: number
  /** Maior sequência de ganhos e de perdas consecutivos. */
  longestWinStreak: number
  longestLossStreak: number
}

export function computeTradeStats(trades: Trade[]): TradeStats {
  const closed = trades.filter(
    (trade) => trade.status === 'CLOSED' && typeof trade.pnl === 'number',
  )

  const wins = closed.filter((trade) => (trade.pnl ?? 0) > 0)
  const losses = closed.filter((trade) => (trade.pnl ?? 0) < 0)

  const grossProfit = wins.reduce((sum, trade) => sum + (trade.pnl ?? 0), 0)
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + (trade.pnl ?? 0), 0))

  const totalPnL = closed.reduce((sum, trade) => sum + (trade.pnl ?? 0), 0)

  // Sequências: ordena por data de fechamento antes de contar.
  const chronological = [...closed].sort(
    (a, b) =>
      new Date(a.closedAt ?? a.openedAt).getTime() -
      new Date(b.closedAt ?? b.openedAt).getTime(),
  )

  let longestWinStreak = 0
  let longestLossStreak = 0
  let currentWin = 0
  let currentLoss = 0

  for (const trade of chronological) {
    if ((trade.pnl ?? 0) > 0) {
      currentWin++
      currentLoss = 0
      if (currentWin > longestWinStreak) longestWinStreak = currentWin
    } else if ((trade.pnl ?? 0) < 0) {
      currentLoss++
      currentWin = 0
      if (currentLoss > longestLossStreak) longestLossStreak = currentLoss
    }
  }

  const pnls = closed.map((trade) => trade.pnl ?? 0)

  return {
    totalTrades: trades.length,
    closedTrades: closed.length,
    openTrades: trades.filter((trade) => trade.status === 'OPEN').length,
    wins: wins.length,
    losses: losses.length,
    winRate: closed.length === 0 ? 0 : round((wins.length / closed.length) * 100),
    totalPnL: round(totalPnL),
    averagePnL: closed.length === 0 ? 0 : round(totalPnL / closed.length),
    bestTrade: pnls.length === 0 ? 0 : round(Math.max(...pnls)),
    worstTrade: pnls.length === 0 ? 0 : round(Math.min(...pnls)),
    // Sem perdas: evita Infinity, que quebraria JSON.stringify.
    profitFactor:
      grossLoss === 0 ? (grossProfit > 0 ? 99.99 : 0) : round(grossProfit / grossLoss),
    longestWinStreak,
    longestLossStreak,
  }
}

// ============================================================================
// ABERTURA E FECHAMENTO DE POSIÇÃO
// ============================================================================

export interface OpenPositionInput {
  symbol: string
  type: Position['type']
  quantity: number
  leverage?: number
  stopLoss?: number
  targetPrice?: number
  riskPercentage?: number
}

export interface OpenPositionResult {
  ok: boolean
  message?: string
  position?: Position
}

/**
 * Abre uma posição debitando a margem do caixa.
 * Valida saldo ANTES de mutar, para não deixar caixa negativo.
 */
export function openPosition(
  state: TradingState,
  input: OpenPositionInput,
  now = Date.now(),
): OpenPositionResult {
  const quote = getQuote(input.symbol, now)

  if (!quote) {
    return { ok: false, message: `Ativo ${input.symbol} não está no universo acompanhado.` }
  }

  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return { ok: false, message: 'A quantidade precisa ser um número positivo.' }
  }

  const leverage =
    input.leverage && input.leverage > 0 ? Math.min(input.leverage, 20) : 1

  const notional = quote.price * input.quantity
  const margin = notional / leverage

  if (margin > state.cashBalance) {
    return {
      ok: false,
      message: `Saldo insuficiente: a operação exige ${margin.toFixed(2)} e há ${state.cashBalance.toFixed(2)} disponível.`,
    }
  }

  const timestamp = new Date(now).toISOString()

  const position: Position = {
    id: newId('pos'),
    symbol: quote.symbol,
    type: input.type,
    entryPrice: quote.price,
    currentPrice: quote.price,
    quantity: input.quantity,
    leverage,
    riskPercentage: input.riskPercentage ?? 2,
    targetPrice: input.targetPrice,
    stopLoss: input.stopLoss,
    createdAt: timestamp,
    updatedAt: timestamp,
    pnl: 0,
    pnlPercentage: 0,
    status: 'OPEN',
  }

  state.cashBalance = round(state.cashBalance - margin)
  state.positions.push(position)

  state.trades.push({
    id: newId('trade'),
    userId: 'vault',
    symbol: quote.symbol,
    type: input.type === 'SHORT' ? 'SELL' : 'BUY',
    positionType: input.type,
    entryPrice: quote.price,
    quantity: input.quantity,
    leverage,
    status: 'OPEN',
    openedAt: timestamp,
    notes: `Abertura via terminal (${state.executionMode})`,
    tags: [state.executionMode, state.tradingMode],
  })

  return { ok: true, position }
}

export interface ClosePositionResult {
  ok: boolean
  message?: string
  pnl?: number
}

/**
 * Fecha uma posição, devolve a margem ao caixa junto com o resultado e
 * encerra o trade correspondente no histórico.
 */
export function closePosition(
  state: TradingState,
  positionId: string,
  now = Date.now(),
): ClosePositionResult {
  const position = state.positions.find((item) => item.id === positionId)

  if (!position) return { ok: false, message: 'Posição não encontrada.' }
  if (position.status !== 'OPEN') return { ok: false, message: 'Posição já está fechada.' }

  const priceMap = getPriceMap(now)
  const settled = revalue(position, priceMap)

  const leverage = position.leverage && position.leverage > 0 ? position.leverage : 1
  const margin = (position.entryPrice * position.quantity) / leverage

  const timestamp = new Date(now).toISOString()

  position.status = 'CLOSED'
  position.currentPrice = settled.currentPrice
  position.pnl = settled.pnl
  position.pnlPercentage = settled.pnlPercentage
  position.updatedAt = timestamp

  // Devolve a margem e credita o resultado.
  state.cashBalance = round(state.cashBalance + margin + settled.pnl)

  const trade = state.trades.find(
    (item) => item.symbol === position.symbol && item.status === 'OPEN',
  )

  if (trade) {
    trade.status = 'CLOSED'
    trade.exitPrice = settled.currentPrice
    trade.pnl = settled.pnl
    trade.pnlPercentage = settled.pnlPercentage
    trade.closedAt = timestamp
  }

  return { ok: true, pnl: settled.pnl }
}

// ============================================================================
// LIVRO BINÁRIO 0–1 — POSIÇÕES DE TEMPERATURA
// ============================================================================

/**
 * Arredonda um preço de probabilidade.
 *
 * Quatro casas porque o tick mínimo observado nesses mercados é 0.001; guardar
 * mais casas do que o mercado consegue cotar cria diferenças de centavo entre o
 * P&L calculado e o real, que depois aparecem como "erro" inexplicável.
 */
function roundProbability(value: number): number {
  return Math.min(1, Math.max(0, Math.round(value * 10_000) / 10_000))
}

/**
 * Reavalia uma posição binária a partir das marcas de mercado.
 *
 * **Marcamos no BID, não no meio do livro.** Essa escolha é conservadora de
 * propósito: o meio (mid) é um preço em que ninguém se comprometeu a negociar,
 * e usá-lo inflaria o patrimônio com valor que não pode ser realizado. O bid é
 * o preço em que existe um comprador de verdade agora — é o que a posição
 * realmente vale se precisar sair. Um bot que se marca no mid parece mais
 * lucrativo do que é, e essa mentira só aparece na hora de liquidar.
 *
 * `marks` é `tokenId -> melhor bid`. Token ausente mantém a última marca: uma
 * falha de rede não deve virar "a posição valorizou/desvalorizou".
 */
export function markMarketPosition(
  position: TemperaturePosition,
  marks: Record<string, number>,
): TemperaturePosition {
  // Posição liquidada não se remarca: seu resultado já é histórico.
  if (position.status !== 'OPEN') return position

  const incoming = marks[position.tokenId]
  const markPrice = roundProbability(
    Number.isFinite(incoming) ? incoming : position.markPrice,
  )

  const markValue = markPrice * position.shares
  const pnl = markValue - position.cost

  return {
    ...position,
    markPrice,
    markValue: round(markValue),
    pnl: round(pnl),
    // Base do retorno é o custo, e não uma "margem": no binário você paga tudo
    // adiantado, então o capital em risco é exatamente o desembolso.
    pnlPercentage: position.cost === 0 ? 0 : round((pnl / position.cost) * 100, 2),
  }
}

export function markMarketPositions(
  positions: TemperaturePosition[],
  marks: Record<string, number>,
): TemperaturePosition[] {
  return positions.map((position) => markMarketPosition(position, marks))
}

/** Posições abertas do livro binário. */
export function openMarketPositions(state: TradingState): TemperaturePosition[] {
  return state.marketPositions.filter((position) => position.status === 'OPEN')
}

/**
 * Exposição em aberto agrupada por evento (cidade + dia).
 *
 * Serve ao controle de correlação na execução: cinco faixas da mesma cidade no
 * mesmo dia não são cinco apostas independentes — são cinco recortes da MESMA
 * previsão. Se o modelo errar o dia em Nova York, todas erram juntas.
 */
export function exposureByEvent(state: TradingState): Record<string, number> {
  const totals: Record<string, number> = {}

  for (const position of openMarketPositions(state)) {
    totals[position.eventSlug] = (totals[position.eventSlug] ?? 0) + position.cost
  }

  return totals
}

/**
 * Monta a carteira binária. Sempre calculada, nunca persistida — assim não
 * existe estado derivado podendo divergir das posições.
 */
export function buildMarketPortfolio(
  state: TradingState,
  marks: Record<string, number> = {},
  now = Date.now(),
): TemperaturePortfolio {
  const open = markMarketPositions(openMarketPositions(state), marks)

  const exposureAtCost = open.reduce((sum, position) => sum + position.cost, 0)
  const markedValue = open.reduce((sum, position) => sum + position.markValue, 0)
  const unrealizedPnl = markedValue - exposureAtCost

  const equity = state.cashBalance + markedValue

  const realizedPnl = state.marketPositions
    .filter((position) => position.status !== 'OPEN')
    .reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0)

  // Concentração por evento, não por faixa: é o evento que carrega o risco.
  const byEvent = new Map<string, number>()

  for (const position of open) {
    byEvent.set(position.eventSlug, (byEvent.get(position.eventSlug) ?? 0) + position.cost)
  }

  const largestEvent = byEvent.size > 0 ? Math.max(...byEvent.values()) : 0

  const largestEventConcentration =
    exposureAtCost === 0 ? 0 : round((largestEvent / exposureAtCost) * 100, 2)

  const exposureFraction = equity === 0 ? 0 : round((exposureAtCost / equity) * 100, 2)

  /**
   * Pior caso: TODAS as posições abertas resolvem em zero.
   *
   * Num mercado binário isso não é hipótese exótica — é o resultado normal de um
   * dia em que a previsão errou a faixa em toda a carteira. Mostrar esse número
   * ao lado do patrimônio é o que impede confundir "posição pequena" com "risco
   * pequeno" quando há vinte posições pequenas abertas.
   */
  const worstCaseLoss = exposureAtCost

  let riskLevel: TemperaturePortfolio['riskLevel'] = 'LOW'

  if (exposureFraction > 40 || largestEventConcentration > 60) riskLevel = 'HIGH'
  else if (exposureFraction > 20 || largestEventConcentration > 35) riskLevel = 'MEDIUM'

  return {
    cash: round(state.cashBalance),
    exposureAtCost: round(exposureAtCost),
    markedValue: round(markedValue),
    equity: round(equity),
    unrealizedPnl: round(unrealizedPnl),
    unrealizedPnlPercentage:
      exposureAtCost === 0 ? 0 : round((unrealizedPnl / exposureAtCost) * 100, 2),
    realizedPnl: round(realizedPnl),
    openPositions: open.length,
    exposureFraction,
    largestEventConcentration,
    worstCaseLoss: round(worstCaseLoss),
    riskLevel,
    positions: open,
    lastUpdated: new Date(now).toISOString(),
  }
}

/**
 * Estatísticas do livro binário, incluindo calibração.
 *
 * O Brier score é a métrica central e merece a explicação: para cada posição
 * liquidada, `(probabilidade − resultado)²`, com resultado 1 se acertou e 0 se
 * errou. Prever 80% e acertar custa 0.04; prever 80% e errar custa 0.64. Ele
 * pune tanto a imprecisão quanto o excesso de confiança.
 *
 * Calculo o mesmo número para a probabilidade que o MERCADO cobrava naquela
 * entrada. A comparação entre os dois é a única evidência honesta de que o bot
 * sabe algo que o mercado não sabia. P&L positivo com Brier pior que o do
 * mercado significa sorte, não edge — e sorte reverte.
 */
export function computeMarketStats(positions: TemperaturePosition[]): MarketTradeStats {
  const settled = positions.filter(
    (position) => position.status !== 'OPEN' && typeof position.realizedPnl === 'number',
  )

  const wins = settled.filter((position) => (position.realizedPnl ?? 0) > 0)
  const losses = settled.filter((position) => (position.realizedPnl ?? 0) < 0)

  const grossProfit = wins.reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0)
  const grossLoss = Math.abs(
    losses.reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0),
  )

  const totalPnl = settled.reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0)
  const totalCost = settled.reduce((sum, position) => sum + position.cost, 0)

  const chronological = [...settled].sort(
    (a, b) =>
      new Date(a.closedAt ?? a.openedAt).getTime() -
      new Date(b.closedAt ?? b.openedAt).getTime(),
  )

  let longestWinStreak = 0
  let longestLossStreak = 0
  let currentWin = 0
  let currentLoss = 0

  for (const position of chronological) {
    if ((position.realizedPnl ?? 0) > 0) {
      currentWin++
      currentLoss = 0
      if (currentWin > longestWinStreak) longestWinStreak = currentWin
    } else if ((position.realizedPnl ?? 0) < 0) {
      currentLoss++
      currentWin = 0
      if (currentLoss > longestLossStreak) longestLossStreak = currentLoss
    }
  }

  /**
   * Brier só faz sentido sobre posições RESOLVIDAS.
   *
   * Uma posição vendida antes do fim não tem resultado observado do evento: ela
   * mede a decisão de sair, não a previsão. Incluí-la contaminaria a medida de
   * calibração com uma coisa que não é calibração.
   */
  const resolved = settled.filter(
    (position) => position.status === 'RESOLVED' && position.outcome !== undefined,
  )

  const brier = (probabilityOf: (position: TemperaturePosition) => number): number | null => {
    if (resolved.length === 0) return null

    const total = resolved.reduce((sum, position) => {
      const outcome = position.outcome === 'WON' ? 1 : 0
      return sum + (probabilityOf(position) - outcome) ** 2
    }, 0)

    return Math.round((total / resolved.length) * 10_000) / 10_000
  }

  const modelBrierScore = brier((position) => position.modelProbability)
  const marketBrierScore = brier((position) => position.marketProbabilityAtEntry)

  const brierSkillScore =
    modelBrierScore === null || marketBrierScore === null || marketBrierScore === 0
      ? null
      : round(1 - modelBrierScore / marketBrierScore, 4)

  const pnls = settled.map((position) => position.realizedPnl ?? 0)

  return {
    totalPositions: positions.length,
    openPositions: positions.filter((position) => position.status === 'OPEN').length,
    settledPositions: settled.length,
    wins: wins.length,
    losses: losses.length,
    winRate: settled.length === 0 ? 0 : round((wins.length / settled.length) * 100),
    totalPnl: round(totalPnl),
    averagePnl: settled.length === 0 ? 0 : round(totalPnl / settled.length),
    bestPnl: pnls.length === 0 ? 0 : round(Math.max(...pnls)),
    worstPnl: pnls.length === 0 ? 0 : round(Math.min(...pnls)),
    // Sem perdas: evita Infinity, que quebraria JSON.stringify.
    profitFactor:
      grossLoss === 0 ? (grossProfit > 0 ? 99.99 : 0) : round(grossProfit / grossLoss),
    longestWinStreak,
    longestLossStreak,
    returnOnCost: totalCost === 0 ? 0 : round((totalPnl / totalCost) * 100, 2),
    modelBrierScore,
    marketBrierScore,
    brierSkillScore,
  }
}

export interface OpenMarketPositionInput {
  signalId: string
  eventSlug: string
  eventTitle: string
  marketSlug: string
  conditionId: string
  tokenId: string
  cityLabel: string
  stationId: string
  stationCode: string
  timezone: string
  targetDate: string
  unit: TemperaturePosition['unit']
  bucketLabel: string
  lowerBound: number
  upperBound: number
  shares: number
  /** Preço médio de execução já apurado contra o livro. */
  entryPrice: number
  modelProbability: number
  marketProbabilityAtEntry: number
  edgeAtEntry: number
  confidenceAtEntry: number
  stakeFractionAtEntry: number
  executionMode: TemperaturePosition['executionMode']
  orderId?: string
  notes?: string
}

export interface OpenMarketPositionResult {
  ok: boolean
  message?: string
  position?: TemperaturePosition
}

/**
 * Registra uma posição binária, debitando o desembolso inteiro do caixa.
 *
 * Não existe margem: o custo total sai do caixa na hora. Validar o saldo ANTES
 * de mutar é o que impede caixa negativo — que num livro sem alavancagem seria
 * um estado impossível na vida real e portanto um bug silencioso aqui.
 */
export function openMarketPosition(
  state: TradingState,
  input: OpenMarketPositionInput,
  now = Date.now(),
): OpenMarketPositionResult {
  const shares = Math.floor(input.shares)

  if (!Number.isFinite(shares) || shares <= 0) {
    return { ok: false, message: 'A quantidade de contratos precisa ser um inteiro positivo.' }
  }

  const entryPrice = roundProbability(input.entryPrice)

  if (entryPrice <= 0 || entryPrice >= 1) {
    return {
      ok: false,
      message: `Preço de execução ${entryPrice} fora do intervalo operável (0, 1).`,
    }
  }

  const cost = round(shares * entryPrice)

  if (cost > state.cashBalance) {
    return {
      ok: false,
      message: `Saldo insuficiente: a operação exige ${cost.toFixed(2)} e há ${state.cashBalance.toFixed(2)} disponível.`,
    }
  }

  // Uma posição por token: reentrar na mesma faixa deve somar, não duplicar
  // linhas com preços médios diferentes que depois discordam entre si.
  const existing = state.marketPositions.find(
    (position) => position.status === 'OPEN' && position.tokenId === input.tokenId,
  )

  const timestamp = new Date(now).toISOString()

  if (existing) {
    const totalShares = existing.shares + shares
    const totalCost = round(existing.cost + cost)

    existing.shares = totalShares
    existing.entryPrice = roundProbability(totalCost / totalShares)
    existing.cost = totalCost
    existing.markPrice = entryPrice
    existing.markValue = round(entryPrice * totalShares)
    existing.pnl = round(existing.markValue - totalCost)
    existing.pnlPercentage =
      totalCost === 0 ? 0 : round(((existing.markValue - totalCost) / totalCost) * 100, 2)
    existing.updatedAt = timestamp

    state.cashBalance = round(state.cashBalance - cost)

    return { ok: true, position: existing }
  }

  const position: TemperaturePosition = {
    id: newId('mpos'),
    eventSlug: input.eventSlug,
    eventTitle: input.eventTitle,
    marketSlug: input.marketSlug,
    conditionId: input.conditionId,
    tokenId: input.tokenId,
    cityLabel: input.cityLabel,
    stationId: input.stationId,
    stationCode: input.stationCode,
    timezone: input.timezone,
    targetDate: input.targetDate,
    unit: input.unit,
    bucketLabel: input.bucketLabel,
    lowerBound: input.lowerBound,
    upperBound: input.upperBound,

    shares,
    entryPrice,
    cost,
    // Na abertura a marca é o próprio preço pago: qualquer outro valor inventaria
    // lucro ou prejuízo no instante zero.
    markPrice: entryPrice,
    markValue: cost,
    pnl: 0,
    pnlPercentage: 0,

    signalId: input.signalId,
    modelProbability: input.modelProbability,
    marketProbabilityAtEntry: input.marketProbabilityAtEntry,
    edgeAtEntry: input.edgeAtEntry,
    confidenceAtEntry: input.confidenceAtEntry,
    stakeFractionAtEntry: input.stakeFractionAtEntry,
    executionMode: input.executionMode,
    orderId: input.orderId,

    status: 'OPEN',
    openedAt: timestamp,
    updatedAt: timestamp,
    notes: input.notes,
  }

  state.cashBalance = round(state.cashBalance - cost)
  state.marketPositions.push(position)

  return { ok: true, position }
}

export interface CloseMarketPositionResult {
  ok: boolean
  message?: string
  pnl?: number
  position?: TemperaturePosition
}

/**
 * Fecha uma posição vendendo ao preço informado (média apurada contra os bids).
 *
 * O caixa recebe `contratos × preço de saída` — não o custo mais o resultado,
 * como no modelo de margem. Aqui não houve margem retida: houve compra à vista.
 */
export function closeMarketPositionAt(
  state: TradingState,
  positionId: string,
  exitPrice: number,
  now = Date.now(),
): CloseMarketPositionResult {
  const position = state.marketPositions.find((item) => item.id === positionId)

  if (!position) return { ok: false, message: 'Posição não encontrada.' }
  if (position.status !== 'OPEN') return { ok: false, message: 'Posição já está liquidada.' }

  const price = roundProbability(exitPrice)
  const proceeds = round(price * position.shares)
  const realized = round(proceeds - position.cost)

  const timestamp = new Date(now).toISOString()

  position.status = 'CLOSED'
  position.exitPrice = price
  position.markPrice = price
  position.markValue = proceeds
  position.pnl = realized
  position.pnlPercentage =
    position.cost === 0 ? 0 : round((realized / position.cost) * 100, 2)
  position.realizedPnl = realized
  position.closedAt = timestamp
  position.updatedAt = timestamp

  state.cashBalance = round(state.cashBalance + proceeds)

  return { ok: true, pnl: realized, position }
}

/**
 * Liquida uma posição pela resolução do mercado: 1 se a faixa aconteceu, 0 se não.
 *
 * É o caminho normal de encerramento de um mercado de previsão, e o único que
 * produz um dado de calibração utilizável — ver `computeMarketStats`. Por isso o
 * status é `RESOLVED` e não `CLOSED`.
 */
export function settleMarketPosition(
  state: TradingState,
  positionId: string,
  outcome: MarketOutcome,
  options: { observedMax?: number | null; now?: number } = {},
): CloseMarketPositionResult {
  const position = state.marketPositions.find((item) => item.id === positionId)

  if (!position) return { ok: false, message: 'Posição não encontrada.' }
  if (position.status !== 'OPEN') return { ok: false, message: 'Posição já está liquidada.' }

  const now = options.now ?? Date.now()
  const timestamp = new Date(now).toISOString()

  // O contrato paga exatamente 1 por acerto e exatamente 0 por erro.
  const settlementPrice = outcome === 'WON' ? 1 : 0
  const proceeds = round(settlementPrice * position.shares)
  const realized = round(proceeds - position.cost)

  position.status = 'RESOLVED'
  position.outcome = outcome
  position.exitPrice = settlementPrice
  position.markPrice = settlementPrice
  position.markValue = proceeds
  position.pnl = realized
  position.pnlPercentage =
    position.cost === 0 ? 0 : round((realized / position.cost) * 100, 2)
  position.realizedPnl = realized
  position.closedAt = timestamp
  position.updatedAt = timestamp
  position.settlementObservedMax = options.observedMax ?? null

  state.cashBalance = round(state.cashBalance + proceeds)

  return { ok: true, pnl: realized, position }
}

// ============================================================================
// RESET DA SIMULAÇÃO
// ============================================================================

export interface SimulationResetSummary {
  startingBalance: number
  clearedMarketPositions: number
  clearedPositions: number
  clearedTrades: number
  clearedDecisions: number
  resetAt: string
}

/**
 * Zera a simulação: posições, histórico e decisões, e devolve a banca ao início.
 *
 * ── O que é apagado, e por que exatamente isso ──────────────────────────────
 *
 * Posições e trades vão embora junto com as decisões de sinal (`edgeDecisions`,
 * `signalDecisions`). Apagar as posições sem apagar as decisões deixaria o estado
 * inconsistente de um jeito difícil de perceber: sinais marcados como `EXECUTED`
 * sem posição correspondente sumiriam da fila de aprovação para sempre, e o
 * operador veria um bot que "não encontra mais nada" logo depois de zerar.
 *
 * ── O que sobrevive ────────────────────────────────────────────────────────
 *
 * Configuração (`settings`), cidades acompanhadas, Telegram, alertas e a própria
 * política de capital. Nada disso é resultado de operação — é preferência do
 * operador, e zerar preferência junto com histórico transformaria um reset de
 * simulação em reinstalação.
 *
 * ── Por que não mexe em `executionMode` ────────────────────────────────────
 *
 * Reset é operação de simulação. Mudar o modo de execução por tabela seria
 * decidir pelo operador algo que ele configurou em outro lugar.
 */
export function resetSimulation(
  state: TradingState,
  now = Date.now(),
): SimulationResetSummary {
  const timestamp = new Date(now).toISOString()

  const summary: SimulationResetSummary = {
    startingBalance: round(state.capital.simulationStartingBalance),
    clearedMarketPositions: state.marketPositions.length,
    clearedPositions: state.positions.length,
    clearedTrades: state.trades.length,
    clearedDecisions:
      Object.keys(state.edgeDecisions).length + Object.keys(state.signalDecisions).length,
    resetAt: timestamp,
  }

  state.cashBalance = summary.startingBalance
  state.marketPositions = []
  state.positions = []
  state.trades = []
  state.edgeDecisions = {}
  state.signalDecisions = {}

  state.capital = {
    ...state.capital,
    simulationResetAt: timestamp,
    updatedAt: timestamp,
  }

  console.log(
    `[v0] Simulação zerada: banca voltou a $${summary.startingBalance.toFixed(2)}, ` +
      `${summary.clearedMarketPositions} posição(ões) binária(s) e ${summary.clearedTrades} trade(s) removidos`,
  )

  return summary
}
