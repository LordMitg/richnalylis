'use client'

/**
 * CARTÕES DE SALDO
 *
 * Três números que o operador confunde com facilidade, e que por isso ficam lado a
 * lado com rótulos explícitos:
 *
 *   1. Dinheiro REAL na Polymarket (USDC livre + valor das posições abertas).
 *   2. Banca da SIMULAÇÃO (caixa fictício + marcação das posições simuladas).
 *   3. Banca ATIVA — a que dimensiona as ordens no modo vigente.
 *
 * A terceira existe porque é a única que importa para o tamanho das operações, e
 * ela pode ser igual a qualquer uma das outras duas dependendo do modo. Mostrar só
 * "saldo" deixaria ambíguo qual número o bot está usando, que é exatamente a
 * dúvida que faz alguém desconfiar do sistema.
 *
 * Leitura parcial nunca é apresentada como completa: se o nó da Polygon não
 * respondeu, o cartão diz isso em vez de exibir zero.
 */

import { AlertTriangle, RefreshCw, Wallet } from 'lucide-react'

import type { CapitalOverview } from '@/lib/types'

interface BalanceCardsProps {
  data: CapitalOverview
  onRefresh: () => void
  isBusy: boolean
}

function money(value: number): string {
  return `$${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

function relativeTime(iso: string): string {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))

  if (seconds < 60) return `há ${seconds}s`
  if (seconds < 3600) return `há ${Math.round(seconds / 60)}min`

  return `há ${Math.round(seconds / 3600)}h`
}

export function BalanceCards({ data, onRefresh, isBusy }: BalanceCardsProps) {
  const { liveBalance } = data
  const isLive = data.executionMode === 'LIVE'

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {/* ── Dinheiro real na Polymarket ─────────────────────────────────── */}
      <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Na Polymarket
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isBusy}
            className="rounded-md p-1.5 text-emerald-300 transition-colors hover:bg-emerald-500/15 disabled:opacity-50"
            aria-label="Reler saldo da carteira"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>

        {liveBalance ? (
          <>
            <p className="mt-3 text-2xl font-bold text-white">{money(liveBalance.total)}</p>
            <dl className="mt-3 space-y-1 text-xs text-slate-400">
              <div className="flex justify-between gap-2">
                <dt>USDC livre</dt>
                <dd className="font-mono text-slate-200">{money(liveBalance.cash)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Posições abertas</dt>
                <dd className="font-mono text-slate-200">{money(liveBalance.positionsValue)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Carteira</dt>
                <dd className="font-mono text-slate-300">{shortAddress(liveBalance.address)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-slate-500">
              Leitura pública da Polygon, {relativeTime(liveBalance.checkedAt)}. Não usa chave
              privada.
            </p>
            {liveBalance.warnings.length > 0 && (
              <ul className="mt-2 space-y-1">
                {liveBalance.warnings.map((warning) => (
                  <li key={warning} className="flex gap-1.5 text-[11px] text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" aria-hidden="true" />
                    <span>{warning}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <p className="mt-3 text-2xl font-bold text-slate-500">—</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Nenhuma carteira registrada no cofre. Cadastre o endereço em Segurança para o sistema
              ler o saldo — só o endereço, que é informação pública.
            </p>
          </>
        )}
      </div>

      {/* ── Banca da simulação ──────────────────────────────────────────── */}
      <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">Simulação</p>
        <p className="mt-3 text-2xl font-bold text-white">{money(data.simulationEquity)}</p>
        <dl className="mt-3 space-y-1 text-xs text-slate-400">
          <div className="flex justify-between gap-2">
            <dt>Caixa livre</dt>
            <dd className="font-mono text-slate-200">{money(data.simulationCash)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Banca inicial</dt>
            <dd className="font-mono text-slate-200">
              {money(data.policy.simulationStartingBalance)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Último reset</dt>
            <dd className="font-mono text-slate-300">
              {data.policy.simulationResetAt
                ? relativeTime(data.policy.simulationResetAt)
                : 'nunca'}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[11px] text-slate-500">
          Dinheiro fictício, preços e livro de ofertas reais.
        </p>
      </div>

      {/* ── Banca ativa ─────────────────────────────────────────────────── */}
      <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Banca em uso
          </p>
          <span
            className={`rounded px-2 py-0.5 text-[10px] font-bold tracking-wide ${
              isLive
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-cyan-500/20 text-cyan-300'
            }`}
          >
            {isLive ? 'REAL' : 'SIMULAÇÃO'}
          </span>
        </div>
        <p className="mt-3 text-2xl font-bold text-white">{money(data.activeBankroll)}</p>
        <dl className="mt-3 space-y-1 text-xs text-slate-400">
          <div className="flex justify-between gap-2">
            <dt>Exposição permitida</dt>
            <dd className="font-mono text-slate-200">
              {money(data.activeBankroll * data.limits.maxTotalExposureFraction)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Máximo por evento</dt>
            <dd className="font-mono text-slate-200">
              {money(data.activeBankroll * data.limits.maxEventExposureFraction)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>Máximo por ordem</dt>
            <dd className="font-mono text-slate-200">
              {money(data.activeBankroll * data.maxStakeFraction)}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[11px] text-slate-500">
          É este número que dimensiona cada ordem pelo Kelly fracionário.
        </p>
      </div>
    </div>
  )
}
