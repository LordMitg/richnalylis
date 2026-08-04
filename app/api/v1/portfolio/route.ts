import { ok, withSession } from '@/lib/server/api-route'
import { callBackend } from '@/lib/server/backend'
import { buildPortfolio, readState } from '@/lib/server/store'
import type { Portfolio } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Portfólio consolidado. Tenta o backend real primeiro; se ele não estiver
 * disponível, deriva do estado local reavaliado a preço de mercado.
 */
export const GET = withSession(async () => {
  const remote = await callBackend<Portfolio>('/api/v1/portfolio')

  if (remote.ok && remote.data) {
    return ok({ ...remote.data, source: 'backend' })
  }

  const state = await readState()

  return ok({ ...buildPortfolio(state), source: 'local', simulated: true })
})
