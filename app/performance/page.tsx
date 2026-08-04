'use client'

/**
 * PERFORMANCE
 *
 * Duas fontes, ambas medidas de verdade:
 *
 *  1. CLIENTE — cronometra o round-trip real até `/api/v1/health` a cada 3s e
 *     mantém uma janela das últimas 20 amostras. Daí saem ping (mediana),
 *     jitter (desvio padrão) e disponibilidade (amostras bem-sucedidas).
 *     Só o navegador pode medir isso: latência é uma propriedade do caminho
 *     entre este dispositivo e o servidor.
 *
 *  2. SERVIDOR — `/api/v1/performance` devolve atraso do event loop, memória
 *     do processo, CPU e tempo de leitura do estado.
 *
 * Nada aqui é sorteado. Enquanto não houver amostras, a tela mostra "—".
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  Clock,
  Cpu,
  Database,
  Server,
  Wifi,
  Zap,
} from 'lucide-react'

import { useAuth } from '@/lib/auth-context'
import { usePerformance } from '@/hooks/useApi'

const SAMPLE_INTERVAL_MS = 3000
const WINDOW_SIZE = 20

interface Sample {
  at: number
  /** Round-trip em ms, ou `null` quando a requisição falhou. */
  rttMs: number | null
}

/** Mede o round-trip real até uma rota leve do próprio app. */
function useLatencySamples(enabled: boolean) {
  const [samples, setSamples] = useState<Sample[]>([])
  const inFlightRef = useRef(false)

  const probe = useCallback(async () => {
    // Evita empilhar sondas quando a rede está lenta: uma amostra por vez.
    if (inFlightRef.current) return
    inFlightRef.current = true

    const start = performance.now()

    try {
      const response = await fetch(`/api/v1/health?probe=${Date.now()}`, {
        cache: 'no-store',
      })
      // Consome o corpo para cronometrar a resposta completa, não só os headers.
      await response.arrayBuffer()

      const rttMs = Math.round((performance.now() - start) * 10) / 10

      setSamples((prev) => [...prev, { at: Date.now(), rttMs: response.ok ? rttMs : null }].slice(-WINDOW_SIZE))
    } catch {
      setSamples((prev) => [...prev, { at: Date.now(), rttMs: null }].slice(-WINDOW_SIZE))
    } finally {
      inFlightRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!enabled) return

    void probe()
    const interval = setInterval(probe, SAMPLE_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [enabled, probe])

  return { samples, probe }
}

function median(values: number[]): number | null {
  if (values.length === 0) return null

  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

function stdDev(values: number[]): number | null {
  if (values.length < 2) return null

  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1)

  return Math.sqrt(variance)
}

export default function PerformancePage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const router = useRouter()
  const authCheckedRef = useRef(false)

  const { data, error, isValidating, refetch } = usePerformance()
  const { samples, probe } = useLatencySamples(isAuthenticated)

  useEffect(() => {
    if (authLoading) return

    if (!authCheckedRef.current) {
      authCheckedRef.current = true
      if (!isAuthenticated) router.push('/login')
    }
  }, [authLoading, isAuthenticated, router])

  const network = useMemo(() => {
    const successful = samples.filter((sample) => sample.rttMs !== null).map((sample) => sample.rttMs as number)

    return {
      count: samples.length,
      last: successful.length > 0 ? successful[successful.length - 1] : null,
      ping: median(successful),
      jitter: stdDev(successful),
      worst: successful.length > 0 ? Math.max(...successful) : null,
      availability:
        samples.length === 0 ? null : Math.round((successful.length / samples.length) * 1000) / 10,
    }
  }, [samples])

  /**
   * Nota de saúde só é calculada quando há dado suficiente. Um número cheio
   * baseado em zero amostras seria pior que nenhum número.
   */
  const health = useMemo(() => {
    if (network.ping === null || !data) return null

    const pingScore = network.ping <= 80 ? 100 : network.ping <= 200 ? 60 : network.ping <= 500 ? 30 : 0
    const jitterScore =
      network.jitter === null ? 60 : network.jitter <= 20 ? 100 : network.jitter <= 60 ? 60 : 20
    const lagScore =
      data.server.eventLoopLagMs <= 5 ? 100 : data.server.eventLoopLagMs <= 25 ? 60 : 20
    const memoryScore =
      data.server.memoryUsagePercentage <= 70 ? 100 : data.server.memoryUsagePercentage <= 88 ? 60 : 20

    return Math.round((pingScore + jitterScore + lagScore + memoryScore) / 4)
  }, [network, data])

  const healthLabel =
    health === null
      ? 'Medindo'
      : health >= 80
        ? 'Excelente'
        : health >= 60
          ? 'Bom'
          : health >= 40
            ? 'Aceitável'
            : 'Ruim'

  const healthColor =
    health === null
      ? 'text-slate-400'
      : health >= 80
        ? 'text-emerald-400'
        : health >= 60
          ? 'text-cyan-400'
          : health >= 40
            ? 'text-amber-400'
            : 'text-red-400'

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-cyan-400">Carregando...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      <header className="sticky top-0 z-40 bg-gradient-to-b from-slate-950/95 to-slate-900/80 backdrop-blur border-b border-cyan-500/10">
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.back()}
              className="p-2 hover:bg-slate-800 rounded-lg transition"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-3xl font-bold text-white">Performance</h1>
              <p className="text-sm text-slate-400 mt-1">
                Latência medida deste dispositivo e métricas reais do processo do servidor
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              void probe()
              void refetch()
            }}
            disabled={isValidating}
            className="px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg font-semibold transition disabled:opacity-50 flex items-center gap-2"
          >
            <Zap className="w-4 h-4" />
            {isValidating ? 'Medindo...' : 'Medir agora'}
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 flex flex-col gap-8">
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error.message}
          </div>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-lg p-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold">Saúde Geral</h2>
              {health === null ? (
                <Activity className="w-8 h-8 text-slate-500 animate-pulse" />
              ) : health >= 80 ? (
                <CheckCircle className="w-8 h-8 text-emerald-400" />
              ) : health >= 60 ? (
                <Activity className="w-8 h-8 text-cyan-400" />
              ) : (
                <AlertCircle className="w-8 h-8 text-amber-400" />
              )}
            </div>

            <div className="mb-6">
              <div className="flex items-end gap-2 mb-2">
                <span className={`text-5xl font-bold ${healthColor}`}>{health ?? '—'}</span>
                <span className="text-slate-400 mb-2">/100</span>
              </div>
              <p className={`text-lg font-semibold ${healthColor}`}>{healthLabel}</p>
            </div>

            <div className="bg-slate-700/50 rounded-full h-3 overflow-hidden mb-4">
              <div
                className={`h-full transition-all ${
                  health === null
                    ? 'bg-slate-600'
                    : health >= 80
                      ? 'bg-emerald-500'
                      : health >= 60
                        ? 'bg-cyan-500'
                        : health >= 40
                          ? 'bg-amber-500'
                          : 'bg-red-500'
                }`}
                style={{ width: `${health ?? 0}%` }}
              />
            </div>

            <p className="text-sm text-slate-400">
              {network.count} amostra(s) de rede na janela ·{' '}
              {data ? `servidor medido em ${new Date(data.measuredAt).toLocaleTimeString('pt-BR')}` : 'aguardando servidor'}
            </p>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-bold flex items-center gap-2">
              <Server className="w-5 h-5 text-cyan-400" />
              Ambiente
            </h3>
            <InfoRow label="Fonte de dados" value={data ? (data.data.source === 'backend' ? 'Backend' : 'Simulador local') : '—'} />
            <InfoRow
              label="Backend"
              value={
                data
                  ? data.data.backend === 'not_configured'
                    ? 'Não configurado'
                    : data.data.backend === 'online'
                      ? `Online (${data.data.backendLatencyMs ?? '—'} ms)`
                      : 'Offline'
                  : '—'
              }
            />
            <InfoRow label="Node" value={data?.server.nodeVersion ?? '—'} />
            <InfoRow label="Região" value={data?.server.region ?? 'local'} />
            <InfoRow
              label="Uptime do processo"
              value={data ? formatUptime(data.server.uptimeSeconds) : '—'}
            />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-bold mb-4">Rede (medida deste dispositivo)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Round-trip atual"
              value={network.last === null ? '—' : network.last.toFixed(0)}
              unit="ms"
              hint="Última resposta completa"
              good={network.last !== null && network.last <= 120}
              icon={<Clock className="w-5 h-5" />}
            />
            <MetricCard
              label="Ping (mediana)"
              value={network.ping === null ? '—' : network.ping.toFixed(0)}
              unit="ms"
              hint={`Janela de ${WINDOW_SIZE} amostras`}
              good={network.ping !== null && network.ping <= 120}
              icon={<Wifi className="w-5 h-5" />}
            />
            <MetricCard
              label="Jitter"
              value={network.jitter === null ? '—' : network.jitter.toFixed(1)}
              unit="ms"
              hint="Desvio padrão do round-trip"
              good={network.jitter !== null && network.jitter <= 30}
              icon={<Activity className="w-5 h-5" />}
            />
            <MetricCard
              label="Sondas bem-sucedidas"
              value={network.availability === null ? '—' : network.availability.toFixed(0)}
              unit="%"
              hint="Na janela atual"
              good={network.availability !== null && network.availability >= 95}
              icon={<CheckCircle className="w-5 h-5" />}
            />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-bold mb-4">Servidor</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Atraso do event loop"
              value={data ? data.server.eventLoopLagMs.toFixed(1) : '—'}
              unit="ms"
              hint="Fila de execução do processo"
              good={!!data && data.server.eventLoopLagMs <= 10}
              icon={<Activity className="w-5 h-5" />}
            />
            <MetricCard
              label="CPU do processo"
              value={data?.server.cpuLoadPercentage != null ? data.server.cpuLoadPercentage.toFixed(0) : '—'}
              unit="%"
              hint="Amostra de 100 ms"
              good={!!data && (data.server.cpuLoadPercentage ?? 0) <= 70}
              icon={<Cpu className="w-5 h-5" />}
            />
            <MetricCard
              label="Heap em uso"
              value={data ? data.server.memoryUsagePercentage.toFixed(0) : '—'}
              unit="%"
              hint={data ? `${data.server.heapUsedMb} de ${data.server.heapTotalMb} MB` : ''}
              good={!!data && data.server.memoryUsagePercentage <= 80}
              icon={<Server className="w-5 h-5" />}
            />
            <MetricCard
              label="Leitura do estado"
              value={data ? data.storage.readMs.toFixed(1) : '—'}
              unit="ms"
              hint={data ? `${data.storage.positions} posição(ões), ${data.storage.trades} trade(s)` : ''}
              good={!!data && data.storage.readMs <= 20}
              icon={<Database className="w-5 h-5" />}
            />
          </div>
        </section>

        <section className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-cyan-400" />
            Diagnóstico
          </h2>
          <div className="flex flex-col gap-3">
            {network.count === 0 && <Notice tone="neutral" title="Coletando amostras" body="Aguarde alguns segundos para as primeiras medições de rede." />}

            {network.availability !== null && network.availability < 100 && (
              <Notice
                tone="danger"
                title="Sondas falhando"
                body={`${(100 - network.availability).toFixed(0)}% das requisições da janela não completaram. Verifique a conexão ou se o servidor reiniciou.`}
              />
            )}

            {network.ping !== null && network.ping > 200 && (
              <Notice
                tone="warning"
                title="Latência alta"
                body={`Ping mediano de ${network.ping.toFixed(0)} ms. Ordens enviadas por esta conexão chegam com atraso perceptível.`}
              />
            )}

            {network.jitter !== null && network.jitter > 60 && (
              <Notice
                tone="warning"
                title="Conexão instável"
                body={`Jitter de ${network.jitter.toFixed(0)} ms. A variação é grande o bastante para tornar o tempo de execução imprevisível.`}
              />
            )}

            {data && data.server.eventLoopLagMs > 25 && (
              <Notice
                tone="warning"
                title="Event loop congestionado"
                body={`Atraso de ${data.server.eventLoopLagMs.toFixed(1)} ms na fila do processo. Requisições ficam esperando antes de começar a ser processadas.`}
              />
            )}

            {data && data.server.memoryUsagePercentage > 88 && (
              <Notice
                tone="danger"
                title="Heap perto do limite"
                body={`${data.server.heapUsedMb} MB de ${data.server.heapTotalMb} MB em uso. Pausas de garbage collection começam a afetar a latência.`}
              />
            )}

            {data && data.data.backend === 'offline' && (
              <Notice
                tone="danger"
                title="Backend offline"
                body="O backend está configurado mas não respondeu. Os preços estão vindo do simulador local."
              />
            )}

            {data && data.data.backend === 'not_configured' && (
              <Notice
                tone="neutral"
                title="Sem backend conectado"
                body="Os preços vêm do simulador determinístico local. Configure BACKEND_URL para operar com dados de mercado reais."
              />
            )}

            {health !== null && health >= 80 && (
              <Notice
                tone="success"
                title="Condições boas"
                body="Latência, jitter e carga do servidor estão dentro das faixas confortáveis para operar."
              />
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}min`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ${minutes % 60}min`

  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="font-semibold text-white text-right">{value}</span>
    </div>
  )
}

