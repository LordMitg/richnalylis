import 'server-only'

/**
 * Camada HTTP compartilhada para todas as fontes externas do bot.
 *
 * Existe por um motivo concreto e medido: numa varredura completa o bot precisa
 * de ~4 chamadas por cidade (ensemble, viés/METAR, viés/modelo, observação).
 * Com 38 estações isso passa de 150 requisições. Disparadas de uma vez, a
 * Open-Meteo devolve HTTP 429 e a varredura inteira degrada para zero sinais —
 * exatamente o que aconteceu no primeiro teste ao vivo deste projeto.
 *
 * Quatro mecanismos resolvem isso, em ordem de importância:
 *
 * 1. CACHE COM TTL — o ensemble roda de 6 em 6 horas no servidor da Open-Meteo.
 *    Buscar a mesma cidade duas vezes em 30 minutos é desperdício puro.
 *
 * 2. DEDUPLICAÇÃO EM VOO — se duas partes do motor pedem a mesma URL ao mesmo
 *    tempo, uma única requisição é feita e ambas aguardam a mesma promessa.
 *
 * 3. LIMITE DE CONCORRÊNCIA — uma fila global. Medido empiricamente: 6 chamadas
 *    simultâneas ao ensemble passam sem 429; o volume acumulado é que derruba.
 *
 * 4. RETENTATIVA COM BACKOFF — 429 e 5xx são transitórios. Respeita o cabeçalho
 *    Retry-After quando presente, senão usa backoff exponencial com jitter.
 *
 * O jitter importa: sem ele, N tentativas que falharam juntas voltam a bater
 * juntas no mesmo instante e tomam 429 de novo.
 */

interface CacheEntry {
  value: unknown
  expiresAt: number
}

const cache = new Map<string, CacheEntry>()
const inFlight = new Map<string, Promise<unknown>>()

/** Perfis de TTL alinhados à cadência real de atualização de cada fonte. */
export const TTL = {
  /** Ensemble roda a cada 6h; 30min mantém os dados frescos sem repetir. */
  ENSEMBLE: 30 * 60 * 1000,
  /** Viés é estrutural da estação: muda devagar. */
  BIAS: 6 * 60 * 60 * 1000,
  /** Observação do termômetro atualiza a cada ~5min e é o dado mais sensível. */
  OBSERVATION: 4 * 60 * 1000,
  /** Livro de ordens muda a todo instante: cache curtíssimo, só para dedup. */
  ORDERBOOK: 10 * 1000,
  /** Lista de mercados/eventos muda pouco dentro de um dia. */
  MARKETS: 2 * 60 * 1000,
} as const

// ---------------------------------------------------------------------------
// Limitador de concorrência global
// ---------------------------------------------------------------------------

const MAX_CONCURRENT = 6
let active = 0
const queue: Array<() => void> = []

function acquire(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active++
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    queue.push(() => {
      active++
      resolve()
    })
  })
}

function release(): void {
  active--
  const next = queue.shift()
  if (next) next()
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Calcula quanto esperar antes de tentar de novo.
 * Prioriza o Retry-After do servidor (que sabe melhor que nós), com teto de 8s
 * para não travar a varredura inteira esperando.
 */
function backoffDelay(attempt: number, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader)
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 8000)
    }
  }
  const base = Math.min(400 * 2 ** attempt, 6000)
  // Jitter de até 40%: espalha as retentativas no tempo.
  return base + Math.random() * base * 0.4
}

export interface FetchOptions {
  /** Rótulo legível usado nos logs de diagnóstico. */
  label: string
  /** Tempo de vida no cache, em ms. Use um dos perfis de `TTL`. */
  ttlMs?: number
  /** Timeout por tentativa. */
  timeoutMs?: number
  /** Número de tentativas extras após a primeira falha transitória. */
  retries?: number
  headers?: Record<string, string>
}

/**
 * Busca JSON com cache, deduplicação, limite de concorrência e retentativa.
 *
 * Devolve `null` em vez de lançar exceção. Essa escolha é deliberada: uma cidade
 * que falhou não pode derrubar a varredura das outras 37. Quem chama trata
 * `null` como "sem dado" e simplesmente pula aquele mercado — nunca como zero.
 */
export async function fetchJson<T>(url: string, options: FetchOptions): Promise<T | null> {
  const { label, ttlMs = 0, timeoutMs = 15_000, retries = 2, headers } = options

  const now = Date.now()

  if (ttlMs > 0) {
    const hit = cache.get(url)
    if (hit && hit.expiresAt > now) {
      return hit.value as T
    }
  }

  // Deduplicação: alguém já está buscando exatamente esta URL.
  const pending = inFlight.get(url)
  if (pending) {
    return pending as Promise<T | null>
  }

  const task = (async (): Promise<T | null> => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      await acquire()

      /**
       * A vaga do semáforo tem que ser devolvida EXATAMENTE uma vez.
       *
       * Sem esta guarda, o caminho de retentativa liberava a vaga antes de
       * dormir e o `finally` liberava de novo ao sair por `continue` — cada 429
       * criava uma permissão extra e o limite de concorrência deixava de
       * existir justamente quando ele é mais necessário: sob rate limit.
       */
      let releasedThisAttempt = false

      const releaseOnce = (): void => {
        if (releasedThisAttempt) return
        releasedThisAttempt = true
        release()
      }

      try {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), timeoutMs)

        try {
          const response = await fetch(url, {
            signal: controller.signal,
            headers: {
              // Algumas APIs públicas (NOAA) exigem User-Agent identificável.
              'User-Agent': 'richnalysis-weather-bot/1.0',
              Accept: 'application/json',
              ...headers,
            },
            cache: 'no-store',
          })

          if (response.status === 429 || response.status >= 500) {
            const retryAfter = response.headers.get('retry-after')
            if (attempt < retries) {
              const delay = backoffDelay(attempt, retryAfter)
              console.log(
                `[v0] ${label}: HTTP ${response.status}, nova tentativa em ${Math.round(delay)}ms (${attempt + 1}/${retries})`,
              )
              // Libera a vaga antes de dormir: não segura a fila à toa.
              clearTimeout(timer)
              releaseOnce()
              await sleep(delay)
              continue
            }
            console.log(`[v0] ${label}: HTTP ${response.status}, tentativas esgotadas`)
            return null
          }

          if (!response.ok) {
            console.log(`[v0] ${label}: HTTP ${response.status}`)
            return null
          }

          const data = (await response.json()) as T

          if (ttlMs > 0) {
            cache.set(url, { value: data, expiresAt: Date.now() + ttlMs })
          }
          return data
        } finally {
          clearTimeout(timer)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        const aborted = message.includes('abort')
        if (attempt < retries) {
          const delay = backoffDelay(attempt, null)
          console.log(
            `[v0] ${label}: ${aborted ? 'timeout' : 'falha de rede'}, nova tentativa em ${Math.round(delay)}ms`,
          )
          releaseOnce()
          await sleep(delay)
          continue
        }
        console.log(`[v0] ${label}: ${message}`)
        return null
      } finally {
        // Idempotente: cobre sucesso e erro final, e é inofensivo quando o
        // caminho de retentativa já devolveu a vaga.
        releaseOnce()
      }
    }
    return null
  })()

  inFlight.set(url, task)
  try {
    return await task
  } finally {
    inFlight.delete(url)
  }
}

/** Limpa entradas vencidas para o cache não crescer sem limite. */
export function pruneCache(): void {
  const now = Date.now()
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key)
  }
}

export function cacheStats(): { entries: number; inFlight: number; queued: number } {
  return { entries: cache.size, inFlight: inFlight.size, queued: queue.length }
}
