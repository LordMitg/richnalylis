/**
 * LAÇO AUTÔNOMO DO BOT
 *
 * Até aqui o sistema tinha tudo para operar sozinho — varredura, motor de edge,
 * controle de carteira, liquidação — e nada que puxasse o gatilho. `tradingMode`
 * podia estar em AUTOMATIC e o ciclo só rodava quando alguém abria a tela e
 * clicava, porque `/api/v1/execution` era o único caminho até `runExecutionCycle`.
 * Um bot que só opera com o navegador aberto não é um bot: é um botão.
 *
 * Este módulo é o relógio que faltava. Ele roda dentro do processo do Next
 * (iniciado por `instrumentation.ts`) e chama o mesmo `runExecutionCycle` que a
 * rota chama — mesma trava de modo, mesmos limites, mesmo gate de LIVE. Nenhuma
 * regra nova de risco mora aqui, de propósito: se o laço tivesse a própria noção
 * de tamanho de ordem, existiriam dois motores discordando, e o que executa
 * sozinho é justamente o que ninguém está olhando.
 *
 * ── Por que um singleton em `globalThis` ────────────────────────────────────
 *
 * Em desenvolvimento o Next recarrega módulos a cada edição. Um `setInterval`
 * declarado no escopo do módulo sobreviveria ao recarregamento sem referência
 * para ninguém limpar, e depois de dez edições haveria dez laços comprando ao
 * mesmo tempo. O estado fica em `globalThis`, então recarregar encontra o laço
 * que já existe em vez de criar mais um.
 *
 * ── Por que nunca há dois ciclos ao mesmo tempo ─────────────────────────────
 *
 * Uma varredura completa passa de 150 requisições e pode demorar mais que o
 * intervalo. Sem a trava `inFlight`, o tique seguinte começaria a comprar lendo o
 * caixa de antes das compras do tique anterior — o jeito clássico de estourar a
 * exposição sem nenhuma ordem individual estar errada.
 *
 * ── Por que o intervalo é de 2 minutos ─────────────────────────────────────
 *
 * É a cadência da informação, não do computador: o ensemble meteorológico
 * atualiza de 6 em 6 horas, a estação reporta a cada ~5 minutos e o cache do
 * livro dura 10 segundos. Varrer mais rápido não descobre nada novo e rende 429
 * da Open-Meteo, que cega o motor exatamente quando ele mais precisa ver.
 */

import 'server-only'

import { runExecutionCycle, type ExecutionCycleReport } from '@/lib/server/execution'
import { readState } from '@/lib/server/store'
import type { CycleLogEntry, SchedulerStatus } from '@/lib/types'

export type { CycleLogEntry, SchedulerStatus }

// ============================================================================
// CONFIGURAÇÃO
// ============================================================================

/** Intervalo padrão entre ciclos. Ajustável por env para depuração. */
const DEFAULT_INTERVAL_MS = 120_000

/** Piso de segurança: abaixo disso a Open-Meteo passa a recusar as chamadas. */
const MIN_INTERVAL_MS = 30_000

function resolveIntervalMs(): number {
  const raw = Number(process.env.RICHNALYSIS_CYCLE_MS)

  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_INTERVAL_MS

  return Math.max(MIN_INTERVAL_MS, Math.floor(raw))
}

/** Quantas execuções o laço pode abrir por ciclo. */
const MAX_PER_CYCLE = 3

/** Histórico curto de ciclos, para a tela mostrar o que aconteceu sem log. */
const HISTORY_LIMIT = 12

// ============================================================================
// ESTADO INTERNO
//
// `CycleLogEntry` e `SchedulerStatus` moram em `lib/types.ts` porque a interface
// os consome: um tipo declarado aqui obrigaria o componente cliente a importar um
// módulo `server-only`, que quebra em tempo de execução no navegador.
// ============================================================================

interface SchedulerState {
  timer: ReturnType<typeof setInterval> | null
  inFlight: boolean
  intervalMs: number
  startedAt: string | null
  lastRunAt: string | null
  cycles: number
  totalExecuted: number
  totalSettled: number
  lastError: string | null
  history: CycleLogEntry[]
}

// ============================================================================
// SINGLETON
// ============================================================================

const GLOBAL_KEY = '__richnalysisScheduler__'

type GlobalWithScheduler = typeof globalThis & { [GLOBAL_KEY]?: SchedulerState }

function getSchedulerState(): SchedulerState {
  const scope = globalThis as GlobalWithScheduler

  if (!scope[GLOBAL_KEY]) {
    scope[GLOBAL_KEY] = {
      timer: null,
      inFlight: false,
      intervalMs: resolveIntervalMs(),
      startedAt: null,
      lastRunAt: null,
      cycles: 0,
      totalExecuted: 0,
      totalSettled: 0,
      lastError: null,
      history: [],
    }
  }

  return scope[GLOBAL_KEY]
}

// ============================================================================
// UM CICLO
// ============================================================================

function summarize(
  report: ExecutionCycleReport,
  startedAt: string,
  durationMs: number,
  mode: { trading: 'MANUAL' | 'AUTOMATIC'; execution: 'PAPER' | 'LIVE' },
): CycleLogEntry {
  return {
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs,
    tradingMode: mode.trading,
    executionMode: mode.execution,
    settled: report.settlement.settled.length,
    realizedPnl: report.settlement.realizedPnl,
    opportunities: report.auto.opportunities,
    executed: report.auto.executed,
    skipped: report.auto.skipped,
    error: null,
  }
}

