'use client'

/**
 * ESCADA DE FAIXAS
 *
 * A visão que responde à única pergunta que importa: *onde o modelo põe massa de
 * probabilidade que o mercado não está cobrando?*
 *
 * ── Por que barra do modelo e marcador do mercado, e não duas barras ────────
 *
 * Duas barras lado a lado obrigam o olho a comparar dois comprimentos em posições
 * diferentes, e a diferença entre 22% e 26% fica invisível. Com a barra do modelo
 * preenchida e o preço de mercado como um **marcador vertical sobre a mesma
 * trilha**, a distância entre os dois É o edge, medida no mesmo eixo. Barra que
 * passa do marcador significa faixa barata; marcador à frente da barra significa
 * faixa cara. Não há nada para calcular de cabeça.
 *
 * ── Por que a escala é relativa, não 0–100% ────────────────────────────────
 *
 * Num dia típico nenhuma faixa passa de 35%, então uma trilha de 0 a 100% deixaria
 * todas as barras curtas e indistinguíveis num canto. A trilha é normalizada pelo
 * maior valor da escada — o que se compara aqui são as faixas ENTRE SI.
 *
 * ── Por que as faixas mortas continuam na lista ────────────────────────────
 *
 * Uma faixa cujo topo já foi ultrapassado pelo termômetro é impossível: vale
 * exatamente zero. Ela fica visível, riscada, porque o que ela mostra é uma
 * informação forte — se o mercado ainda cobra 4 centavos por um contrato que já
 * não pode pagar, isso diz algo sobre a atenção dos outros participantes. Esconder
 * seria apagar o motivo pelo qual o motor redistribuiu a probabilidade dela.
 */

import { Skull, Target } from 'lucide-react'

import {
  formatCents,
  formatPoints,
  formatProbability,
  formatTargetDate,
  formatTimeToClose,
} from '@/lib/edge-format'
import type { MarketLadder } from '@/lib/types'

interface BucketLadderProps {
  ladder: MarketLadder
  /** Chamado ao clicar numa faixa com sinal aprovado. */
  onSelectBucket?: (tokenId: string) => void
  selectedTokenId?: string | null
}

export function BucketLadder({
  ladder,
  onSelectBucket,
  selectedTokenId,
}: BucketLadderProps) {
  /**
   * Referência da escala: o maior entre modelo e mercado em toda a escada.
   *
   * Precisa considerar os dois. Normalizar só pelo modelo faria um marcador de
   * mercado mais alto que a maior barra escapar da trilha.
   */
  const peak = Math.max(
    ...ladder.rows.map((row) => Math.max(row.modelProbability, row.marketProbability)),
    0.05,
  )

  const scale = (value: number) => `${Math.min(100, (value / peak) * 100)}%`

  const signalCount = ladder.rows.filter((row) => row.hasSignal).length

  return (
    <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-white">{ladder.cityLabel}</h3>
            {signalCount > 0 && (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                {signalCount} {signalCount === 1 ? 'oportunidade' : 'oportunidades'}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {formatTargetDate(ladder.targetDate)} · estação {ladder.stationCode} ·{' '}
            {ladder.rows.length} faixas
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-slate-500">Fecha em</p>
          <p className="text-sm font-medium text-slate-300">
            {formatTimeToClose(ladder.hoursToClose)}
          </p>
        </div>
      </header>

      {/* Legenda: sem ela a barra e o marcador são só duas formas coloridas. */}
      <div className="flex flex-wrap items-center gap-4 border-b border-slate-800/60 bg-slate-950/40 px-4 py-2 text-xs text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-cyan-500/70" />
          Modelo
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-0.5 bg-amber-400" />
          Preço do mercado
        </span>
        <span className="flex items-center gap-1.5">
          <Target className="h-3 w-3 text-emerald-400" />
          Sinal aprovado
        </span>
      </div>

      <ul className="divide-y divide-slate-800/60">
        {ladder.rows.map((row) => {
          const isSelected = selectedTokenId === row.tokenId
          const clickable = row.hasSignal && onSelectBucket !== undefined

          return (
            <li key={row.tokenId}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onSelectBucket(row.tokenId)}
                aria-label={`Faixa ${row.bucketLabel}: modelo ${formatProbability(
                  row.modelProbability,
                )}, mercado ${formatProbability(row.marketProbability)}`}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                  isSelected ? 'bg-emerald-500/10' : ''
                } ${clickable ? 'cursor-pointer hover:bg-slate-800/50' : 'cursor-default'}`}
              >
                {/* Rótulo da faixa */}
                <div className="flex w-32 flex-shrink-0 items-center gap-1.5">
                  {row.dead && <Skull className="h-3.5 w-3.5 flex-shrink-0 text-slate-600" />}
                  {row.hasSignal && (
                    <Target className="h-3.5 w-3.5 flex-shrink-0 text-emerald-400" />
                  )}
                  <span
                    className={`truncate text-sm ${
                      row.dead
                        ? 'text-slate-600 line-through'
                        : row.hasSignal
                          ? 'font-semibold text-emerald-200'
                          : 'text-slate-300'
                    }`}
                  >
                    {row.bucketLabel}
                  </span>
                </div>

                {/* Trilha: barra do modelo + marcador do mercado no mesmo eixo */}
                <div className="relative h-6 flex-1 overflow-hidden rounded bg-slate-950/70">
                  <div
                    className={`absolute inset-y-0 left-0 rounded ${
                      row.dead
                        ? 'bg-slate-700/40'
                        : row.hasSignal
                          ? 'bg-emerald-500/60'
                          : 'bg-cyan-500/50'
                    }`}
                    style={{ width: scale(row.modelProbability) }}
                  />
                  <div
                    className="absolute inset-y-0 w-0.5 bg-amber-400"
                    style={{ left: scale(row.marketProbability) }}
                    aria-hidden="true"
                  />
                </div>

                {/* Números: modelo, mercado, edge */}
                <div className="flex w-16 flex-shrink-0 justify-end">
                  <span
                    className={`text-sm tabular-nums ${
                      row.dead ? 'text-slate-600' : 'text-cyan-300'
                    }`}
                  >
                    {formatProbability(row.modelProbability)}
                  </span>
                </div>

                <div className="hidden w-16 flex-shrink-0 justify-end sm:flex">
                  <span className="text-sm tabular-nums text-amber-300/80">
                    {formatCents(row.bestAsk ?? row.marketProbability)}
                  </span>
                </div>

                <div className="flex w-20 flex-shrink-0 justify-end">
                  <span
                    className={`text-sm font-medium tabular-nums ${
                      row.dead
                        ? 'text-slate-600'
                        : row.edge > 0
                          ? 'text-emerald-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {formatPoints(row.edge)}
                  </span>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
