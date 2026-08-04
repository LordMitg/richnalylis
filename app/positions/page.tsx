'use client'

/**
 * POSIÇÕES
 *
 * Abertas vêm de `/api/v1/portfolio` (já reavaliadas a preço de mercado a cada
 * ciclo) e fechadas de `/api/v1/positions?status=CLOSED`. Antes a página
 * carregava seis posições fixas escritas no código — nada do que era exibido
 * tinha relação com o estado real da conta, e fechar uma posição não fazia nada.
 */

import { useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Eye, EyeOff, RefreshCw, TrendingUp, X } from 'lucide-react'

import { useApi } from '@/hooks/useApi'
import { usePortfolio } from '@/hooks/usePortfolio'
import type { Position } from '@/lib/types'
import {
  cn,
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatPercentage,
  getTimeAgo,
} from '@/lib/utils'

type SortKey = 'date' | 'pnl' | 'symbol'

interface PositionStats {
  count: number
  totalPnL: number
  wins: number
  losses: number
  winRate: number
  averageWin: number
  averageLoss: number
  profitFactor: number
  largestWin: number
  largestLoss: number
}

/** Estatísticas de um conjunto de posições. */
function computeStats(positions: Position[]): PositionStats {
  const wins = positions.filter((position) => position.pnl > 0)
  const losses = positions.filter((position) => position.pnl < 0)

  const grossProfit = wins.reduce((sum, position) => sum + position.pnl, 0)
  const grossLoss = Math.abs(losses.reduce((sum, position) => sum + position.pnl, 0))

  return {
    count: positions.length,
    totalPnL: positions.reduce((sum, position) => sum + position.pnl, 0),
    wins: wins.length,
    losses: losses.length,
    winRate: positions.length === 0 ? 0 : (wins.length / positions.length) * 100,
    averageWin: wins.length === 0 ? 0 : grossProfit / wins.length,
    averageLoss: losses.length === 0 ? 0 : grossLoss / losses.length,
    // Sem perdas o fator seria infinito; 0 evita exibir "Infinity".
    profitFactor: grossLoss === 0 ? (grossProfit > 0 ? 99.99 : 0) : grossProfit / grossLoss,
    largestWin: wins.length === 0 ? 0 : Math.max(...wins.map((position) => position.pnl)),
    largestLoss: losses.length === 0 ? 0 : Math.min(...losses.map((position) => position.pnl)),
  }
}

