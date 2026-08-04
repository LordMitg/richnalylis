'use client'

/**
 * ESTADO DO LAÇO AUTÔNOMO
 *
 * O laço roda dentro do servidor, sem interface própria — e é exatamente por isso
 * que precisa desta tela. Sem ela, "nenhuma posição hoje" é ambíguo entre mercado
 * sem edge e laço morto há horas, e as duas situações pedem reações opostas.
 *
 * Três informações resolvem a ambiguidade: se o relógio está armado, quando ele
 * bateu por último e o que cada batida fez. O histórico curto (últimos ciclos)
 * mostra a atividade sem transformar a tela num visualizador de log.
 *
 * ── Por que "liquida sempre, abre só em Automático" aparece escrito ────────
 *
 * Porque é a parte contraintuitiva: o operador em aprovação manual pode achar que
 * o laço ligado vai comprar por trás dele. Não vai — a trava de modo está dentro do
 * motor. O que o laço faz em MANUAL é registrar mercados que já resolveram, o que é
 * fato consumado, não decisão.
 */

import { Activity, AlertCircle, Check, Pause, Play, RefreshCw } from 'lucide-react'

import { useScheduler } from '@/hooks/useScheduler'

interface CycleStatusProps {
  /** Mostra os botões de armar/desarmar. Fora dos parâmetros, só leitura. */
  showControls?: boolean
}

function formatRelative(iso: string | null): string {
  if (!iso) return 'nunca'

  const deltaMs = Date.now() - new Date(iso).getTime()

  if (deltaMs < 0) return 'em instantes'

  const seconds = Math.round(deltaMs / 1000)

  if (seconds < 60) return `há ${seconds}s`

  const minutes = Math.round(seconds / 60)

  if (minutes < 60) return `há ${minutes} min`

  const hours = Math.round(minutes / 60)

  return `há ${hours}h`
}

function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function CycleStatus({ showControls = false }: CycleStatusProps) {
  const { data, isLoading, error, isBusy, feedback, start, stop, runNow } = useScheduler()

  if (isLoading || (!data && !error)) {
    return (
      <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-4 text-xs text-slate-400">
        Lendo estado do laço de execução...
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
        <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
        <span>{error?.message ?? 'Não foi possível ler o estado do laço.'}</span>
      </div>
    )
  }

  const intervalLabel = `${Math.round(data.intervalMs / 1000)}s`

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold text-white">
            <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Ciclo automático
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            O servidor roda um ciclo a cada {intervalLabel}, com o navegador aberto ou fechado.
            Liquida sempre; só abre posição quando o modo é Automático.
          </p>
        </div>

        <span
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${
            data.running
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-slate-600/40 text-slate-300'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              data.running ? 'animate-pulse bg-emerald-400' : 'bg-slate-400'
            }`}
            aria-hidden="true"
          />
          {data.running ? (data.busy ? 'RODANDO CICLO' : 'ARMADO') : 'DESARMADO'}
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-slate-500">Último ciclo</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">
            {formatRelative(data.lastRunAt)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Ciclos rodados</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">{data.cycles}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Posições abertas pelo laço</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">{data.totalExecuted}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Liquidadas pelo laço</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">{data.totalSettled}</dd>
        </div>
      </dl>

      {data.lastError && (
        <p className="mt-4 flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span>Último erro: {data.lastError}</span>
        </p>
      )}

      {data.history.length > 0 && (
        <ul className="mt-4 space-y-1.5" aria-label="Últimos ciclos">
          {data.history.slice(0, 5).map((cycle) => (
            <li
              key={cycle.startedAt}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-slate-700/60 bg-slate-900/40 px-3 py-2 text-[11px]"
            >
              <span className="font-mono text-slate-400">{formatClock(cycle.startedAt)}</span>
              <span className="text-slate-500">
                {cycle.tradingMode === 'AUTOMATIC' ? 'automático' : 'manual'} ·{' '}
                {cycle.executionMode}
              </span>
              {cycle.error ? (
                <span className="text-red-300">falhou: {cycle.error}</span>
              ) : (
                <>
                  <span className="text-slate-300">
                    {cycle.opportunities} oportunidade(s)
                  </span>
                  <span className="text-cyan-300">{cycle.executed} aberta(s)</span>
                  <span className="text-slate-300">{cycle.settled} liquidada(s)</span>
                  {cycle.realizedPnl !== 0 && (
                    <span
                      className={cycle.realizedPnl > 0 ? 'text-emerald-300' : 'text-red-300'}
                    >
                      {cycle.realizedPnl > 0 ? '+' : ''}${cycle.realizedPnl.toFixed(2)}
                    </span>
                  )}
                </>
              )}
              <span className="ml-auto font-mono text-slate-500">
                {(cycle.durationMs / 1000).toFixed(1)}s
              </span>
            </li>
          ))}
        </ul>
      )}

      {feedback && (
        <p
          role="status"
          className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-xs leading-relaxed ${
            feedback.kind === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/30 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.kind === 'success' ? (
            <Check className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={runNow}
          disabled={isBusy || data.busy}
          className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/15 px-4 py-2.5 text-sm font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 disabled:opacity-40"
        >
          <RefreshCw
            className={`h-4 w-4 ${isBusy || data.busy ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {isBusy || data.busy ? 'Rodando ciclo...' : 'Rodar ciclo agora'}
        </button>

        {showControls &&
          (data.running ? (
            <button
              type="button"
              onClick={stop}
              disabled={isBusy}
              className="flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-700/40 px-4 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-600/50 disabled:opacity-40"
            >
              <Pause className="h-4 w-4" aria-hidden="true" />
              Desarmar laço
            </button>
          ) : (
            <button
              type="button"
              onClick={start}
              disabled={isBusy}
              className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Armar laço
            </button>
          ))}
      </div>
    </div>
  )
}
