import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { SESSION_COOKIE, getSession, readVault } from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Verificação autoritativa da sessão: valida a assinatura HMAC do cookie
 * contra o segredo guardado no cofre. É esta rota que o AuthProvider consulta.
 */
export async function GET() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value

  const session = await getSession(token)

  if (!session) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Sessão inválida ou expirada.' } },
      { status: 401 },
    )
  }

  const vault = await readVault()

  return NextResponse.json({
    success: true,
    data: {
      user: {
        id: session.sub,
        email: 'vault@richnalysis.local',
        name: 'Cofre Principal',
        createdAt: vault?.createdAt ?? '',
        updatedAt: vault?.updatedAt ?? '',
      },
      config: {
        polymarketMode: vault?.config.polymarketMode ?? 'PAPER',
        walletAddress: vault?.config.walletAddress ?? '',
        hasPolymarketCredentials: vault?.config.hasPolymarketCredentials ?? false,
      },
      expiresAt: session.exp,
    },
  })
}