/**
 * Roda um ciclo agora, com registro.
 *
 * Exportada porque a rota `/api/v1/scheduler` oferece "rodar agora" — e o
 * operador que aperta esse botão deve ver o resultado no MESMO histórico do laço,
 * não num relatório paralelo que só ele conhece.
 *
 * Em MANUAL o ciclo continua valendo a pena: `runExecutionCycle` liquida o que o
 * mercado já resolveu (fato consumado, não decisão) e não abre nada. É o que
 * mantém caixa e P&L corretos mesmo em quem aprova tudo à mão.
 */
export async function runScheduledCycle(): Promise<CycleLogEntry> {
  const state = getSchedulerState()

  if (state.inFlight) {
    throw new Error('Um ciclo já está em andamento. Aguarde ele terminar.')
  }

  state.inFlight = true

  const startedAt = new Date().toISOString()
  const startedMs = Date.now()

  const trading = await readState()

  try {
    const report = await runExecutionCycle({ maxPerCycle: MAX_PER_CYCLE })

    const entry = summarize(report, startedAt, Date.now() - startedMs, {
      trading: trading.tradingMode,
      execution: trading.executionMode,
    })

    state.cycles += 1
    state.lastRunAt = entry.finishedAt
    state.totalExecuted += entry.executed
    state.totalSettled += entry.settled
    state.lastError = null
    state.history = [entry, ...state.history].slice(0, HISTORY_LIMIT)

    console.log(
      `[v0] Ciclo #${state.cycles} (${entry.tradingMode}/${entry.executionMode}) em ` +
        `${(entry.durationMs / 1000).toFixed(1)}s: ${entry.settled} liquidada(s), ` +
        `${entry.executed} aberta(s), ${entry.opportunities} oportunidade(s)`,
    )

    return entry
  } catch (error) {
    const message = (error as Error).message || 'falha desconhecida no ciclo'

    const entry: CycleLogEntry = {
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - startedMs,
      tradingMode: trading.tradingMode,
      executionMode: trading.executionMode,
      settled: 0,
      realizedPnl: 0,
      opportunities: 0,
      executed: 0,
      skipped: 0,
      error: message,
    }

    state.cycles += 1
    state.lastRunAt = entry.finishedAt
    state.lastError = message
    state.history = [entry, ...state.history].slice(0, HISTORY_LIMIT)

    console.log(`[v0] Ciclo falhou: ${message}`)

    return entry
  } finally {
    state.inFlight = false
  }
}

// ============================================================================
// LIGA / DESLIGA
// ============================================================================

/**
 * Arma o laço.
 *
 * O primeiro tique é agendado, não imediato: subir o servidor e varrer 150
 * livros no mesmo segundo em que o Next ainda está compilando páginas atrasa a
 * primeira renderização sem nenhum ganho — dois minutos de atraso não perdem
 * oportunidade num mercado que resolve por temperatura do dia.
 *
 * Chamar duas vezes é inofensivo: sem essa garantia, cada recarregamento em
 * desenvolvimento somaria um laço.
 */
export function startScheduler(): SchedulerStatus {
  const state = getSchedulerState()

  if (state.timer) return getSchedulerStatus()

  state.intervalMs = resolveIntervalMs()
  state.startedAt = new Date().toISOString()

  state.timer = setInterval(() => {
    void runScheduledCycle().catch(() => {
      // `runScheduledCycle` já registra a falha em `lastError`. O catch existe
      // só para a promessa rejeitada não derrubar o processo do servidor.
    })
  }, state.intervalMs)

  /**
   * `unref` para o laço não segurar o processo vivo.
   *
   * Sem isso, `Ctrl+C` no terminal do `start.bat` deixaria o Node pendurado
   * esperando o próximo tique — e o operador acharia que o bot travou.
   */
  state.timer.unref?.()

  console.log(
    `[v0] Laço de execução armado: 1 ciclo a cada ${Math.round(state.intervalMs / 1000)}s ` +
      '(liquida sempre; só abre posição em modo Automático)',
  )

  return getSchedulerStatus()
}

/** Desarma o laço. O ciclo em andamento termina; nenhum novo é agendado. */
export function stopScheduler(): SchedulerStatus {
  const state = getSchedulerState()

  if (state.timer) {
    clearInterval(state.timer)
    state.timer = null
    state.startedAt = null
    console.log('[v0] Laço de execução desarmado')
  }

  return getSchedulerStatus()
}

export function getSchedulerStatus(): SchedulerStatus {
  const state = getSchedulerState()

  const nextRunAt =
    state.timer && state.lastRunAt
      ? new Date(new Date(state.lastRunAt).getTime() + state.intervalMs).toISOString()
      : state.timer && state.startedAt
        ? new Date(new Date(state.startedAt).getTime() + state.intervalMs).toISOString()
        : null

  return {
    running: state.timer !== null,
    busy: state.inFlight,
    intervalMs: state.intervalMs,
    startedAt: state.startedAt,
    lastRunAt: state.lastRunAt,
    nextRunAt,
    cycles: state.cycles,
    totalExecuted: state.totalExecuted,
    totalSettled: state.totalSettled,
    lastError: state.lastError,
    history: state.history,
  }
}
