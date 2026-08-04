'use client'

/**
 * SINAIS DE TRADING
 *
 * Os sinais vêm de `/api/v1/signals`, calculados a partir de indicadores
 * técnicos (RSI, MACD, EMA, ATR) sobre a série de preços. A versão anterior
 * caía em `generateMockSignals()` — números sorteados que mudavam a cada
 * "Atualizar" e transformavam qualquer decisão de trade em um chute.
 *
 * Aprovar um sinal é uma chamada ao servidor: é ele que dimensiona a posição
 * pelo risco configurado e registra a decisão, então recarregar a página não
 * ressuscita um sinal já rejeitado.
 */

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, ArrowLeft, RefreshCw, Zap } from 'lucide-react'

import { SignalCard } from '@/components/signals/signal-card'
import { SignalFilters } from '@/components/signals/signal-filters'
import { SignalsStatus } from '@/components/signals/signals-status'
import { TradingModeToggle } from '@/components/signals/trading-mode-toggle'
import { apiFetch, useApi, useTrades } from '@/hooks/useApi'
import { useSignals } from '@/hooks/useSignals'

interface ConfigPayload {
  tradingMode: 'MANUAL' | 'AUTOMATIC'
  executionMode: 'PAPER' | 'LIVE'
  requireApproval: boolean
  defaultRiskPercentage: number
}

