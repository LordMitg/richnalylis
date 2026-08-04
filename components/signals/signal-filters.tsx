'use client'

import React from 'react'
import { Filter, X } from 'lucide-react'

interface SignalFiltersProps {
  signalType: 'ALL' | 'BUY' | 'SELL' | 'HOLD'
  sentiment: 'ALL' | 'BULLISH' | 'NEUTRAL' | 'BEARISH'
  confidenceMin: number
  strengthMin: number
  onSignalTypeChange: (type: 'ALL' | 'BUY' | 'SELL' | 'HOLD') => void
  onSentimentChange: (sentiment: 'ALL' | 'BULLISH' | 'NEUTRAL' | 'BEARISH') => void
  onConfidenceMinChange: (value: number) => void
  onStrengthMinChange: (value: number) => void
  onReset: () => void
}

export function SignalFilters({
  signalType,
  sentiment,
  confidenceMin,
  strengthMin,
  onSignalTypeChange,
  onSentimentChange,
  onConfidenceMinChange,
  onStrengthMinChange,
  onReset,
}: SignalFiltersProps) {
  return (
    <div className="bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 rounded-lg p-4 mb-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Filter className="w-5 h-5 text-cyan-400" />
          <h3 className="font-semibold text-white">Filtros</h3>
        </div>
        <button
          onClick={onReset}
          className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-300 transition-colors"
        >
          <X className="w-4 h-4" />
          Limpar
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Signal Type Filter */}
        <div>
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
            Tipo de Sinal
          </label>
          <select
            value={signalType}
            onChange={(e) => onSignalTypeChange(e.target.value as 'ALL' | 'BUY' | 'SELL' | 'HOLD')}
            className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-white hover:border-slate-600 transition-colors focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">Todos</option>
            <option value="BUY">Compra 📈</option>
            <option value="SELL">Venda 📉</option>
            <option value="HOLD">Manutenção ➡️</option>
          </select>
        </div>

        {/* Sentiment Filter */}
        <div>
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
            Sentimento
          </label>
          <select
            value={sentiment}
            onChange={(e) =>
              onSentimentChange(e.target.value as 'ALL' | 'BULLISH' | 'NEUTRAL' | 'BEARISH')
            }
            className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-white hover:border-slate-600 transition-colors focus:outline-none focus:border-cyan-500"
          >
            <option value="ALL">Todos</option>
            <option value="BULLISH">Bullish 📈</option>
            <option value="NEUTRAL">Neutro ➡️</option>
            <option value="BEARISH">Bearish 📉</option>
          </select>
        </div>

        {/* Confidence Slider */}
        <div>
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
            Confiança Mínima: {confidenceMin}%
          </label>
          <input
            type="range"
            min="0"
            max="100"
            value={confidenceMin}
            onChange={(e) => onConfidenceMinChange(parseInt(e.target.value))}
            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
            style={{
              background: `linear-gradient(to right, rgb(6, 182, 212) 0%, rgb(6, 182, 212) ${confidenceMin}%, rgb(51, 65, 85) ${confidenceMin}%, rgb(51, 65, 85) 100%)`,
            }}
          />
        </div>

        {/* Strength Slider */}
        <div>
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
            Força Mínima: {strengthMin}%
          </label>
          <input
            type="range"
            min="0"
            max="100"
            value={strengthMin}
            onChange={(e) => onStrengthMinChange(parseInt(e.target.value))}
            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
            style={{
              background: `linear-gradient(to right, rgb(6, 182, 212) 0%, rgb(6, 182, 212) ${strengthMin}%, rgb(51, 65, 85) ${strengthMin}%, rgb(51, 65, 85) 100%)`,
            }}
          />
        </div>
      </div>
    </div>
  )
}
