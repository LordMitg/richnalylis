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
  Portfolio,
  Position,
  Trade,
  UserSettings,
} from '@/lib/types'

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
    cashBalance: 10_000,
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
