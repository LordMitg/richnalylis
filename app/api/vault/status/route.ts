import { NextResponse } from 'next/server'

import { isVaultConfigured } from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Informa se o cofre já foi criado, para decidir entre /setup e /login. */
export async function GET() {
  const configured = await isVaultConfigured()

  return NextResponse.json({
    success: true,
    data: { configured },
  })
}
