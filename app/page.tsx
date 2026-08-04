import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { SESSION_COOKIE, getSession, isVaultConfigured } from '@/lib/vault-server'

export const dynamic = 'force-dynamic'

/**
 * Decide o destino no servidor, o que evita o flash de "Redirecionando..."
 * que existia quando o redirect acontecia dentro de um useEffect.
 */
export default async function Home() {
  if (!(await isVaultConfigured())) {
    redirect('/setup')
  }

  const cookieStore = await cookies()
  const session = await getSession(cookieStore.get(SESSION_COOKIE)?.value)

  redirect(session ? '/dashboard' : '/login')
}
