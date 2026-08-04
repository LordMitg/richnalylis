'use client'

/**
 * CARTÃO DE OPORTUNIDADE
 *
 * O ponto onde uma análise vira uma decisão de arriscar dinheiro. Duas escolhas de
 * apresentação são deliberadas e vão contra o padrão do gênero.
 *
 * ── A perda tem o mesmo peso visual do ganho ───────────────────────────────
 *
 * Num contrato binário a perda máxima é o desembolso INTEIRO, e ela acontece em
 * ~58% das operações mesmo quando o motor está funcionando como projetado (o edge
 * vive nas faixas baratas, que perdem a maior parte das vezes e pagam muito quando
 * acertam). Uma tela que destaca "lucro potencial" em verde grande e esconde a
 * perda em cinza pequeno treina o operador a subestimar exatamente o número que
 * quebra a banca.
 *
 * ── Edge em pontos, com o retorno relativo ao lado ─────────────────────────
 *
 * 7 pontos de edge sobre 10 centavos e sobre 80 centavos são operações
 * completamente diferentes: a primeira rende 70% do capital arriscado, a segunda
 * 8,75%. Mostrar só um dos dois números deixa metade da decisão de fora.
 */

import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Droplets,
  Loader2,
  TrendingUp,
  X,
} from 'lucide-react'

import {
  confidenceTier,
  formatCents,
  formatMoney,
  formatPoints,
  formatProbability,
  formatRatio,
  formatTargetDate,
  formatTimeToClose,
} from '@/lib/edge-format'
import type { DecoratedEdgeSignal } from '@/hooks/useEdgeSignals'

interface EdgeSignalCardProps {
  signal: DecoratedEdgeSignal
  isPending: boolean
  onApprove: (id: string, maxShares?: number) => void
  onReject: (id: string) => void
  onInspect?: (eventSlug: string) => void
}

export function EdgeSignalCard({
  signal,
  isPending,
  onApprove,
  onReject,
  onInspect,
}: EdgeSignalCardProps) {
  /**
   * Aprovação em tamanho reduzido.
   *
   * Metade é oferecida porque a dúvida mais comum não é "opero ou não", é "opero
   * tão grande quanto o Kelly manda?". Sem essa opção o operador que hesita
   * simplesmente descarta o sinal — troca uma posição pequena por nenhuma.
   */
  const [halfSize, setHalfSize] = useState(false)

  const shares = halfSize
    ? Math.max(1, Math.floor(signal.recommendedShares / 2))
    : signal.recommendedShares

  const cost = shares * signal.executionPrice
  const profit = shares * (1 - signal.executionPrice)

  const tier = confidenceTier(signal.confidence)

  const confidenceTone =
    tier === 'alta'
      ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
      : tier === 'média'
        ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
        : 'border-slate-600/40 bg-slate-700/30 text-slate-300'

  return (
    <article className="flex flex-col rounded-xl border border-emerald-500/25 bg-slate-900/60">
      <header className="flex items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-white">{signal.cityLabel}</h3>
          <p className="mt-0.5 truncate text-sm text-emerald-200">{signal.bucketLabel}</p>
          <p className="mt-1 text-xs text-slate-500">
            {formatTargetDate(signal.targetDate)} · {signal.stationCode}
          </p>
        </div>

        <div className="flex flex-shrink-0 flex-col items-end gap-1">
          <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-sm font-bold text-emerald-300">
            {formatPoints(signal.edge)}
          </span>
          <span className="text-xs text-slate-400">{formatRatio(signal.edgeRatio)} sobre custo</span>
        </div>
      </header>

      <div className="flex-1 px-4 py-3">
        {/* Modelo contra mercado: a comparação que gera o edge */}
        <div className="mb-3 flex items-center gap-3">
          <div className="flex-1">
            <p className="text-xs text-slate-500">Modelo</p>
            <p className="text-lg font-semibold tabular-nums text-cyan-300">
              {formatProbability(signal.modelProbability)}
            </p>
          </div>
          <TrendingUp className="h-4 w-4 flex-shrink-0 text-emerald-400" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-xs text-slate-500">Mercado</p>
            <p className="text-lg font-semibold tabular-nums text-amber-300">
              {formatProbability(signal.marketProbability)}
            </p>
          </div>
          <div className="flex-1 text-right">
            <p className="text-xs text-slate-500">Execução</p>
            <p className="text-lg font-semibold tabular-nums text-slate-200">
              {formatCents(signal.executionPrice)}
            </p>
          </div>
        </div>

        {/* Tamanho, custo e — com o mesmo peso — a perda */}
        <dl className="mb-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
          <div>
            <dt className="text-xs text-slate-500">Contratos</dt>
            <dd className="text-sm font-medium tabular-nums text-white">
              {shares.toLocaleString('pt-BR')}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Se acertar</dt>
            <dd className="text-sm font-medium tabular-nums text-emerald-400">
              +{formatMoney(profit)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Se errar</dt>
            <dd className="text-sm font-medium tabular-nums text-red-400">
              −{formatMoney(cost)}
            </dd>
          </div>
        </dl>

        {/* Contexto: confiança, Kelly, liquidez, prazo */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded-md border px-2 py-1 font-medium ${confidenceTone}`}>
            Confiança {signal.confidence}%
          </span>
          <span className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/50 px-2 py-1 text-slate-300">
            <Activity className="h-3 w-3" />
            {formatProbability(signal.stakeFraction, 2)} da banca
          </span>
          <span className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/50 px-2 py-1 text-slate-300">
            <Droplets className="h-3 w-3" />
            Liquidez {Math.round(signal.liquidity.score * 100)}%
          </span>
          <span className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/50 px-2 py-1 text-slate-300">
            <Clock className="h-3 w-3" />
            {formatTimeToClose(signal.hoursToClose)}
          </span>
        </div>

        {/* Sem comprador no livro: a perda vira necessariamente total */}
        {!signal.liquidity.hasExit && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            Não há comprador no livro. Esta posição só sai na resolução — se a
            previsão virar, não existe como reduzir a perda antes do fim.
          </p>
        )}
      </div>

      <footer className="border-t border-slate-800 px-4 py-3">
        <label className="mb-3 flex cursor-pointer items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={halfSize}
            onChange={(event) => setHalfSize(event.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-800 accent-cyan-500"
          />
          Operar metade do tamanho recomendado
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onApprove(signal.id, halfSize ? shares : undefined)}
            disabled={isPending}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            Aprovar
          </button>

          <button
            type="button"
            onClick={() => onReject(signal.id)}
            disabled={isPending}
            className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
            Descartar
          </button>

          {onInspect && (
            <button
              type="button"
              onClick={() => onInspect(signal.eventSlug)}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Ver escada
            </button>
          )}
        </div>
      </footer>
    </article>
  )
}
