'use client'

/**
 * ESTADO DA EXECUÇÃO REAL
 *
 * Diz, sem rodeio, se o dinheiro que se move é real ou simulado — e quando não é
 * real, exatamente o que falta.
 *
 * ── Por que o modo pedido e o modo efetivo aparecem separados ──────────────
 *
 * Esta é a informação mais importante da tela inteira. O cofre pode estar
 * configurado como LIVE enquanto a execução real está travada por falta de
 * assinador. Se a interface mostrasse apenas "LIVE", o operador acreditaria estar
 * operando com dinheiro real enquanto o histórico se enchia de operações
 * simuladas.
 *
 * Essa é a pior falha possível num sistema de trading: não é perder dinheiro, é
 * corromper a evidência que se usaria para decidir se o sistema merece dinheiro.
 * Um histórico de "operações reais" fictício destrói a única coisa que o bot tem
 * de valor — a medida honesta do próprio desempenho.
 *
 * Por isso PAPER não é apresentado como erro. É o estado correto e útil do
 * sistema: dados, preços e livro reais, execução simulada.
 */

import { FlaskConical, Lock, Radio } from 'lucide-react'

import type { LiveExecutionGate } from '@/lib/types'

interface LiveGateBannerProps {
  gate: LiveExecutionGate
}

export function LiveGateBanner({ gate }: LiveGateBannerProps) {
  const isLiveRunning = gate.allowed && gate.effectiveMode === 'LIVE'

  // Pediu LIVE e não conseguiu: o caso que exige explicação detalhada.
  const isBlocked = gate.requestedMode === 'LIVE' && !gate.allowed

  if (isLiveRunning) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4">
        <Radio className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" />
        <div>
          <p className="font-semibold text-red-300">Execução real ativa</p>
          <p className="mt-1 text-sm text-red-200">
            As ordens aprovadas vão para o mercado com dinheiro real.
          </p>
        </div>
      </div>
    )
  }

  if (isBlocked) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
        <Lock className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-400" />
        <div className="min-w-0">
          <p className="font-semibold text-amber-300">
            Modo LIVE pedido, mas a execução real está travada
          </p>
          <p className="mt-1 text-sm text-amber-200">
            As aprovações são <strong>recusadas</strong>, não convertidas para simulado.
            Isso é deliberado: registrar uma operação simulada como se fosse real
            corromperia o histórico que mede se o bot tem edge de verdade.
          </p>
          <ul className="mt-3 space-y-1.5">
            {gate.blockers.map((blocker) => (
              <li key={blocker} className="flex gap-2 text-sm leading-relaxed text-amber-100/90">
                <span aria-hidden="true" className="text-amber-500">
                  •
                </span>
                <span>{blocker}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4">
      <FlaskConical className="mt-0.5 h-5 w-5 flex-shrink-0 text-cyan-400" />
      <div>
        <p className="font-semibold text-cyan-300">Simulação com dados reais (PAPER)</p>
        <p className="mt-1 text-sm text-cyan-100/90">
          Previsão, preços e livro de ofertas são reais e as posições são registradas
          de verdade — apenas a ordem não é enviada ao mercado. É assim que se mede o
          edge antes de arriscar dinheiro.
        </p>
      </div>
    </div>
  )
}
