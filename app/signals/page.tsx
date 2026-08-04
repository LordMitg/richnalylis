'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { useApi } from '@/hooks/useApi'
import { useWebSocket } from '@/hooks/useWebSocket'
import { SignalCard } from '@/components/signals/signal-card'
import { SignalFilters } from '@/components/signals/signal-filters'
import { SignalsStatus } from '@/components/signals/signals-status'
import { TradingModeToggle } from '@/components/signals/trading-mode-toggle'
import { AlertCircle, RefreshCw, ArrowLeft, Zap } from 'lucide-react'

interface Signal {
  id: string
  symbol: string
  type: 'BUY' | 'SELL' | 'HOLD'
  strength: number
  confidence: number
  technicalScore: number
  fundamentalScore: number
  sentiment: 'BULLISH' | 'NEUTRAL' | 'BEARISH'
  indicators: Array<{
    name: string
    value: number
    signal: 'BUY' | 'SELL' | 'NEUTRAL'
  }>
  createdAt: string
  expiresAt: string
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED'
}

interface Config {
  tradingMode: 'MANUAL' | 'AUTOMATIC'
  requireApproval: boolean
}

export default function SignalsPage() {
  const router = useRouter()
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const authCheckedRef = useRef(false)
  const [config, setConfig] = useState<Config>({
    tradingMode: 'MANUAL',
    requireApproval: true,
  })
  const [signals, setSignals] = useState<Signal[]>([])
  const [filteredSignals, setFilteredSignals] = useState<Signal[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingMode, setIsSavingMode] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set())

  // Filtros
  const [signalType, setSignalType] = useState<'ALL' | 'BUY' | 'SELL' | 'HOLD'>('ALL')
  const [sentiment, setSentiment] = useState<'ALL' | 'BULLISH' | 'NEUTRAL' | 'BEARISH'>('ALL')
  const [confidenceMin, setConfidenceMin] = useState(0)
  const [strengthMin, setStrengthMin] = useState(0)

  // Verificar autenticação - APENAS na primeira vez
  useEffect(() => {
    if (authLoading) return // Aguarda auth terminar de carregar
    
    if (!authCheckedRef.current) {
      authCheckedRef.current = true
      if (!isAuthenticated) {
        router.push('/login')
      }
    }
  }, [authLoading, isAuthenticated, router])

  // Função para alterar modo de trading
  const handleModeChange = useCallback(async (newMode: 'MANUAL' | 'AUTOMATIC') => {
    try {
      setIsSavingMode(true)
      
      // Chamada à API para salvar configuração
      const response = await fetch('/api/v1/user/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
        },
        body: JSON.stringify({
          tradingMode: newMode,
          requireApproval: newMode === 'MANUAL',
        }),
      })

      if (!response.ok) {
        throw new Error('Falha ao salvar configuração')
      }

      // Atualizar estado local
      setConfig({
        tradingMode: newMode,
        requireApproval: newMode === 'MANUAL',
      })
    } catch (err) {
      console.error('Erro ao alterar modo de trading:', err)
      throw err
    } finally {
      setIsSavingMode(false)
    }
  }, [])

  // Carregar configuração e sinais
  useEffect(() => {
    // Só carrega se estiver autenticado
    if (!isAuthenticated) {
      return;
    }

    const loadData = async () => {
      if (!user?.id) return

      try {
        setIsLoading(true)
        setError(null)

        // Simular carregamento de configuração (em produção, vir de API)
        // Por enquanto, assumindo modo manual (com aprovação necessária)
        setConfig({
          tradingMode: 'MANUAL',
          requireApproval: true,
        })

        // Carregar sinais do backend
        try {
          const response = await fetch('/api/v1/market/scan', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
            },
          })

          if (response.ok) {
            const data = await response.json()
            // Converter dados da API para formato de Signal
            const formattedSignals: Signal[] = []
            if (data.buy_signals) {
              formattedSignals.push(
                ...data.buy_signals.map((s: any, idx: number) => ({
                  id: `sig_buy_${idx}`,
                  symbol: s.symbol || 'SENSOR_01',
                  type: 'BUY' as const,
                  strength: s.strength || 75,
                  confidence: s.confidence || 82,
                  technicalScore: s.technical_score || 80,
                  fundamentalScore: s.fundamental_score || 85,
                  sentiment: 'BULLISH' as const,
                  indicators: s.indicators || [
                    { name: 'RSI', value: 65, signal: 'BUY' },
                    { name: 'MACD', value: 0.5, signal: 'BUY' },
                    { name: 'EMA', value: 45, signal: 'NEUTRAL' },
                  ],
                  createdAt: new Date().toISOString(),
                  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                  status: 'PENDING',
                }))
              )
            }
            if (data.sell_signals) {
              formattedSignals.push(
                ...data.sell_signals.map((s: any, idx: number) => ({
                  id: `sig_sell_${idx}`,
                  symbol: s.symbol || 'SENSOR_02',
                  type: 'SELL' as const,
                  strength: s.strength || 68,
                  confidence: s.confidence || 75,
                  technicalScore: s.technical_score || 72,
                  fundamentalScore: s.fundamental_score || 70,
                  sentiment: 'BEARISH' as const,
                  indicators: s.indicators || [
                    { name: 'RSI', value: 35, signal: 'SELL' },
                    { name: 'MACD', value: -0.3, signal: 'SELL' },
                    { name: 'EMA', value: 55, signal: 'NEUTRAL' },
                  ],
                  createdAt: new Date().toISOString(),
                  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                  status: 'PENDING',
                }))
              )
            }
            if (data.hold_signals) {
              formattedSignals.push(
                ...data.hold_signals.map((s: any, idx: number) => ({
                  id: `sig_hold_${idx}`,
                  symbol: s.symbol || 'SENSOR_03',
                  type: 'HOLD' as const,
                  strength: s.strength || 55,
                  confidence: s.confidence || 65,
                  technicalScore: s.technical_score || 60,
                  fundamentalScore: s.fundamental_score || 65,
                  sentiment: 'NEUTRAL' as const,
                  indicators: s.indicators || [
                    { name: 'RSI', value: 50, signal: 'NEUTRAL' },
                    { name: 'MACD', value: 0.1, signal: 'NEUTRAL' },
                    { name: 'EMA', value: 50, signal: 'NEUTRAL' },
                  ],
                  createdAt: new Date().toISOString(),
                  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                  status: 'PENDING',
                }))
              )
            }
            setSignals(formattedSignals)
          } else {
            // Se erro na API, usar dados mock
            setSignals(generateMockSignals())
          }
        } catch (err) {
          console.error('Erro ao carregar sinais:', err)
          setSignals(generateMockSignals())
        }
      } catch (err) {
        setError('Erro ao carregar dados')
        console.error(err)
      } finally {
        setIsLoading(false)
      }
    }

    loadData()
  }, [user?.id])

  // Aplicar filtros
  useEffect(() => {
    let filtered = signals

    if (signalType !== 'ALL') {
      filtered = filtered.filter((s) => s.type === signalType)
    }

    if (sentiment !== 'ALL') {
      filtered = filtered.filter((s) => s.sentiment === sentiment)
    }

    filtered = filtered.filter((s) => s.confidence >= confidenceMin && s.strength >= strengthMin)

    setFilteredSignals(filtered)
  }, [signals, signalType, sentiment, confidenceMin, strengthMin])

  const handleApproveSignal = useCallback(async (signalId: string) => {
    setProcessingIds((prev) => new Set([...prev, signalId]))
    try {
      // Simular aprovação
      await new Promise((resolve) => setTimeout(resolve, 500))
      setSignals((prev) =>
        prev.map((s) =>
          s.id === signalId ? { ...s, status: 'APPROVED' } : s
        )
      )
    } catch (err) {
      console.error('Erro ao aprovar sinal:', err)
    } finally {
      setProcessingIds((prev) => {
        const newSet = new Set(prev)
        newSet.delete(signalId)
        return newSet
      })
    }
  }, [])

  const handleRejectSignal = useCallback(async (signalId: string) => {
    setProcessingIds((prev) => new Set([...prev, signalId]))
    try {
      // Simular rejeição
      await new Promise((resolve) => setTimeout(resolve, 500))
      setSignals((prev) =>
        prev.map((s) =>
          s.id === signalId ? { ...s, status: 'REJECTED' } : s
        )
      )
    } catch (err) {
      console.error('Erro ao rejeitar sinal:', err)
    } finally {
      setProcessingIds((prev) => {
        const newSet = new Set(prev)
        newSet.delete(signalId)
        return newSet
      })
    }
  }, [])

  const handleReset = () => {
    setSignalType('ALL')
    setSentiment('ALL')
    setConfidenceMin(0)
    setStrengthMin(0)
  }

  const handleRefresh = async () => {
    setIsLoading(true)
    try {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      setSignals(generateMockSignals())
    } finally {
      setIsLoading(false)
    }
  }

  const pendingCount = signals.filter((s) => s.status === 'PENDING').length
  const executedCount = signals.filter((s) => s.status === 'EXECUTED').length
  const winRate = 72.5

  // Se modo automático, não mostrar sinais (eles são executados automaticamente)
  const shouldShowSignals = config.tradingMode === 'MANUAL' || config.requireApproval

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Header */}
      <div className="border-b border-slate-800 bg-gradient-to-r from-slate-900 to-slate-950 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push('/dashboard')}
                className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-3xl font-bold text-white">Sinais de Trading</h1>
                <p className="text-sm text-slate-400 mt-1">
                  {shouldShowSignals
                    ? 'Gerencie sinais com aprovação manual'
                    : 'Sinais executados automaticamente'}
                </p>
              </div>
            </div>
            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="flex items-center gap-2 px-4 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 rounded-lg text-cyan-300 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading && 'animate-spin'}`} />
              {isLoading ? 'Carregando...' : 'Atualizar'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Trading Mode Toggle */}
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-white mb-3">Modo de Operação</h2>
          <TradingModeToggle
            mode={config.tradingMode}
            onModeChange={handleModeChange}
            isLoading={isSavingMode}
          />
        </div>

        {/* Mode Alert */}
        {!shouldShowSignals && (
          <div className="bg-gradient-to-r from-green-500/20 to-emerald-500/20 border border-green-500/30 rounded-lg p-4 mb-6 flex items-start gap-3">
            <Zap className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-green-300">Modo Automático Ativo</p>
              <p className="text-sm text-green-200 mt-1">
                Todos os sinais são executados automaticamente. Não há sinais pendentes de aprovação.
              </p>
            </div>
          </div>
        )}

        {shouldShowSignals && (
          <>
            {/* Status Cards */}
            <SignalsStatus
              totalSignals={signals.length}
              pendingApproval={pendingCount}
              executedToday={executedCount}
              winRate={winRate}
              isManualApprovalMode={true}
              lastScanTime={new Date().toISOString()}
            />

            {/* Filters */}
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

            {/* Results */}
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="w-12 h-12 rounded-full border-4 border-slate-700 border-t-cyan-500 animate-spin mb-4" />
                <p className="text-slate-400">Carregando sinais...</p>
              </div>
            ) : error ? (
              <div className="bg-red-500/20 border border-red-500/30 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-red-300">Erro</p>
                  <p className="text-sm text-red-200 mt-1">{error}</p>
                </div>
              </div>
            ) : filteredSignals.length === 0 ? (
              <div className="text-center py-20">
                <AlertCircle className="w-12 h-12 text-slate-600 mx-auto mb-4" />
                <p className="text-slate-400 mb-2">Nenhum sinal encontrado</p>
                <p className="text-sm text-slate-500">
                  Tente ajustar os filtros ou clique em "Atualizar"
                </p>
              </div>
            ) : (
              <>
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm text-slate-400">
                    Mostrando {filteredSignals.length} de {signals.length} sinais
                  </p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredSignals.map((signal) => (
                    <SignalCard
                      key={signal.id}
                      {...signal}
                      isManualApprovalMode={true}
                      isPending={processingIds.has(signal.id)}
                      onApprove={handleApproveSignal}
                      onReject={handleRejectSignal}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {/* Footer info */}
        <div className="mt-12 border-t border-slate-800 pt-6 text-center text-sm text-slate-500">
          <p>
            {config.tradingMode === 'MANUAL'
              ? 'Você está operando em modo manual. Aprovar sinais antes da execução.'
              : 'Você está operando em modo automático. Sinais são executados automaticamente.'}
          </p>
        </div>
      </div>
    </div>
  )
}

function generateMockSignals(): Signal[] {
  const symbols = ['SENSOR_01', 'SENSOR_02', 'SENSOR_03', 'SENSOR_04', 'SENSOR_05']
  const types: Array<'BUY' | 'SELL' | 'HOLD'> = ['BUY', 'SELL', 'HOLD']
  const sentiments: Array<'BULLISH' | 'NEUTRAL' | 'BEARISH'> = ['BULLISH', 'NEUTRAL', 'BEARISH']

  return symbols.flatMap((symbol) =>
    types.map((type, idx) => ({
      id: `sig_${symbol}_${type}_${idx}`,
      symbol,
      type,
      strength: Math.floor(Math.random() * 40 + 60),
      confidence: Math.floor(Math.random() * 35 + 65),
      technicalScore: Math.floor(Math.random() * 40 + 60),
      fundamentalScore: Math.floor(Math.random() * 40 + 60),
      sentiment: sentiments[types.indexOf(type)],
      indicators: [
        {
          name: 'RSI',
          value: type === 'BUY' ? Math.random() * 30 + 60 : Math.random() * 30 + 20,
          signal: type,
        },
        {
          name: 'MACD',
          value: type === 'BUY' ? Math.random() * 0.5 + 0.3 : Math.random() * 0.5 - 0.8,
          signal: type,
        },
        {
          name: 'EMA',
          value: Math.random() * 50,
          signal: 'NEUTRAL' as const,
        },
      ],
      createdAt: new Date(Date.now() - Math.random() * 3600000).toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      status: 'PENDING' as const,
    }))
  )
}
