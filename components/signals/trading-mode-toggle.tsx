'use client'

import React, { useEffect, useState } from 'react'
import { Zap, AlertCircle, CheckCircle2 } from 'lucide-react'

interface TradingModeToggleProps {
  mode: 'MANUAL' | 'AUTOMATIC'
  onModeChange: (newMode: 'MANUAL' | 'AUTOMATIC') => Promise<void>
  isLoading?: boolean
}

export function TradingModeToggle({
  mode,
  onModeChange,
  isLoading = false,
}: TradingModeToggleProps) {
  const [localMode, setLocalMode] = useState(mode)
  const [isChanging, setIsChanging] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [pendingMode, setPendingMode] = useState<'MANUAL' | 'AUTOMATIC' | null>(null)

  // O servidor é a fonte da verdade: se o modo mudar por fora (refetch,
  // WebSocket, outra aba), o toggle precisa refletir isso.
  useEffect(() => {
    setLocalMode(mode)
  }, [mode])

  const handleToggle = (newMode: 'MANUAL' | 'AUTOMATIC') => {
    if (newMode === localMode) return

    // Mostrar confirmação ao mudar
    setPendingMode(newMode)
    setShowConfirm(true)
  }

  const confirmChange = async () => {
    if (!pendingMode) return

    try {
      setIsChanging(true)
      await onModeChange(pendingMode)
      setLocalMode(pendingMode)
      setShowConfirm(false)
      setPendingMode(null)
    } catch (error) {
      console.error('Erro ao alterar modo de trading:', error)
      setShowConfirm(false)
      setPendingMode(null)
    } finally {
      setIsChanging(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Toggle Principal */}
      <div className="flex items-center gap-4 p-4 bg-slate-800/50 rounded-lg border border-slate-700/50">
        {/* Modo Manual */}
        <button
          onClick={() => handleToggle('MANUAL')}
          disabled={isChanging || isLoading}
          className={`flex-1 py-3 px-4 rounded-lg font-semibold transition-all duration-300 flex items-center justify-center gap-2 ${
            localMode === 'MANUAL'
              ? 'bg-cyan-500/30 border-2 border-cyan-400 text-cyan-300 shadow-lg shadow-cyan-500/20'
              : 'bg-slate-700/50 border-2 border-slate-600 text-slate-400 hover:bg-slate-600/50'
          } ${isChanging || isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <AlertCircle className="w-5 h-5" />
          <span>Manual</span>
        </button>

        {/* Separador */}
        <div className="text-slate-500">|</div>

        {/* Modo Automático */}
        <button
          onClick={() => handleToggle('AUTOMATIC')}
          disabled={isChanging || isLoading}
          className={`flex-1 py-3 px-4 rounded-lg font-semibold transition-all duration-300 flex items-center justify-center gap-2 ${
            localMode === 'AUTOMATIC'
              ? 'bg-green-500/30 border-2 border-green-400 text-green-300 shadow-lg shadow-green-500/20'
              : 'bg-slate-700/50 border-2 border-slate-600 text-slate-400 hover:bg-slate-600/50'
          } ${isChanging || isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <Zap className="w-5 h-5" />
          <span>Automático</span>
        </button>
      </div>

      {/* Descrição do Modo Atual */}
      <div
        className={`p-3 rounded-lg border-l-4 ${
          localMode === 'MANUAL'
            ? 'bg-cyan-500/10 border-l-cyan-400 text-cyan-300'
            : 'bg-green-500/10 border-l-green-400 text-green-300'
        }`}
      >
        <div className="flex items-start gap-2">
          {localMode === 'MANUAL' ? (
            <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 mt-0.5 flex-shrink-0" />
          )}
          <div className="text-sm">
            <p className="font-semibold">
              Modo {localMode === 'MANUAL' ? 'Manual' : 'Automático'} Ativo
            </p>
            <p className="text-xs opacity-90 mt-1">
              {localMode === 'MANUAL'
                ? 'Você vai receber os sinais e precisará aprovar manualmente antes de executar os trades, tanto em simulação quanto em modo real.'
                : 'O bot vai executar os trades automaticamente assim que encontrar oportunidades, sem necessidade de aprovação prévia.'}
            </p>
          </div>
        </div>
      </div>

      {/* Modal de Confirmação */}
      {showConfirm && pendingMode && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-slate-900 rounded-lg p-6 max-w-md mx-4 border border-slate-700 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <AlertCircle className="w-6 h-6 text-yellow-400 flex-shrink-0" />
              <h3 className="text-lg font-bold text-white">Confirmar Mudança de Modo</h3>
            </div>

            <p className="text-slate-300 mb-2">
              Você está prestes a mudar para modo <strong>{pendingMode === 'MANUAL' ? 'Manual' : 'Automático'}</strong>.
            </p>

            <div className="bg-slate-800/50 rounded p-3 mb-4 text-sm text-slate-300">
              {pendingMode === 'MANUAL' ? (
                <>
                  <p className="font-semibold text-cyan-300 mb-1">Efeito:</p>
                  <ul className="list-disc list-inside space-y-1 opacity-90">
                    <li>Você receberá sinais de trading</li>
                    <li>Precisará aprovar manualmente cada sinal</li>
                    <li>Funciona em simulação e modo real</li>
                    <li>Maior controle sobre operações</li>
                  </ul>
                </>
              ) : (
                <>
                  <p className="font-semibold text-green-300 mb-1">Efeito:</p>
                  <ul className="list-disc list-inside space-y-1 opacity-90">
                    <li>Bot executará trades automaticamente</li>
                    <li>Sem necessidade de aprovação prévia</li>
                    <li>Operações mais rápidas</li>
                    <li>Aplica tanto em simulação quanto modo real</li>
                  </ul>
                </>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowConfirm(false)
                  setPendingMode(null)
                }}
                disabled={isChanging}
                className="flex-1 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-semibold transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={confirmChange}
                disabled={isChanging}
                className={`flex-1 px-4 py-2 rounded-lg font-semibold transition-all ${
                  pendingMode === 'MANUAL'
                    ? 'bg-cyan-500 hover:bg-cyan-600 text-white disabled:opacity-50'
                    : 'bg-green-500 hover:bg-green-600 text-white disabled:opacity-50'
                }`}
              >
                {isChanging ? 'Alterando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
