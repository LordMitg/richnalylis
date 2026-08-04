'use client'

/**
 * RESUMO DA VARREDURA
 *
 * A régua de contexto da tela. Ela responde três perguntas antes de o operador
 * olhar qualquer sinal: quanto do mundo foi varrido, quantas faixas sobreviveram
 * aos filtros e quanto capital as aprovadas pedem.
 *
 * ── Por que "aprovadas / varridas" aparece como fração ─────────────────────
 *
 * Um bot que aprova 6 de 418 faixas parece quebrado até se entender que essa é
 * exatamente a taxa esperada: quase todo preço de mercado está justo, e recusar é
 * o comportamento correto na maioria absoluta dos casos. Mostrar só "6 sinais"
 * esconde o denominador e faz o número parecer arbitrário. A fração é o que
 * transforma "poucos sinais" em "seletividade medida".
 */

import { Activity, Coins, Crosshair, Layers } from 'lucide-react'

import { formatMoney, formatPoints } from '@/lib/edge-format'
import type { EdgeScanInfo, EdgeStats } from '@/hooks/useEdgeSignals'

interface ScanSummaryProps {
  scan: EdgeScanInfo
  stats: EdgeStats
  bankroll: number
}

export function ScanSummary({ scan, stats, bankroll }: ScanSummaryProps) {
  /**
   * A hora da varredura é formatada no cliente, e só depois da hidratação, porque
   * `toLocaleTimeString` no servidor usa o fuso do servidor. Renderizar no
   * servidor produziria um horário diferente do que o navegador calcula e o React
   * acusaria divergência de hidratação.
   */
  const scannedAt = new Date(scan.scannedAt)

  const cards = [
    {
      icon: Crosshair,
      label: 'Faixas aprovadas',
      value: `${stats.approved}`,
      hint: `de ${stats.total} avaliadas`,
      tone: stats.approved > 0 ? 'text-emerald-300' : 'text-slate-400',
    },
    {
      icon: Activity,
      label: 'Edge médio',
      value: stats.approved === 0 ? '—' : formatPoints(stats.averageEdge),
      hint:
        stats.approved === 0
          ? 'nenhuma faixa aprovada'
          : `melhor: ${formatPoints(stats.bestEdge)}`,
      tone: 'text-cyan-300',
    },
    {
      icon: Layers,
      label: 'Cobertura',
      value: `${scan.citiesScanned}`,
      hint: `${scan.bucketsEvaluated} faixas · ${scan.marketsScanned} mercados`,
      tone: 'text-slate-200',
    },
    {
      icon: Coins,
      label: 'Capital sugerido',
      value: formatMoney(stats.totalRecommendedCost),
      hint: `banca: ${formatMoney(bankroll)}`,
      tone: 'text-amber-300',
    },
  ] as const

  return (
    <section aria-label="Resumo da varredura" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ icon: Icon, label, value, hint, tone }) => (
          <div
            key={label}
            className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </div>
            <p className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
            <p className="text-xs text-slate-500">{hint}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-500">
        Varredura de{' '}
        <time dateTime={scan.scannedAt} suppressHydrationWarning>
          {scannedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </time>
        {scan.marketsSkipped > 0 && (
          <> · {scan.marketsSkipped} mercados ignorados (sem livro ou já encerrados)</>
        )}
        {stats.dead > 0 && <> · {stats.dead} faixas já impossíveis</>}
      </p>
    </section>
  )
}
