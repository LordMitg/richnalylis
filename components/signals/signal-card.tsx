'use client'

import React from 'react'
import { TrendingUp, TrendingDown, AlertCircle, CheckCircle2, Zap } from 'lucide-react'

interface SignalCardProps {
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
  onApprove?: (id: string) => void
  onReject?: (id: string) => void
  isManualApprovalMode: boolean
  isPending?: boolean
}

export function SignalCard({
  id,
  symbol,
  type,
  strength,
  confidence,
  technicalScore,
  fundamentalScore,
  sentiment,
  indicators,
  createdAt,
  expiresAt,
  onApprove,
  onReject,
  isManualApprovalMode,
  isPending = false,
}: SignalCardProps) {
  const typeColor = {
    BUY: 'from-green-500/20 to-emerald-500/20 border-green-500/30',
    SELL: 'from-red-500/20 to-rose-500/20 border-red-500/30',
    HOLD: 'from-yellow-500/20 to-amber-500/20 border-yellow-500/30',
  }

  const typeTextColor = {
    BUY: 'text-green-400',
    SELL: 'text-red-400',
    HOLD: 'text-yellow-400',
  }

  const sentimentColor = {
    BULLISH: 'bg-green-500/20 text-green-300 border-green-500/30',
    NEUTRAL: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
    BEARISH: 'bg-red-500/20 text-red-300 border-red-500/30',
  }

  const typeIcon = {
    BUY: <TrendingUp className="w-5 h-5" />,
    SELL: <TrendingDown className="w-5 h-5" />,
    HOLD: <AlertCircle className="w-5 h-5" />,
  }

  const getScoreColor = (score: number) => {
    if (score >= 75) return 'text-green-400'
    if (score >= 50) return 'text-yellow-400'
    return 'text-red-400'
  }

  const createdDate = new Date(createdAt)
  const expiryDate = new Date(expiresAt)
  const now = new Date()
  const timeRemaining = expiryDate.getTime() - now.getTime()
  const hoursRemaining = Math.floor(timeRemaining / (1000 * 60 * 60))
  const minutesRemaining = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60))

  return (
    <div
      className={`bg-gradient-to-br ${typeColor[type]} border rounded-lg p-6 transition-all hover:shadow-lg`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg bg-slate-900/50 ${typeTextColor[type]}`}>
            {typeIcon[type]}
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">{symbol}</h3>
            <p className="text-sm text-slate-400">Sinal #{id.slice(0, 8)}</p>
          </div>
        </div>
        <div className={`px-3 py-1 rounded-full text-sm font-semibold border ${sentimentColor[sentiment]}`}>
          {sentiment === 'BULLISH' && '📈 Bullish'}
          {sentiment === 'NEUTRAL' && '➡️ Neutro'}
          {sentiment === 'BEARISH' && '📉 Bearish'}
        </div>
      </div>

      {/* Main Metrics */}
      <div className="grid grid-cols-4 gap-3 mb-5">
        <div className="bg-slate-900/50 rounded-lg p-3">
          <p className="text-xs text-slate-400 mb-1">Força</p>
          <div className="flex items-end gap-1">
            <span className="text-lg font-bold text-white">{strength}</span>
            <span className="text-xs text-slate-500">/100</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2">
            <div
              className="bg-gradient-to-r from-cyan-500 to-blue-500 h-1.5 rounded-full"
              style={{ width: `${strength}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900/50 rounded-lg p-3">
          <p className="text-xs text-slate-400 mb-1">Confiança</p>
          <div className="flex items-end gap-1">
            <span className={`text-lg font-bold ${getScoreColor(confidence)}`}>{confidence}</span>
            <span className="text-xs text-slate-500">/100</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2">
            <div
              className={`h-1.5 rounded-full ${
                confidence >= 75
                  ? 'bg-green-500'
                  : confidence >= 50
                    ? 'bg-yellow-500'
                    : 'bg-red-500'
              }`}
              style={{ width: `${confidence}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900/50 rounded-lg p-3">
          <p className="text-xs text-slate-400 mb-1">Técnico</p>
          <div className="flex items-end gap-1">
            <span className={`text-lg font-bold ${getScoreColor(technicalScore)}`}>
              {technicalScore}
            </span>
            <span className="text-xs text-slate-500">/100</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2">
            <div
              className={`h-1.5 rounded-full ${
                technicalScore >= 75
                  ? 'bg-green-500'
                  : technicalScore >= 50
                    ? 'bg-yellow-500'
                    : 'bg-red-500'
              }`}
              style={{ width: `${technicalScore}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900/50 rounded-lg p-3">
          <p className="text-xs text-slate-400 mb-1">Fundamental</p>
          <div className="flex items-end gap-1">
            <span className={`text-lg font-bold ${getScoreColor(fundamentalScore)}`}>
              {fundamentalScore}
            </span>
            <span className="text-xs text-slate-500">/100</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2">
            <div
              className={`h-1.5 rounded-full ${
                fundamentalScore >= 75
                  ? 'bg-green-500'
                  : fundamentalScore >= 50
                    ? 'bg-yellow-500'
                    : 'bg-red-500'
              }`}
              style={{ width: `${fundamentalScore}%` }}
            />
          </div>
        </div>
      </div>

      {/* Indicators */}
      <div className="mb-5 bg-slate-900/30 rounded-lg p-3">
        <p className="text-xs font-semibold text-slate-300 mb-2 uppercase tracking-wider">
          Indicadores ({indicators.length})
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {indicators.map((indicator, idx) => (
            <div key={idx} className="bg-slate-800/50 rounded px-2 py-1.5">
              <p className="text-xs text-slate-400">{indicator.name}</p>
              <div className="flex items-center justify-between mt-1">
                <span className="text-sm font-semibold text-white">{indicator.value.toFixed(2)}</span>
                <span
                  className={`text-xs font-bold ${
                    indicator.signal === 'BUY'
                      ? 'text-green-400'
                      : indicator.signal === 'SELL'
                        ? 'text-red-400'
                        : 'text-yellow-400'
                  }`}
                >
                  {indicator.signal === 'BUY' && '↑'}
                  {indicator.signal === 'SELL' && '↓'}
                  {indicator.signal === 'NEUTRAL' && '→'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mb-4 text-xs text-slate-400 border-t border-slate-700/50 pt-3">
        <span>Criado: {createdDate.toLocaleTimeString('pt-BR')}</span>
        <span className={hoursRemaining <= 2 ? 'text-red-400 font-semibold' : ''}>
          Expira em: {hoursRemaining}h {minutesRemaining}m
        </span>
      </div>

      {/* Actions */}
      {isManualApprovalMode && (
        <div className="flex gap-2">
          <button
            onClick={() => onApprove?.(id)}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-2 bg-green-500/20 hover:bg-green-500/30 border border-green-500/50 text-green-300 rounded-lg py-2 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            Aprovar
          </button>
          <button
            onClick={() => onReject?.(id)}
            disabled={isPending}
            className="flex-1 flex items-center justify-center gap-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/50 text-red-300 rounded-lg py-2 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <AlertCircle className="w-4 h-4" />
            Rejeitar
          </button>
        </div>
      )}

      {!isManualApprovalMode && (
        <div className="flex items-center justify-center gap-2 bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 rounded-lg py-2 text-sm font-medium">
          <Zap className="w-4 h-4" />
          Execução Automática
        </div>
      )}
    </div>
  )
}
