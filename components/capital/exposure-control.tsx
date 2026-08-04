'use client'

/**
 * CONTROLE DE EXPOSIÇÃO
 *
 * O único parâmetro de risco que o operador realmente precisa mexer, e o motivo
 * está na tela: "alcance" é a fração da faixa de preços operável que o orçamento
 * por evento consegue pagar no lote mínimo de 5 contratos da Polymarket.
 *
 * Sem esse número, uma banca de $12 com exposição de 30% pareceria bem configurada
 * enquanto três de cada quatro sinais eram recusados por tamanho mínimo — e o
 * operador concluiria que o bot "não acha nada", quando o bot acha e não consegue
 * pagar. Com o número, a decisão fica óbvia e a recomendação fica auditável.
 *
 * O deslizador não salva a cada movimento de propósito: alterar exposição
 * redefine todos os limites da carteira, e gravar em tempo real geraria dezenas de
 * escritas de estado enquanto o dedo arrasta.
 */

import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Sparkles } from 'lucide-react'

import type { CapitalOverview } from '@/lib/types'

interface ExposureControlProps {
  data: CapitalOverview
  isBusy: boolean
  onSave: (exposurePercentage: number) => void
}

/**
 * Percentual com decimal só quando o decimal existe.
 *
 * O limite de perda diária é um quarto da exposição, então vira 7.5% com
 * exposição de 30%. Arredondar para 8% mostraria um número que o motor não usa —
 * pequeno em aparência e grande em consequência, porque é o gatilho que para o bot
 * no dia ruim.
 */
function formatPercent(fraction: number): string {
  const percentage = fraction * 100

  return `${Number.isInteger(percentage) ? percentage : percentage.toFixed(1)}%`
}

function CoverageBar({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'current' | 'recommended'
}) {
  const percentage = Math.round(value * 100)

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-xs text-slate-400">{label}</span>
        <span
          className={`font-mono text-sm font-bold ${
            tone === 'current' ? 'text-cyan-300' : 'text-emerald-300'
          }`}
        >
          {percentage}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-700/60">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            tone === 'current' ? 'bg-cyan-400' : 'bg-emerald-400'
          }`}
          style={{ width: `${Math.min(100, Math.max(2, percentage))}%` }}
        />
      </div>
    </div>
  )
}

export function ExposureControl({ data, isBusy, onSave }: ExposureControlProps) {
  const saved = data.policy.exposurePercentage
  const [value, setValue] = useState(saved)

  // O servidor é a fonte da verdade: se a política mudar por fora, o controle
  // acompanha em vez de manter um número que já não vale.
  useEffect(() => {
    setValue(saved)
  }, [saved])

  const { recommendation, limits } = data
  const isDirty = value !== saved
  const matchesRecommendation = saved === recommendation.recommendedPercentage

  const previewEventBudget = (data.activeBankroll * (value / 100)) / 3

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Exposição da banca</h3>
          <p className="mt-1 text-xs text-slate-400">
            Quanto do capital pode estar em posição ao mesmo tempo. Todos os limites da carteira
            saem daqui.
          </p>
        </div>

        <div className="text-right">
          <p className="text-3xl font-bold text-cyan-300">{value}%</p>
          <p className="text-[11px] text-slate-500">
            {isDirty ? `salvo: ${saved}%` : 'aplicado ao motor'}
          </p>
        </div>
      </div>

      {/* ── Deslizador ────────────────────────────────────────────────────── */}
      <div className="mt-5">
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={value}
          onChange={(event) => setValue(Number(event.target.value))}
          disabled={isBusy}
          aria-label="Percentual da banca exposto ao mesmo tempo"
          className="w-full accent-cyan-400 disabled:opacity-50"
        />
        <div className="mt-1 flex justify-between text-[11px] text-slate-500">
          <span>10% · conservador</span>
          <span>100% · banca pequena</span>
        </div>
      </div>

      {/* ── Alcance atual vs recomendado ─────────────────────────────────── */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CoverageBar
          label={`Alcance com ${saved}% (atual)`}
          value={recommendation.currentCoverage}
          tone="current"
        />
        <CoverageBar
          label={`Alcance com ${recommendation.recommendedPercentage}% (recomendado)`}
          value={recommendation.recommendedCoverage}
          tone="recommended"
        />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-slate-500">Orçamento por evento</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">
            ${previewEventBudget.toFixed(2)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Contrato mais caro pagável</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">
            {Math.round(recommendation.maxAffordablePrice * 100)}¢
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Reserva de caixa</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">
            {formatPercent(limits.minCashReserveFraction)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Perda diária máxima</dt>
          <dd className="mt-0.5 font-mono text-sm text-slate-100">
            {formatPercent(limits.maxDailyLossFraction)}
          </dd>
        </div>
      </dl>

      {/* ── Explicação e alerta ──────────────────────────────────────────── */}
      <p className="mt-5 rounded-lg border-l-2 border-l-cyan-500/60 bg-slate-900/60 p-4 text-xs leading-relaxed text-slate-300">
        {recommendation.rationale}
      </p>

      {recommendation.warning && (
        <p className="mt-3 flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span>{recommendation.warning}</span>
        </p>
      )}

      {/* ── Ações ────────────────────────────────────────────────────────── */}
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onSave(value)}
          disabled={isBusy || !isDirty}
          className="flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-600 disabled:opacity-40"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          {isBusy ? 'Aplicando...' : 'Aplicar exposição'}
        </button>

        <button
          type="button"
          onClick={() => {
            setValue(recommendation.recommendedPercentage)
            onSave(recommendation.recommendedPercentage)
          }}
          disabled={isBusy || matchesRecommendation}
          className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-5 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-40"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {matchesRecommendation
            ? 'Já está no recomendado'
            : `Usar recomendado (${recommendation.recommendedPercentage}%)`}
        </button>
      </div>
    </div>
  )
}