export default function PositionsPage() {
  const router = useRouter()

  const {
    portfolio,
    positions: openPositions,
    isLoading,
    error,
    actionError,
    isMutating,
    refetch,
    closePosition,
  } = usePortfolio()

  const { data: closedData, refetch: refetchClosed } = useApi<{ positions: Position[] }>(
    '/api/v1/positions?status=CLOSED',
  )

  const closedPositions = closedData?.positions ?? []

  const [activeTab, setActiveTab] = useState<'open' | 'closed'>('open')
  const [sortBy, setSortBy] = useState<SortKey>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [filterSymbol, setFilterSymbol] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [closingId, setClosingId] = useState<string | null>(null)

  const source = activeTab === 'open' ? openPositions : closedPositions
  const stats = useMemo(() => computeStats(source), [source])

  const displayPositions = useMemo(() => {
    const term = filterSymbol.trim().toUpperCase()

    const filtered = term
      ? source.filter((position) => position.symbol.toUpperCase().includes(term))
      : [...source]

    return filtered.sort((a, b) => {
      let comparison = 0

      if (sortBy === 'date') {
        comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      } else if (sortBy === 'pnl') {
        comparison = a.pnl - b.pnl
      } else {
        comparison = a.symbol.localeCompare(b.symbol)
      }

      return sortOrder === 'asc' ? comparison : -comparison
    })
  }, [source, filterSymbol, sortBy, sortOrder])

  const handleClose = async (id: string) => {
    setClosingId(id)

    const success = await closePosition(id)

    // O histórico só muda quando o fechamento dá certo.
    if (success) await refetchClosed()

    setClosingId(null)
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      <header className="sticky top-0 z-40 border-b border-cyan-500/10 bg-gradient-to-b from-slate-950/95 to-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/dashboard')}
              className="rounded-lg p-2 transition hover:bg-slate-800"
              aria-label="Voltar para a visão geral"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-white">Posições</h1>
              <p className="mt-1 text-sm text-slate-400">
                Saldo livre {formatCurrency(portfolio?.availableBalance ?? 0)} · patrimônio{' '}
                {formatCurrency(portfolio?.totalBalance ?? 0)}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              refetch()
              refetchClosed()
            }}
            className="flex items-center gap-2 rounded-lg border border-slate-700/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-300"
          >
            <RefreshCw size={14} />
            Atualizar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8">
        {(error || actionError) && (
          <div className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            {actionError ?? error?.message}
          </div>
        )}

        <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <StatsCard label="Abertas" value={formatNumber(openPositions.length, 0)} highlight="cyan" />
          <StatsCard
            label="Fechadas"
            value={formatNumber(closedPositions.length, 0)}
            highlight="emerald"
          />
          <StatsCard
            label="P&L do conjunto"
            value={formatCurrency(stats.totalPnL)}
            highlight={stats.totalPnL >= 0 ? 'emerald' : 'red'}
          />
          <StatsCard
            label="Taxa de acerto"
            value={formatPercentage(stats.winRate, 1, false)}
            highlight="amber"
          />
          <StatsCard label="Fator de lucro" value={formatNumber(stats.profitFactor, 2)} highlight="purple" />
          <StatsCard
            label="Nível de risco"
            value={riskLabel(portfolio?.riskLevel)}
            highlight={portfolio?.riskLevel === 'HIGH' ? 'red' : 'cyan'}
          />
        </div>

        {activeTab === 'closed' && closedPositions.length > 0 && (
          <div className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-3">
            <DetailedStatsCard
              label="Maior ganho"
              value={formatCurrency(stats.largestWin)}
              color="emerald"
            />
            <DetailedStatsCard
              label="Maior perda"
              value={formatCurrency(stats.largestLoss)}
              color="red"
            />
            <DetailedStatsCard
              label="Ganho médio"
              value={formatCurrency(stats.averageWin)}
              color="amber"
            />
          </div>
        )}

        <div className="mb-6 flex gap-2 border-b border-slate-800">
          <TabButton active={activeTab === 'open'} onClick={() => setActiveTab('open')}>
            <TrendingUp className="h-4 w-4" />
            Abertas ({openPositions.length})
          </TabButton>
          <TabButton active={activeTab === 'closed'} onClick={() => setActiveTab('closed')}>
            Fechadas ({closedPositions.length})
          </TabButton>
        </div>

        <div className="mb-6 flex flex-wrap gap-4">
          <input
            type="text"
            placeholder="Buscar por símbolo..."
            value={filterSymbol}
            onChange={(event) => setFilterSymbol(event.target.value)}
            aria-label="Buscar por símbolo"
            className="rounded-lg border border-slate-700 bg-slate-800/50 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
          />
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortKey)}
            aria-label="Ordenar por"
            className="rounded-lg border border-slate-700 bg-slate-800/50 px-3 py-2 text-sm text-white focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="date">Ordenar: data</option>
            <option value="pnl">Ordenar: P&amp;L</option>
            <option value="symbol">Ordenar: símbolo</option>
          </select>
          <button
            onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            className="rounded-lg border border-slate-700 bg-slate-800/50 px-3 py-2 text-sm text-white transition hover:border-cyan-500/50"
          >
            {sortOrder === 'asc' ? 'Crescente' : 'Decrescente'}
          </button>
        </div>

        {isLoading && source.length === 0 ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((index) => (
              <div key={index} className="h-20 animate-pulse rounded-lg bg-slate-800/50" />
            ))}
          </div>
        ) : displayPositions.length > 0 ? (
          <div className="flex flex-col gap-3">
            {displayPositions.map((position) => (
              <PositionRow
                key={position.id}
                position={position}
                isExpanded={expanded[position.id] ?? false}
                onToggle={() =>
                  setExpanded((prev) => ({ ...prev, [position.id]: !prev[position.id] }))
                }
                onClose={activeTab === 'open' ? () => handleClose(position.id) : undefined}
                isClosing={closingId === position.id && isMutating}
              />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center text-slate-400">
            <p className="text-sm">
              {activeTab === 'open'
                ? 'Nenhuma posição aberta. Aprove um sinal para abrir a primeira.'
                : 'Nenhuma posição fechada até agora.'}
            </p>
          </div>
        )}
      </main>
    </div>
  )
}

