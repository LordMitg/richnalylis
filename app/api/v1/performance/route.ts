/**
 * MÉTRICAS DE PERFORMANCE REAIS
 *
 * Cada número aqui é medido, não simulado:
 *  - `eventLoopLagMs`: atraso real de um `setTimeout(0)`. É o indicador mais
 *    honesto de "o servidor está engasgando", porque mede exatamente o tempo
 *    que uma requisição esperaria na fila.
 *  - memória: `process.memoryUsage()`.
 *  - `storage.readMs`: tempo real de leitura do estado em disco.
 *  - `backendLatencyMs`: round-trip real até o backend, quando configurado.
 *
 * A latência de rede (ping) NÃO é medida aqui — só o cliente pode medi-la, e
 * ele faz isso cronometrando a própria requisição.
 */

import { ok, withSession } from '@/lib/server/api-route'
import { callBackend, isBackendConfigured } from '@/lib/server/backend'
import { readState } from '@/lib/server/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Mede o atraso do event loop: quanto um timer de 0ms atrasou de verdade. */
async function measureEventLoopLag(): Promise<number> {
  const start = process.hrtime.bigint()

  await new Promise((resolve) => setTimeout(resolve, 0))

  const elapsedNs = Number(process.hrtime.bigint() - start)

  return Math.round((elapsedNs / 1_000_000) * 100) / 100
}

/**
 * Uso de CPU do processo entre duas amostras separadas por 100ms.
 * `process.cpuUsage` é cumulativo, então só o delta significa algo.
 */
async function measureCpuLoad(): Promise<number | null> {
  try {
    const startUsage = process.cpuUsage()
    const startTime = process.hrtime.bigint()

    await new Promise((resolve) => setTimeout(resolve, 100))

    const delta = process.cpuUsage(startUsage)
    const elapsedUs = Number(process.hrtime.bigint() - startTime) / 1000

    const used = delta.user + delta.system

    return Math.round((used / elapsedUs) * 1000) / 10
  } catch {
    return null
  }
}

export const GET = withSession(async () => {
  const [eventLoopLagMs, cpuLoadPercentage] = await Promise.all([
    measureEventLoopLag(),
    measureCpuLoad(),
  ])

  const storeStart = performance.now()
  const state = await readState()
  const readMs = Math.round((performance.now() - storeStart) * 100) / 100

  const memory = process.memoryUsage()
  const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10

  let backend: 'not_configured' | 'online' | 'offline' = 'not_configured'
  let backendLatencyMs: number | null = null

  if (isBackendConfigured()) {
    const probeStart = performance.now()
    const probe = await callBackend<unknown>('/api/v1/health')
    backendLatencyMs = Math.round(performance.now() - probeStart)
    backend = probe.ok ? 'online' : 'offline'
  }

  return ok({
    server: {
      uptimeSeconds: Math.round(process.uptime()),
      heapUsedMb: toMb(memory.heapUsed),
      heapTotalMb: toMb(memory.heapTotal),
      rssMb: toMb(memory.rss),
      // Fração do heap reservado que está de fato em uso.
      memoryUsagePercentage:
        memory.heapTotal === 0
          ? 0
          : Math.round((memory.heapUsed / memory.heapTotal) * 1000) / 10,
      eventLoopLagMs,
      cpuLoadPercentage,
      nodeVersion: process.version,
      region: process.env.VERCEL_REGION ?? null,
    },
    data: {
      source: backend === 'online' ? ('backend' as const) : ('simulator' as const),
      backend,
      backendLatencyMs,
    },
    storage: {
      readMs,
      positions: state.positions.filter((position) => position.status === 'OPEN').length,
      trades: state.trades.length,
    },
    measuredAt: new Date().toISOString(),
  })
})
