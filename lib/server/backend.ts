/**
 * PONTE OPCIONAL PARA O BACKEND FASTAPI
 *
 * O terminal funciona sem backend: as rotas do Next servem o estado local.
 * Quando `BACKEND_URL` está configurado, esta ponte tenta o backend primeiro
 * e só cai para o estado local se ele não responder.
 *
 * Dois cuidados importantes:
 *  - Timeout curto: sem isso, um backend fora do ar deixaria a UI pendurada
 *    até o timeout padrão do fetch (dezenas de segundos).
 *  - Normalização de envelope: o FastAPI é inconsistente (algumas rotas
 *    devolvem `{success, data}`, outras devolvem o objeto cru em snake_case).
 *    `unwrap` resolve os dois casos e sempre entrega camelCase.
 */

import 'server-only'

import { keysToCamel, keysToSnake } from '@/lib/case-convert'

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || ''
const TIMEOUT_MS = 6000

export function isBackendConfigured(): boolean {
  return BACKEND_URL.trim().length > 0
}

/**
 * Remove o envelope quando existir e converte para camelCase.
 * Aceita `{success:true,data:X}` -> X, e `X` cru -> X.
 */
function unwrap<T>(payload: unknown): T {
  if (
    payload !== null &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    'success' in (payload as Record<string, unknown>)
  ) {
    const envelope = payload as { success: boolean; data?: unknown }
    return keysToCamel<T>(envelope.data ?? null)
  }

  return keysToCamel<T>(payload)
}

export interface BackendResult<T> {
  ok: boolean
  data?: T
  /** true quando o backend nem foi tentado (não configurado) ou não respondeu. */
  unavailable: boolean
  message?: string
}

/**
 * Chama o backend. Nunca lança: devolve `unavailable: true` para o chamador
 * decidir o fallback.
 */
export async function callBackend<T>(
  endpoint: string,
  init: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    body?: unknown
    headers?: Record<string, string>
  } = {},
): Promise<BackendResult<T>> {
  if (!isBackendConfigured()) {
    return { ok: false, unavailable: true, message: 'BACKEND_URL não configurado.' }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(`${BACKEND_URL.replace(/\/$/, '')}${endpoint}`, {
      method: init.method ?? 'GET',
      headers: { 'Content-Type': 'application/json', ...init.headers },
      // O backend é Python: envia snake_case para ele.
      body: init.body === undefined ? undefined : JSON.stringify(keysToSnake(init.body)),
      signal: controller.signal,
      cache: 'no-store',
    })

    if (!response.ok) {
      // 4xx é uma resposta legítima do backend, não indisponibilidade.
      const isClientError = response.status >= 400 && response.status < 500

      return {
        ok: false,
        unavailable: !isClientError,
        message: `Backend respondeu ${response.status}.`,
      }
    }

    const contentType = response.headers.get('content-type') ?? ''

    if (!contentType.includes('application/json')) {
      return { ok: false, unavailable: true, message: 'Resposta do backend não era JSON.' }
    }

    return { ok: true, unavailable: false, data: unwrap<T>(await response.json()) }
  } catch (error) {
    const message =
      (error as Error).name === 'AbortError'
        ? `Backend não respondeu em ${TIMEOUT_MS} ms.`
        : (error as Error).message

    console.log('[v0] Backend indisponível:', message)
    return { ok: false, unavailable: true, message }
  } finally {
    clearTimeout(timer)
  }
}