function riskLabel(level: 'LOW' | 'MEDIUM' | 'HIGH' | undefined): string {
  if (level === 'HIGH') return 'Alto'
  if (level === 'MEDIUM') return 'Médio'
  return 'Baixo'
}

const highlightStyles: Record<string, string> = {
  cyan: 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400',
  emerald: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
  red: 'bg-red-500/10 border-red-500/20 text-red-400',
  amber: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
  purple: 'bg-purple-500/10 border-purple-500/20 text-purple-400',
}

function StatsCard({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: keyof typeof highlightStyles
}) {
  const styles = highlight
    ? highlightStyles[highlight]
    : 'bg-slate-800/50 border-slate-700/50 text-slate-300'

  return (
    <div className={cn('rounded-lg border p-4', styles)}>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-2 text-lg font-bold">{value}</p>
    </div>
  )
}

function DetailedStatsCard({
  label,
  value,
  color,
}: {
  label: string
  value: string
  color: 'emerald' | 'red' | 'amber'
}) {
  return (
    <div className={cn('rounded-lg border p-4', highlightStyles[color])}>
      <p className="mb-1 text-xs text-slate-400">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition',
        active
          ? 'border-cyan-500 text-cyan-400'
          : 'border-transparent text-slate-400 hover:text-slate-300',
      )}
    >
      {children}
    </button>
  )
}

function PositionRow({
  position,
  isExpanded,
  onToggle,
  onClose,
  isClosing,
}: {
  position: Position
  isExpanded: boolean
  onToggle: () => void
  onClose?: () => void
  isClosing: boolean
}) {
  const isPositive = position.pnl >= 0

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-800/30 transition hover:bg-slate-800/50">
      <div className="flex items-center gap-3 p-4">
        <button
          onClick={onToggle}
          className="flex flex-1 items-center gap-4 text-left"
          aria-expanded={isExpanded}
        >
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-slate-700 text-xs font-bold">
            {position.symbol.slice(0, 3)}
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-white">{position.symbol}</p>
            <p
              className={cn(
                'text-xs',
                position.type === 'SHORT' ? 'text-red-400' : 'text-emerald-400',
              )}
            >
              {position.type === 'SHORT' ? 'Venda' : 'Compra'} ·{' '}
              {formatNumber(position.quantity, 6)} un.
              {position.leverage && position.leverage > 1 ? ` · ${position.leverage}x` : ''}
            </p>
          </div>

          <div className="hidden text-right sm:block">
            <p className="font-semibold text-white">{formatCurrency(position.entryPrice)}</p>
            <p className="text-xs text-slate-400">Entrada</p>
          </div>

          <div className="hidden text-right sm:block">
            <p className="font-semibold text-white">{formatCurrency(position.currentPrice)}</p>
            <p className="text-xs text-slate-400">Atual</p>
          </div>

          <div
            className={cn(
              'min-w-24 text-right',
              isPositive ? 'text-emerald-400' : 'text-red-400',
            )}
          >
            <p className="text-lg font-bold">{formatCurrency(position.pnl)}</p>
            <p className="text-xs">{formatPercentage(position.pnlPercentage)}</p>
          </div>

          <span className="ml-2 text-slate-400">
            {isExpanded ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </span>
        </button>

        {onClose && (
          <button
            onClick={onClose}
            disabled={isClosing}
            className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            {isClosing ? 'Fechando...' : 'Fechar'}
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="grid grid-cols-2 gap-4 border-t border-slate-700 px-4 pb-4 pt-4 text-sm md:grid-cols-4">
          <div>
            <p className="mb-1 text-xs text-slate-400">Stop loss</p>
            <p className="font-semibold text-red-400">
              {position.stopLoss ? formatCurrency(position.stopLoss) : '—'}
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-400">Alvo</p>
            <p className="font-semibold text-emerald-400">
              {position.targetPrice ? formatCurrency(position.targetPrice) : '—'}
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-400">Risco definido</p>
            <p className="font-semibold text-slate-300">
              {formatPercentage(position.riskPercentage, 1, false)}
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-400">
              {position.status === 'CLOSED' ? 'Fechada em' : 'Aberta'}
            </p>
            <p className="font-semibold text-slate-300">
              {position.status === 'CLOSED'
                ? formatDateTime(position.updatedAt)
                : getTimeAgo(position.createdAt)}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
