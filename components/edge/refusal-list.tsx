'use client'

/**
 * AUDITORIA DAS RECUSAS
 *
 * O motor recusa a esmagadora maioria das faixas que avalia — numa varredura real
 * medida neste projeto, 400 de 418. Isso é o comportamento correto, e é também a
 * razão pela qual esta lista precisa existir.
 *
 * Um bot que recusa 96% do que vê e não diz por quê é indistinguível de um bot
 * quebrado. As duas situações produzem a mesma tela vazia. A diferença só aparece
 * quando se pode ler o motivo: "faltam 0,4h para o fechamento" é o motor
 * trabalhando; "livro de ofertas indisponível" em 400 faixas seguidas é uma API
 * fora do ar se passando por prudência.
 *
 * ── Por que agrupar por motivo, e não listar faixa por faixa ────────────────
 *
 * Quatrocentas linhas individuais não são auditáveis — ninguém lê. Agrupadas por
 * motivo, o padrão salta: se "edge abaixo do mínimo" responde por 380 recusas, o
 * mercado está eficiente hoje e não há o que fazer. Se "sem comprador no livro"
 * responde por 380, o problema é de conectividade, não de mercado. As duas
 * conclusões pedem ações opostas e só o agrupamento as distingue.
 */

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ShieldCheck } from 'lucide-react'

import type { DecoratedEdgeSignal } from '@/hooks/useEdgeSignals'

interface RefusalListProps {
  signals: DecoratedEdgeSignal[]
}

/**
 * Normaliza o motivo para agrupar.
 *
 * As mensagens do motor carregam números específicos ("Edge de 2,1 pontos abaixo
 * do mínimo de 7,0"), então agrupar pelo texto cru geraria um grupo por faixa e
 * anularia o propósito. Corto no primeiro número para ficar com a CLASSE do
 * motivo.
 */
function motiveKey(reason: string): string {
  const cut = reason.search(/\d/)

  const base = cut > 8 ? reason.slice(0, cut).trim() : reason

  return base.replace(/[·—,:]$/, '').trim()
}

export function RefusalList({ signals }: RefusalListProps) {
  const [expanded, setExpanded] = useState<string | null>(null)

  const groups = useMemo(() => {
    const map = new Map<string, { count: number; samples: string[] }>()

    for (const signal of signals) {
      // Um sinal recusado por 3 motivos conta nos 3: cada um teria bastado.
      for (const reason of signal.reasons) {
        const key = motiveKey(reason)
        const entry = map.get(key)

        if (entry) {
          entry.count++
          if (entry.samples.length < 6) {
            entry.samples.push(`${signal.cityLabel} ${signal.bucketLabel} — ${reason}`)
          }
        } else {
          map.set(key, {
            count: 1,
            samples: [`${signal.cityLabel} ${signal.bucketLabel} — ${reason}`],
          })
        }
      }
    }

    return [...map.entries()]
      .map(([motive, value]) => ({ motive, ...value }))
      .sort((a, b) => b.count - a.count)
  }, [signals])

  if (groups.length === 0) return null

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/40">
      <header className="border-b border-slate-800 px-4 py-3">
        <h3 className="flex items-center gap-2 font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-cyan-400" />
          Por que o motor recusou
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Cada filtro remove uma classe de operação perdedora. Recusar muito é o
          projeto funcionando — mas o motivo tem que ser legível.
        </p>
      </header>

      <ul className="divide-y divide-slate-800/60">
        {groups.map((group) => {
          const isOpen = expanded === group.motive

          return (
            <li key={group.motive}>
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : group.motive)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-800/40"
              >
                {isOpen ? (
                  <ChevronDown className="h-4 w-4 flex-shrink-0 text-slate-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-500" />
                )}
                <span className="flex-1 text-sm text-slate-300">{group.motive}</span>
                <span className="flex-shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-400">
                  {group.count}
                </span>
              </button>

              {isOpen && (
                <ul className="space-y-1 bg-slate-950/50 px-4 py-3 pl-11">
                  {group.samples.map((sample) => (
                    <li key={sample} className="text-xs leading-relaxed text-slate-400">
                      {sample}
                    </li>
                  ))}
                  {group.count > group.samples.length && (
                    <li className="text-xs text-slate-600">
                      e outras {group.count - group.samples.length} faixas
                    </li>
                  )}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
