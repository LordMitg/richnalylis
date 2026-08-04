'use client'

/**
 * SINAIS DO MOTOR DE EDGE
 *
 * Esta tela trocou de fundamento junto com a rota. Antes ela mostrava símbolo,
 * sentimento e "score técnico" de RSI/MACD sobre candles simulados de cripto —
 * vocabulário que não existe num mercado binário de temperatura. Agora mostra o
 * que de fato decide: probabilidade do modelo contra preço do livro, faixa por
 * faixa.
 *
 * ── Por que a escada vem antes dos cartões ─────────────────────────────────
 *
 * A ordem da página é uma afirmação sobre como se decide. Um cartão isolado diz
 * "compre 85-86° a 31 centavos, o modelo dá 44%". Parece bom — e é impossível de
 * julgar sozinho, porque um edge de 13 pontos numa faixa cujo vizinho está
 * igualmente subprecificado significa que o modelo inteiro está deslocado em
 * relação ao mercado, não que aquela faixa é uma pechincha. A escada mostra a
 * distribuição completa, então o operador vê se o edge é local (uma faixa fora do
 * lugar) ou sistemático (o modelo discordando de tudo). A segunda situação pede
 * desconfiança, não convicção.
 *
 * ── Por que as recusas ficam na tela ──────────────────────────────────────
 *
 * Um motor que reprova 400 de 418 faixas só é auditável se der para ler o motivo
 * de cada recusa. Escondê-las deixaria a tela mais limpa e o bot indistinguível
 * de um que simplesmente não achou nada.
 */

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, ArrowLeft, Radar, RefreshCw, ShieldCheck } from 'lucide-react'

import { BucketLadder } from '@/components/edge/bucket-ladder'
import { EdgeSignalCard } from '@/components/edge/edge-signal-card'
import { LiveGateBanner } from '@/components/edge/live-gate-banner'
import { ModelDispersion } from '@/components/edge/model-dispersion'
import { RefusalList } from '@/components/edge/refusal-list'
import { ScanSummary } from '@/components/edge/scan-summary'
import { TradingModeToggle } from '@/components/signals/trading-mode-toggle'
import { apiFetch } from '@/hooks/useApi'
import { useEdgeSignals } from '@/hooks/useEdgeSignals'
import { formatPoints } from '@/lib/edge-format'