export default function SignalsPage() {
  const router = useRouter()

  const {
    data: config,
    error: configError,
    refetch: refetchConfig,
  } = useApi<ConfigPayload>('/api/v1/config')

  const {
    signals,
    stats,
    simulated,
    isLoading,
    isValidating,
    error,
    actionError,
    pendingId,
    refetch,
    decide,
  } = useSignals()

  // Taxa de acerto real do histórico, não um número fixo na página.
  const { data: tradesData } = useTrades({ status: 'CLOSED', limit: 500 }, 60_000)

  const [isSavingMode, setIsSavingMode] = useState(false)

  const [signalType, setSignalType] = useState<'ALL' | 'BUY' | 'SELL' | 'HOLD'>('ALL')
  const [sentiment, setSentiment] = useState<'ALL' | 'BULLISH' | 'NEUTRAL' | 'BEARISH'>('ALL')
  const [confidenceMin, setConfidenceMin] = useState(0)
  const [strengthMin, setStrengthMin] = useState(0)

  const tradingMode = config?.tradingMode ?? 'MANUAL'
  const requireApproval = config?.requireApproval ?? true

  const handleModeChange = useCallback(
    async (newMode: 'MANUAL' | 'AUTOMATIC') => {
      setIsSavingMode(true)

      try {
        await apiFetch('/api/v1/config', {
          method: 'PATCH',
          body: JSON.stringify({ tradingMode: newMode }),
        })

        await Promise.all([refetchConfig(), refetch()])
      } finally {
        setIsSavingMode(false)
      }
    },
    [refetchConfig, refetch],
  )

  const filteredSignals = useMemo(
    () =>
      signals.filter((signal) => {
        if (signalType !== 'ALL' && signal.type !== signalType) return false
        if (sentiment !== 'ALL' && signal.sentiment !== sentiment) return false
        return signal.confidence >= confidenceMin && signal.strength >= strengthMin
      }),
    [signals, signalType, sentiment, confidenceMin, strengthMin],
  )

  const pendingCount = signals.filter(
    (signal) => signal.type !== 'HOLD' && (signal.status ?? 'PENDING') === 'PENDING',
  ).length

  const executedCount = signals.filter((signal) => signal.status === 'EXECUTED').length

  const handleReset = () => {
    setSignalType('ALL')
    setSentiment('ALL')
    setConfidenceMin(0)
    setStrengthMin(0)
  }

  const shouldShowSignals = tradingMode === 'MANUAL' || requireApproval
  const readError = error ?? configError

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-gradient-to-r from-slate-900 to-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push('/dashboard')}
                className="rounded-lg p-2 transition-colors hover:bg-slate-800"
                aria-label="Voltar para a visão geral"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-2xl font-bold text-white">Sinais de trading</h1>
                <p className="mt-1 text-sm text-slate-400">
                  {shouldShowSignals
                    ? 'Cada sinal precisa da sua aprovação antes de virar posição'
                    : 'Sinais executados automaticamente pelo motor'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {simulated && (
                <span className="hidden rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300 sm:block">
                  Dados simulados
                </span>
              )}
              <button
                onClick={() => refetch()}
                disabled={isValidating}
                className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/20 px-4 py-2 text-sm font-medium text-cyan-300 transition-colors hover:bg-cyan-500/30 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${isValidating ? 'animate-spin' : ''}`} />
                Atualizar
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h2 className="mb-3 text-lg font-semibold text-white">Modo de operação</h2>
          <TradingModeToggle
            mode={tradingMode}
            onModeChange={handleModeChange}
            isLoading={isSavingMode}
          />
        </div>

        {actionError && (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" />
            <div>
              <p className="font-semibold text-red-300">A decisão não foi aplicada</p>
              <p className="mt-1 text-sm text-red-200">{actionError}</p>
            </div>
          </div>
        )}

        {!shouldShowSignals && (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-green-500/30 bg-gradient-to-r from-green-500/20 to-emerald-500/20 p-4">
            <Zap className="mt-0.5 h-5 w-5 flex-shrink-0 text-green-400" />
            <div>
              <p className="font-semibold text-green-300">Modo automático ativo</p>
              <p className="mt-1 text-sm text-green-200">
                O motor executa os sinais sem passar por você. Volte para o modo manual se quiser
                aprovar cada operação.
              </p>
            </div>
          </div>
        )}

        {shouldShowSignals && (
          <>
            <SignalsStatus
              totalSignals={stats.total}
              pendingApproval={pendingCount}
              executedToday={executedCount}
              winRate={tradesData?.stats.winRate ?? 0}
              isManualApprovalMode
              lastScanTime={new Date().toISOString()}
            />

            <SignalFilters
              signalType={signalType}
              sentiment={sentiment}
              confidenceMin={confidenceMin}
              strengthMin={strengthMin}
              onSignalTypeChange={setSignalType}
              onSentimentChange={setSentiment}
              onConfidenceMinChange={setConfidenceMin}
              onStrengthMinChange={setStrengthMin}
              onReset={handleReset}
            />

            {isLoading && signals.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-slate-700 border-t-cyan-500" />
                <p className="text-slate-400">Calculando indicadores...</p>
              </div>
            ) : readError ? (
              <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/20 p-4">
                <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" />
                <div>
                  <p className="font-semibold text-red-300">Não foi possível carregar os sinais</p>
                  <p className="mt-1 text-sm text-red-200">{readError.message}</p>
                </div>
              </div>
            ) : filteredSignals.length === 0 ? (
              <div className="py-20 text-center">
                <AlertCircle className="mx-auto mb-4 h-12 w-12 text-slate-600" />
                <p className="mb-2 text-slate-400">Nenhum sinal atende aos filtros</p>
                <p className="text-sm text-slate-500">
                  Reduza a confiança mínima ou limpe os filtros para ver o restante.
                </p>
              </div>
            ) : (
              <>
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm text-slate-400">
                    Mostrando {filteredSignals.length} de {signals.length} sinais
                  </p>
                  <p className="text-xs text-slate-500">
                    Confiança média: {stats.averageConfidence}%
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredSignals.map((signal) => (
                    <SignalCard
                      key={signal.id}
                      id={signal.id}
                      symbol={signal.symbol}
                      type={signal.type}
                      strength={signal.strength}
                      confidence={signal.confidence}
                      technicalScore={signal.technicalScore}
                      fundamentalScore={signal.fundamentalScore}
                      sentiment={signal.sentiment}
                      // 'HOLD' vira 'NEUTRAL': é o vocabulário que o card entende.
                      indicators={signal.indicators.map((indicator) => ({
                        name: indicator.name,
                        value: indicator.value,
                        signal: indicator.signal === 'HOLD' ? 'NEUTRAL' : indicator.signal,
                      }))}
                      createdAt={signal.createdAt}
                      expiresAt={signal.expiresAt}
                      isManualApprovalMode={
                        signal.type !== 'HOLD' && (signal.status ?? 'PENDING') === 'PENDING'
                      }
                      isPending={pendingId === signal.id}
                      onApprove={(id) => decide(id, 'APPROVED')}
                      onReject={(id) => decide(id, 'REJECTED')}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <div className="mt-12 border-t border-slate-800 pt-6 text-center text-sm text-slate-500">
          <p>
            {tradingMode === 'MANUAL'
              ? 'Modo manual: nada é executado sem sua aprovação.'
              : 'Modo automático: o motor executa por conta própria.'}
          </p>
        </div>
      </div>
    </div>
  )
}
