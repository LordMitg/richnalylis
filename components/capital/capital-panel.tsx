'use client'

/**
 * PAINEL DE CAPITAL
 *
 * Junta num só lugar as quatro perguntas que decidem o tamanho de cada operação:
 * quanto tenho de verdade, quanto tenho na simulação, quanto pode ficar exposto e
 * em que modo estou operando.
 *
 * ── Por que tudo vem do servidor ────────────────────────────────────────────
 *
 * A versão anterior desta configuração vivia em `localStorage`: a tela pedia banca
 * inicial e percentual de uso, gravava no navegador, e o motor lia constantes fixas
 * no código. O operador ajustava e nada acontecia. Aqui cada controle escreve no
 * estado do servidor — o mesmo de onde `resolveEngineSettings` tira os limites —
 * então o número na tela e o número que executa são obrigatoriamente o mesmo.
 *
 * ── Por que `showAdvanced` existe ──────────────────────────────────────────
 *
 * No painel de visão geral interessa o retrato: saldos, exposição e recomendação.
 * Trocar entre simulado e real, redefinir a banca inicial e zerar a simulação são
 * ações destrutivas ou de configuração, e ficam na tela de parâmetros, onde o
 * operador vai deliberadamente para mexer nelas — não a um clique de distância de
 * quem só queria ver quanto tem.
 */

import { useState } from 'react'
import { AlertCircle, Check, RotateCcw, Wallet2 } from 'lucide-react'

import { LiveGateBanner } from '@/components/edge/live-gate-banner'
import { BalanceCards } from '@/components/capital/balance-cards'
import { CycleStatus } from '@/components/capital/cycle-status'
import { ExposureControl } from '@/components/capital/exposure-control'
import { useCapital } from '@/hooks/useCapital'

interface CapitalPanelProps {
  /** Mostra troca de modo, banca inicial, origem do capital real e reset. */
  showAdvanced?: boolean
}