export default function SignalsPage() {
  const router = useRouter()

  const [minEdge, setMinEdge] = useState(0)
  const [selectedEvent, setSelectedEvent] = useState<string | null>(null)
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null)
  const [isSavingMode, setIsSavingMode] = useState(false)

  const {
    data,
    opportunities,
    signals,
    ladders,
    stats,
    isLoading,
    isValidating,
    error,
    pendingId,
    lastOutcome,
    refetch,
    decide,
    clearOutcome,
  } = useEdgeSignals({ minEdge })

  const handleModeChange = useCallback(
    async (mode: 'MANUAL' | 'AUTOMATIC') => {
      setIsSavingMode(true)

      try {
        await apiFetch('/api/v1/config', {
          method: 'PATCH',
          body: JSON.stringify({ tradingMode: mode }),
        })
        await refetch()
      } finally {
        setIsSavingMode(false)
      }
    },
    [refetch],
  )

  /**
   * A escada em foco. Sem seleção explícita, abre a primeira — que a rota já
   * ordenou para ser a que tem oportunidade e maior edge. Assim a tela chega
   * mostrando o caso mais relevante em vez de um vazio pedindo um clique.
   */
  const activeLadder = useMemo(() => {
    if (ladders.length === 0) return null
    if (!selectedEvent) return ladders[0]

    return ladders.find((ladder) => ladder.eventSlug === selectedEvent) ?? ladders[0]
  }, [ladders, selectedEvent])

  const handleInspect = useCallback((eventSlug: string) => {
    setSelectedEvent(eventSlug)
    document.getElementById('escada')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const tradingMode = data?.tradingMode ?? 'MANUAL'

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/dashboard')}
              className="rounded-lg p-2 transition-colors hover:bg-slate-800"
              aria-label="Voltar para a visão geral"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-balance">Sinais de temperatura</h1>
              <p className="mt-1 text-sm text-slate-400">
                Distribuição do ensemble contra o preço real do livro, faixa por faixa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {data?.executionMode === 'PAPER' && (
              <span className="hidden items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300 sm:flex">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Papel
              </span>
            )}
            <button
              onClick={() => refetch()}
              disabled={isValidating}
              className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/20 px-4 py-2 text-sm font-medium text-cyan-200 transition-colors hover:bg-cyan-500/30 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isValidating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isValidating ? 'Varrendo...' : 'Varrer agora'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        {data?.gate && <LiveGateBanner gate={data.gate} />}

        {/* O retorno da decisão fica visível: recusa com motivo é informação. */}
        {lastOutcome && (
          <div
            role="status"
            className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
              lastOutcome.ok
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-red-500/30 bg-red-500/10'
            }`}
          >
            <div className="flex flex-col gap-1">
              <p
                className={`text-sm font-semibold ${
                  lastOutcome.ok ? 'text-emerald-200' : 'text-red-200'
                }`}
              >
                {lastOutcome.message}
              </p>

              {lastOutcome.fill && (
                <p className="text-xs text-emerald-300/80 tabular-nums">
                  {lastOutcome.fill.shares} cotas · preço médio{' '}
                  {(lastOutcome.fill.averagePrice * 100).toFixed(1)}¢ · pior preço{' '}
                  {(lastOutcome.fill.worstPrice * 100).toFixed(1)}¢
                  {!lastOutcome.fill.complete && ' · preenchimento parcial'}
                </p>
              )}

              {lastOutcome.reasons && lastOutcome.reasons.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1">
                  {lastOutcome.reasons.map((reason) => (
                    <li key={reason} className="text-xs text-red-200/80">
                      · {reason}
                    </li>
                  ))}
                </ul>
              )}

              {lastOutcome.lockedByVault && (
                <button
                  onClick={() => router.push('/seguranca')}
                  className="mt-2 self-start rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/20"
                >
                  Destravar o cofre
                </button>
              )}
            </div>

            <button
              onClick={clearOutcome}
              className="text-xs text-slate-400 transition-colors hover:text-slate-200"
            >
              Fechar
            </button>
          </div>
        )}

        {error ? (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" aria-hidden="true" />
            <div>
              <p className="font-semibold text-red-200">Não foi possível varrer os mercados</p>
              <p className="mt-1 text-sm text-red-200/80">{error.message}</p>
            </div>
          </div>
        ) : isLoading && !data ? (
          <div className="flex flex-col items-center justify-center gap-4 py-24">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-slate-800 border-t-cyan-500" />
            <p className="text-sm text-slate-400">
              Consultando ensemble e livro de ofertas de cada faixa...
            </p>
          </div>
        ) : (
          <>
            {data && <ScanSummary scan={data.scan} stats={stats} bankroll={data.bankroll} />}

            <section aria-label="Modo de operação" className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">Modo de operação</h2>
              <TradingModeToggle
                mode={tradingMode}
                onModeChange={handleModeChange}
                isLoading={isSavingMode}
              />
            </section>

            {/* ESCADA — o contexto que torna um edge interpretável. */}
            <section id="escada" aria-label="Escada de faixas" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Escada de faixas</h2>

                {ladders.length > 1 && (
                  <label className="flex items-center gap-2 text-xs text-slate-400">
                    Cidade
                    <select
                      value={activeLadder?.eventSlug ?? ''}
                      onChange={(event) => {
                        setSelectedEvent(event.target.value)
                        setSelectedTokenId(null)
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
                    >
                      {ladders.map((ladder) => (
                        <option key={ladder.eventSlug} value={ladder.eventSlug}>
                          {ladder.cityLabel}
                          {ladder.rows.some((row) => row.hasSignal) ? ' · com sinal' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {activeLadder ? (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
                  <div className="xl:col-span-3">
                    <BucketLadder
                      ladder={activeLadder}
                      selectedTokenId={selectedTokenId}
                      onSelectBucket={setSelectedTokenId}
                    />
                  </div>

                  <div className="xl:col-span-2">
                    <ModelDispersion
                      forecast={activeLadder.forecast}
                      observation={activeLadder.observation}
                      unit={activeLadder.unit}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/40 py-16 text-center">
                  <Radar className="h-10 w-10 text-slate-600" aria-hidden="true" />
                  <p className="text-sm text-slate-400">
                    {data?.scan.noMarkets
                      ? 'Nenhum mercado de temperatura aberto no momento.'
                      : 'Nenhuma faixa avaliada nesta varredura.'}
                  </p>
                </div>
              )}
            </section>

            {/* OPORTUNIDADES — só depois do contexto. */}
            <section aria-label="Oportunidades" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  Oportunidades
                  {opportunities.length > 0 && (
                    <span className="ml-2 text-sm font-normal text-slate-400">
                      {opportunities.length} aguardando decisão
                    </span>
                  )}
                </h2>

                <label className="flex items-center gap-2 text-xs text-slate-400">
                  Edge mínimo
                  <select
                    value={minEdge}
                    onChange={(event) => setMinEdge(Number(event.target.value))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
                  >
                    <option value={0}>tudo que o motor aprovou</option>
                    <option value={7}>7 pontos ou mais</option>
                    <option value={10}>10 pontos ou mais</option>
                    <option value={15}>15 pontos ou mais</option>
                  </select>
                </label>
              </div>

              {opportunities.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/40 py-16 text-center">
                  <ShieldCheck className="h-10 w-10 text-slate-600" aria-hidden="true" />
                  <p className="text-sm font-medium text-slate-300">
                    Nenhuma faixa passou pelos limites do motor
                  </p>
                  <p className="max-w-md text-xs text-slate-500 text-pretty">
                    Não é falha: o preço justo é o caso normal. Das {stats.total} faixas avaliadas
                    nesta varredura, nenhuma ofereceu vantagem suficiente para cobrir spread,
                    derrapagem e o erro do próprio modelo.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {opportunities.map((signal) => (
                    <EdgeSignalCard
                      key={signal.id}
                      signal={signal}
                      isPending={pendingId === signal.id}
                      onApprove={(id, maxShares) => decide(id, 'APPROVED', maxShares)}
                      onReject={(id) => decide(id, 'REJECTED')}
                      onInspect={handleInspect}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* AUDITORIA — por que o motor recusou o resto. */}
            <RefusalList signals={signals} />

            <footer className="border-t border-slate-800 pt-6 text-center text-xs text-slate-500">
              <p className="text-pretty">
                {tradingMode === 'MANUAL'
                  ? 'Modo manual: nada é executado sem sua aprovação.'
                  : 'Modo automático: o motor executa as faixas aprovadas por conta própria.'}
                {stats.approved > 0 && <> Edge médio das aprovadas: {formatPoints(stats.averageEdge)}.</>}
              </p>
            </footer>
          </>
        )}
      </main>
    </div>
  )
}