function MetricCard({
  label,
  value,
  unit,
  hint,
  good,
  icon,
}: {
  label: string
  value: string
  unit: string
  hint?: string
  good: boolean
  icon: React.ReactNode
}) {
  const isPending = value === '—'

  const bgColor = isPending
    ? 'bg-slate-800/50 border-slate-700/50'
    : good
      ? 'bg-emerald-500/10 border-emerald-500/20'
      : 'bg-amber-500/10 border-amber-500/20'

  const textColor = isPending ? 'text-slate-400' : good ? 'text-emerald-400' : 'text-amber-400'

  return (
    <div className={`p-4 rounded-lg border ${bgColor}`}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs text-slate-400">{label}</p>
        <span className={textColor}>{icon}</span>
      </div>
      <div className="flex items-baseline gap-1 mb-2">
        <span className={`text-2xl font-bold ${textColor}`}>{value}</span>
        {!isPending && <span className="text-xs text-slate-500">{unit}</span>}
      </div>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

function Notice({
  tone,
  title,
  body,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral'
  title: string
  body: string
}) {
  const styles =
    tone === 'success'
      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
      : tone === 'warning'
        ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
        : tone === 'danger'
          ? 'bg-red-500/10 border-red-500/30 text-red-400'
          : 'bg-slate-700/30 border-slate-600/30 text-slate-300'

  return (
    <div className={`rounded-lg border p-3 text-sm ${styles}`}>
      <p className="font-semibold">{title}</p>
      <p className="text-xs mt-1 opacity-90">{body}</p>
    </div>
  )
}