export function CapitalPanel({ showAdvanced = false }: CapitalPanelProps) {
  const {
    data,
    isLoading,
    error,
    isSaving,
    feedback,
    savePolicy,
    resetSimulation,
    refreshBalance,
  } = useCapital()

  const [startingBalanceDraft, setStartingBalanceDraft] = useState<string>('')
  const [declaredBalanceDraft, setDeclaredBalanceDraft] = useState<string>('')
  const [confirmingReset, setConfirmingReset] = useState(false)

  if (isLoading) {
    return (
      <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-6 text-sm text-slate-400">
        Lendo capital e saldo da carteira...
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-6">
        <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" aria-hidden="true" />
        <div>
          <p className="font-semibold text-red-300">Não foi possível ler o capital</p>
          <p className="mt-1 text-sm text-red-200">
            {error?.message ?? 'Destrave o cofre e tente novamente.'}
          </p>
        </div>
      </div>
    )
  }

  const startingBalanceValue =
    startingBalanceDraft === ''
      ? String(data.policy.simulationStartingBalance)
      : startingBalanceDraft

  const declaredBalanceValue =
    declaredBalanceDraft === ''
      ? data.policy.liveDeclaredBalance === null
        ? ''
        : String(data.policy.liveDeclaredBalance)
      : declaredBalanceDraft

  return (
    <section className="space-y-4" aria-label="Capital e exposição">
      <BalanceCards data={data} onRefresh={refreshBalance} isBusy={isSaving} />

      <ExposureControl
        data={data}
        isBusy={isSaving}
        onSave={(exposurePercentage) => savePolicy({ exposurePercentage })}
      />

      {/*
        O estado do laço aparece nas duas telas: quem está só olhando precisa saber
        que o bot está vivo, e "rodar agora" é seguro em qualquer modo (a trava de
        AUTOMATIC vive dentro do motor). Armar e desarmar são de manutenção e ficam
        onde as outras decisões de configuração moram.
      */}
      <CycleStatus showControls={showAdvanced} />

      {feedback && (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-lg border p-4 text-sm leading-relaxed ${
            feedback.kind === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/30 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.kind === 'success' ? (
            <Check className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </p>
      )}

      {showAdvanced && (
        <>
          <LiveGateBanner gate={data.gate} />

          {/* ── Modo de execução ───────────────────────────────────────── */}
          <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-6">
            <h3 className="text-lg font-bold text-white">Modo de execução</h3>
            <p className="mt-1 text-xs text-slate-400">
              Define qual banca dimensiona as ordens e se elas vão ao mercado.
            </p>

            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => savePolicy({ executionMode: 'PAPER' })}
                disabled={isSaving || data.executionMode === 'PAPER'}
                className={`flex-1 rounded-lg border-2 px-4 py-3 text-sm font-semibold transition-colors ${
                  data.executionMode === 'PAPER'
                    ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200'
                    : 'border-slate-600 bg-slate-700/40 text-slate-300 hover:bg-slate-600/50'
                } disabled:cursor-not-allowed`}
              >
                Simulação (PAPER)
              </button>
              <button
                type="button"
                onClick={() => savePolicy({ executionMode: 'LIVE' })}
                disabled={isSaving || data.executionMode === 'LIVE'}
                className={`flex-1 rounded-lg border-2 px-4 py-3 text-sm font-semibold transition-colors ${
                  data.executionMode === 'LIVE'
                    ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                    : 'border-slate-600 bg-slate-700/40 text-slate-300 hover:bg-slate-600/50'
                } disabled:cursor-not-allowed`}
              >
                Real (LIVE)
              </button>
            </div>

            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => savePolicy({ tradingMode: 'MANUAL' })}
                disabled={isSaving || data.tradingMode === 'MANUAL'}
                className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
                  data.tradingMode === 'MANUAL'
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-600 bg-slate-700/30 text-slate-300 hover:bg-slate-600/40'
                } disabled:cursor-not-allowed`}
              >
                Aprovação manual
              </button>
              <button
                type="button"
                onClick={() => savePolicy({ tradingMode: 'AUTOMATIC' })}
                disabled={isSaving || data.tradingMode === 'AUTOMATIC'}
                className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
                  data.tradingMode === 'AUTOMATIC'
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-600 bg-slate-700/30 text-slate-300 hover:bg-slate-600/40'
                } disabled:cursor-not-allowed`}
              >
                Automático
              </button>
            </div>
          </div>

          {/* ── Banca da simulação e capital real ──────────────────────── */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-6">
              <h3 className="flex items-center gap-2 text-base font-bold text-white">
                <Wallet2 className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                Banca da simulação
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Caixa com que a simulação (re)começa. Com histórico já existente, o novo valor
                passa a valer no próximo reset.
              </p>

              <div className="mt-4 flex gap-2">
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={startingBalanceValue}
                  onChange={(event) => setStartingBalanceDraft(event.target.value)}
                  aria-label="Banca inicial da simulação em dólar"
                  className="flex-1 rounded-lg border border-slate-600 bg-slate-700/50 px-4 py-2 text-white focus:border-cyan-500/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    savePolicy({ simulationStartingBalance: Number(startingBalanceValue) })
                    setStartingBalanceDraft('')
                  }}
                  disabled={isSaving || Number(startingBalanceValue) <= 0}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-600 disabled:opacity-40"
                >
                  Salvar
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-6">
              <h3 className="text-base font-bold text-white">Origem do capital real</h3>
              <p className="mt-1 text-xs text-slate-400">
                Ler da carteira é o padrão. Declarar à mão serve quando o capital está em conta
                que o sistema não enxerga.
              </p>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => savePolicy({ liveCapitalMode: 'ONCHAIN' })}
                  disabled={isSaving || data.policy.liveCapitalMode === 'ONCHAIN'}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    data.policy.liveCapitalMode === 'ONCHAIN'
                      ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-600 bg-slate-700/30 text-slate-300 hover:bg-slate-600/40'
                  } disabled:cursor-not-allowed`}
                >
                  Ler da carteira
                </button>
                <button
                  type="button"
                  onClick={() => savePolicy({ liveCapitalMode: 'MANUAL' })}
                  disabled={isSaving || data.policy.liveCapitalMode === 'MANUAL'}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    data.policy.liveCapitalMode === 'MANUAL'
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-600 bg-slate-700/30 text-slate-300 hover:bg-slate-600/40'
                  } disabled:cursor-not-allowed`}
                >
                  Declarar valor
                </button>
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  type="number"
                  min={0}
                  step={1}
                  placeholder="Capital real declarado ($)"
                  value={declaredBalanceValue}
                  onChange={(event) => setDeclaredBalanceDraft(event.target.value)}
                  aria-label="Capital real declarado em dólar"
                  className="flex-1 rounded-lg border border-slate-600 bg-slate-700/50 px-4 py-2 text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    savePolicy({
                      liveDeclaredBalance:
                        declaredBalanceValue === '' ? null : Number(declaredBalanceValue),
                    })
                    setDeclaredBalanceDraft('')
                  }}
                  disabled={isSaving}
                  className="rounded-lg bg-slate-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-500 disabled:opacity-40"
                >
                  Salvar
                </button>
              </div>
            </div>
          </div>

          {/* ── Reset da simulação ─────────────────────────────────────── */}
          <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-red-300">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Zerar simulação
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Apaga posições, histórico de trades e decisões de sinal, e devolve a banca a{' '}
              ${data.policy.simulationStartingBalance.toFixed(2)}. Configuração, cidades, alertas
              e Telegram permanecem.
            </p>

            {confirmingReset ? (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    resetSimulation()
                    setConfirmingReset(false)
                  }}
                  disabled={isSaving}
                  className="flex-1 rounded-lg bg-red-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                >
                  {isSaving ? 'Zerando...' : 'Confirmar reset'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="flex-1 rounded-lg bg-slate-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-500"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                disabled={isSaving}
                className="mt-4 w-full rounded-lg border border-red-500/30 bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/25 disabled:opacity-50"
              >
                Zerar simulação
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
