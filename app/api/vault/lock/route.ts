import { NextResponse } from 'next/server'

import { SESSION_COOKIE, sessionCookieAttributes } from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Encerra a sessão apagando o cookie httpOnly.
 *
 * Os atributos precisam ser os MESMOS usados ao emitir a sessão. Um cookie de
 * remoção com `sameSite`/`secure` diferentes do original não substitui o que
 * está guardado em todos os navegadores — o efeito seria "saí do terminal e
 * continuo dentro", que é pior do que não ter botão de sair.
 */
export async function POST(request: Request) {
  const response = NextResponse.json({ success: true, data: null })

  response.cookies.set({
    name: SESSION_COOKIE,
    value: '',
    ...sessionCookieAttributes(request),
    maxAge: 0,
  })

  return response
}
