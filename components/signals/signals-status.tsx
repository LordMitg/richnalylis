'use client'

import React from 'react'
import { AlertCircle, CheckCircle2, Clock, BarChart3, Zap } from 'lucide-react'

interface SignalsStatusProps {
  totalSignals: number
  pendingApproval: number
  executedToday: number
  winRate: number
  isManualApprovalMode: boolean
  lastScanTime: string
}

export function SignalsStatus({
  totalSignals,
  pendingApproval,
  executedToday,
  winRate,
  isManualApprovalMode,
  lastScanTime,
}: SignalsStatusProps) {
  const lastScan = new Date(lastScanTime)
  const now = new Date()
  const secondsAgo = Math.floor((now.getTime() - lastScan.getTime()) / 1000)
  
  let timeAgo = ''
  if (secondsAgo < 60) {
    timeAgo = 'Há poucos segundos'
  } else if (secondsAgo < 3600) {
    timeAgo = `Há ${Math.floor(secondsAgo / 60)} minutos`
  } else {
    timeAgo = `Há ${Math.floor(secondsAgo / 3600)} horas`
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
      {/* Total Signals */}
      <div className="bg-gradient-to-br from-blue-500/20 to-cyan-500/20 border border-blue-500/30 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-slate-300">Total de Sinais</p>
          <BarChart3 className="w-5 h-5 text-blue-400" />
        </div>
        <p className="text-3xl font-bold text-white">{totalSignals}</p>
        <p className="text-xs text-slate-400 mt-1">Todos os tempos</p>
      </div>

      {/* Pending Approval */}
      {isManualApprovalMode && (
        <div className="bg-gradient-to-br from-yellow-500/20 to-amber-500/20 border border-yellow-500/30 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-slate-300">Aguardando Aprovação</p>
            <AlertCircle className="w-5 h-5 text-yellow-400" />
          </div>
          <p className="text-3xl font-bold text-white">{pendingApproval}</p>
          <p className="text-xs text-slate-400 mt-1">Requer ação</p>
        </div>
      )}

      {/* Executed Today */}
      <div className="bg-gradient-to-br from-green-500/20 to-emerald-500/20 border border-green-500/30 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-slate-300">Executados Hoje</p>
          <CheckCircle2 className="w-5 h-5 text-green-400" />
        </div>
        <p className="text-3xl font-bold text-white">{executedToday}</p>
        <p className="text-xs text-slate-400 mt-1">Sinais ativos</p>
      </div>

      {/* Win Rate */}
      <div className="bg-gradient-to-br from-purple-500/20 to-pink-500/20 border border-purple-500/30 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-slate-300">Taxa de Acerto</p>
          <BarChart3 className="w-5 h-5 text-purple-400" />
        </div>
        <p className="text-3xl font-bold text-white">{winRate.toFixed(1)}%</p>
        <p className="text-xs text-slate-400 mt-1">Últimos 30 dias</p>
      </div>

      {/* Trading Mode */}
      <div
        className={`bg-gradient-to-br ${
          isManualApprovalMode
            ? 'from-cyan-500/20 to-blue-500/20 border-cyan-500/30'
            : 'from-green-500/20 to-emerald-500/20 border-green-500/30'
        } border rounded-lg p-4`}
      >
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-slate-300">Modo de Operação</p>
          <Zap className={`w-5 h-5 ${isManualApprovalMode ? 'text-cyan-400' : 'text-green-400'}`} />
        </div>
        <p className="text-2xl font-bold text-white">
          {isManualApprovalMode ? 'Manual' : 'Automático'}
        </p>
        <p className="text-xs text-slate-400 mt-1">{timeAgo}</p>
      </div>
    </div>
  )
}
