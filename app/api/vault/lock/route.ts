import { NextResponse } from 'next/server'

import { SESSION_COOKIE } from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Encerra a sessão apagando o cookie httpOnly. */
export async function POST() {
  const response = NextResponse.json({ success: true, data: null })

  response.cookies.set({
    name: SESSION_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })

  return response
}
