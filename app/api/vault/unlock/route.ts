import { NextResponse } from 'next/server'

import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
  readVault,
  sessionCookieAttributes,
  verifySecret,
} from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Trava simples de força bruta, por processo. Suficiente para um terminal local.
const MAX_ATTEMPTS = 5
const LOCKOUT_MS = 60_000

let attempts = 0
let lockedUntil = 0

/** Valida a senha mestra e abre a sessão em cookie httpOnly. */
export async function POST(request: Request) {
  const now = Date.now()

  if (now < lockedUntil) {
    const seconds = Math.ceil((lockedUntil - now) / 1000)

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Muitas tentativas. Aguarde ${seconds}s antes de tentar novamente.`,
        },
      },
      { status: 429 },
    )
  }

  let password = ''

  try {
    const body = (await request.json()) as { password?: string }
    password = body.password ?? ''
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Corpo da requisição inválido.' } },
      { status: 400 },
    )
  }

  if (!password) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Senha é obrigatória.' } },
      { status: 422 },
    )
  }

  const vault = await readVault()

  if (!vault) {
    return NextResponse.json(
      {
        success: false,
        error: { code: 'NOT_FOUND', message: 'Nenhum cofre foi configurado. Faça o setup primeiro.' },
      },
      { status: 404 },
    )
  }

  const valid = await verifySecret(password, vault.password)

  if (!valid) {
    attempts += 1

    if (attempts >= MAX_ATTEMPTS) {
      lockedUntil = Date.now() + LOCKOUT_MS
      attempts = 0
    }

    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Senha incorreta.' } },
      { status: 401 },
    )
  }

  attempts = 0

  const token = createSessionToken(vault.sessionSecret)

  const response = NextResponse.json({
    success: true,
    data: {
      user: {
        id: 'vault',
        email: 'vault@richnalysis.local',
        name: 'Cofre Principal',
        createdAt: vault.createdAt,
        updatedAt: vault.updatedAt,
      },
      config: {
        polymarketMode: vault.config.polymarketMode,
        walletAddress: vault.config.walletAddress,
        hasPolymarketCredentials: vault.config.hasPolymarketCredentials,
      },
    },
  })

  /**
   * Os atributos vêm de `sessionCookieAttributes`, que decide `sameSite` e
   * `secure` pelo protocolo desta requisição. Fixá-los aqui era o que fazia a
   * sessão ser descartada quando o terminal roda embutido num iframe de outro
   * domínio (o preview) — a senha era aceita e o cookie não voltava, então a
   * navegação para o dashboard caía de novo no login.
   */
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    ...sessionCookieAttributes(request),
    maxAge: SESSION_TTL_SECONDS,
  })

  return response
}
