'use client'

/**
 * HISTÓRICO DE TRADES
 *
 * Os filtros, a ordenação e as estatísticas são resolvidos no servidor
 * (`/api/v1/trades`). Antes eram calculados aqui sobre a primeira página de
 * resultados, o que fazia "P&L total" mudar de valor conforme a paginação —
 * um total precisa considerar o conjunto filtrado inteiro, não a página atual.
 */

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, RefreshCw, Search } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { useTrades, type TradesQuery } from '@/hooks/useApi'
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatPercentage,
  getPnLColor,
} from '@/lib/utils'

const PAGE_SIZE = 25

const selectClass =
  'w-full h-10 rounded-lg border border-slate-700/60 bg-slate-900/70 px-3 text-sm text-slate-100 focus:border-cyan-500/60 focus:outline-none'

export default function HistoryPage() {
  const router = useRouter()

  const [symbolInput, setSymbolInput] = useState('')
  const [symbol, setSymbol] = useState('')
  const [type, setType] = useState<'' | 'BUY' | 'SELL'>('')
  const [status, setStatus] = useState<'' | 'OPEN' | 'CLOSED' | 'PENDING'>('')
  const [sortBy, setSortBy] = useState<'date' | 'pnl' | 'symbol'>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(0)

  // Debounce da busca: sem isso cada tecla dispararia uma requisição.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSymbol(symbolInput.trim())
      setPage(0)
    }, 350)

    return () => clearTimeout(timer)
  }, [symbolInput])

  const query = useMemo<TradesQuery>(
    () => ({
      symbol: symbol || undefined,
      type: type || undefined,
      status: status || undefined,
      sortBy,
      sortOrder,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    }),
    [symbol, type, status, sortBy, sortOrder, page],
  )

  const { data, error, isLoading, isValidating, refetch } = useTrades(query)

  const trades = data?.trades ?? []
  const stats = data?.stats
  const total = data?.total ?? 0
  const lastPage = Math.max(Math.ceil(total / PAGE_SIZE) - 1, 0)

  const summary = [
    { label: 'Operações', value: formatNumber(total, 0) },
    { label: 'Fechadas', value: formatNumber(stats?.closedTrades ?? 0, 0) },
    {
      label: 'P&L acumulado',
      value: formatCurrency(stats?.totalPnL ?? 0),
      tone: getPnLColor(stats?.totalPnL ?? 0),
    },
    { label: 'Taxa de acerto', value: formatPercentage(stats?.winRate ?? 0, 1, false) },
    {
      label: 'Fator de lucro',
      value: formatNumber(stats?.profitFactor ?? 0, 2),
    },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-cyan-900/20 bg-slate-900/50">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/dashboard')}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
              aria-label="Voltar para a visão geral"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-xl font-bold">Histórico de operações</h1>
              <p className="text-xs text-slate-400">
                Filtros e estatísticas calculados sobre o conjunto completo
              </p>
            </div>
          </div>

          <button
            onClick={() => refetch()}
            className="flex items-center gap-2 rounded-lg border border-slate-700/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-300"
          >
            <RefreshCw size={14} className={isValidating ? 'animate-spin' : undefined} />
            Atualizar
          </button>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8">
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            {error.message}
          </div>
        )}

        {/* Resumo */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {summary.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-cyan-900/20 bg-slate-900/40 p-4"
            >
              <p className="text-xs uppercase tracking-wider text-slate-500">{item.label}</p>
              <p className={cn('mt-2 text-xl font-bold', item.tone ?? 'text-slate-100')}>
                {item.value}
              </p>
            </div>
          ))}
        </section>

        {/* Filtros */}
        <section className="rounded-lg border border-cyan-900/20 bg-slate-900/40 p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="symbol" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Símbolo
              </label>
              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  id="symbol"
                  value={symbolInput}
                  onChange={(event) => setSymbolInput(event.target.value)}
                  placeholder="BTC, ETH..."
                  className={cn(selectClass, 'pl-9')}
                />
              </div>
            </div>

            <div>
              <label htmlFor="type" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Direção
              </label>
              <select
                id="type"
                value={type}
                onChange={(event) => {
                  setType(event.target.value as typeof type)
                  setPage(0)
                }}
                className={selectClass}
              >
                <option value="">Todas</option>
                <option value="BUY">Compra</option>
                <option value="SELL">Venda</option>
              </select>
            </div>

            <div>
              <label htmlFor="status" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Situação
              </label>
              <select
                id="status"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as typeof status)
                  setPage(0)
                }}
                className={selectClass}
              >
                <option value="">Todas</option>
                <option value="OPEN">Aberta</option>
                <option value="CLOSED">Fechada</option>
                <option value="PENDING">Pendente</option>
              </select>
            </div>

            <div>
              <label htmlFor="sort" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Ordenar por
              </label>
              <select
                id="sort"
                value={`${sortBy}:${sortOrder}`}
                onChange={(event) => {
                  const [nextSortBy, nextOrder] = event.target.value.split(':')
                  setSortBy(nextSortBy as typeof sortBy)
                  setSortOrder(nextOrder as typeof sortOrder)
                  setPage(0)
                }}
                className={selectClass}
              >
                <option value="date:desc">Data (mais recente)</option>
                <option value="date:asc">Data (mais antiga)</option>
                <option value="pnl:desc">P&amp;L (maior)</option>
                <option value="pnl:asc">P&amp;L (menor)</option>
                <option value="symbol:asc">Símbolo (A-Z)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Tabela */}
        <section className="rounded-lg border border-cyan-900/20 bg-slate-900/40">
          <div className="flex items-center justify-between border-b border-slate-800/60 px-5 py-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
              Operações
            </h2>
            <span className="text-xs text-slate-500">
              {total === 0
                ? 'Nenhum registro'
                : `${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + trades.length} de ${total}`}
            </span>
          </div>

          {isLoading && trades.length === 0 ? (
            <div className="flex flex-col gap-3 p-5">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="h-12 animate-pulse rounded bg-slate-800/60" />
              ))}
            </div>
          ) : trades.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm text-slate-400">
                Nenhuma operação registrada ainda. Aprove um sinal para abrir a primeira posição.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800/60 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3 font-semibold">Símbolo</th>
                    <th className="px-5 py-3 font-semibold">Direção</th>
                    <th className="px-5 py-3 font-semibold">Quantidade</th>
                    <th className="px-5 py-3 font-semibold">Entrada</th>
                    <th className="px-5 py-3 font-semibold">Saída</th>
                    <th className="px-5 py-3 font-semibold">P&amp;L</th>
                    <th className="px-5 py-3 font-semibold">Aberta em</th>
                  </tr>
                </thead>
                <tbody>
                  {trades.map((trade) => (
                    <tr
                      key={trade.id}
                      className="border-b border-slate-800/40 transition hover:bg-slate-800/30"
                    >
                      <td className="px-5 py-3 font-semibold text-slate-100">{trade.symbol}</td>
                      <td className="px-5 py-3">
                        <span
                          className={cn(
                            'rounded px-2 py-1 text-xs font-semibold',
                            trade.type === 'BUY'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-red-500/10 text-red-400',
                          )}
                        >
                          {trade.type === 'BUY' ? 'Compra' : 'Venda'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-400">{formatNumber(trade.quantity, 6)}</td>
                      <td className="px-5 py-3 text-slate-400">{formatCurrency(trade.entryPrice)}</td>
                      <td className="px-5 py-3 text-slate-400">
                        {trade.exitPrice === undefined ? '—' : formatCurrency(trade.exitPrice)}
                      </td>
                      <td className={cn('px-5 py-3 font-semibold', getPnLColor(trade.pnl ?? 0))}>
                        {trade.pnl === undefined ? '—' : formatCurrency(trade.pnl)}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">
                        {formatDateTime(trade.openedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-slate-800/60 px-5 py-4">
              <button
                onClick={() => setPage((current) => Math.max(current - 1, 0))}
                disabled={page === 0}
                className="rounded-lg border border-slate-700/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-cyan-500/40 disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="text-xs text-slate-500">
                Página {page + 1} de {lastPage + 1}
              </span>
              <button
                onClick={() => setPage((current) => (data?.hasMore ? current + 1 : current))}
                disabled={!data?.hasMore}
                className="rounded-lg border border-slate-700/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-cyan-500/40 disabled:opacity-40"
              >
                Próxima
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
