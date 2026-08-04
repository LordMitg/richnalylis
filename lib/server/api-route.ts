/**
 * HELPERS PARA ROUTE HANDLERS
 *
 * Centraliza três coisas que TODA rota autenticada precisa:
 *   1. Verificar a sessão do cofre (cookie httpOnly assinado)
 *   2. Responder sempre no mesmo envelope `{ success, data | error }`
 *   3. Nunca vazar stack trace para o cliente
 */

import 'server-only'

import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { SESSION_COOKIE, getSession, type SessionPayload } from '@/lib/vault-server'

/** Envelope de sucesso. */
export function ok<T>(data: T, status = 200) {
  return NextResponse.json(
    { success: true, data, timestamp: new Date().toISOString() },
    { status },
  )
}

/** Envelope de erro. */
export function fail(code: string, message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      success: false,
      error: { code, message, ...(details ? { details } : {}) },
      timestamp: new Date().toISOString(),
    },
    { status },
  )
}

export const unauthorized = () =>
  fail('UNAUTHORIZED', 'Sessão inválida ou expirada. Destrave o cofre novamente.', 401)

/**
 * Lê e valida a sessão. Retorna `null` quando não autenticado.
 */
export async function readSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  return getSession(cookieStore.get(SESSION_COOKIE)?.value)
}

/**
 * Envolve um handler autenticado.
 *
 * Garante que:
 *  - requisição sem sessão válida recebe 401 antes de tocar em qualquer dado;
 *  - exceção inesperada vira 500 genérico (sem expor detalhes internos).
 */
export function withSession<Ctx = unknown>(
  handler: (request: Request, session: SessionPayload, context: Ctx) => Promise<Response>,
) {
  return async (request: Request, context: Ctx): Promise<Response> => {
    const session = await readSession()

    if (!session) return unauthorized()

    try {
      return await handler(request, session, context)
    } catch (error) {
      console.log('[v0] Erro não tratado em rota autenticada:', (error as Error).message)
      return fail('INTERNAL_ERROR', 'Erro interno ao processar a requisição.', 500)
    }
  }
}

/**
 * Faz o parse do corpo JSON com proteção contra corpo vazio ou malformado.
 */
export async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}
