import { fail, ok, withSession } from '@/lib/server/api-route'
import { mutateState } from '@/lib/server/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

/** Marca um disparo como lido. Idempotente: repetir não muda o resultado. */
export const POST = withSession<Context>(async (_request, _session, context) => {
  const { id } = await context.params

  const found = await mutateState((state) => {
    const event = state.alertEvents.find((item) => item.id === id)

    if (!event) return false

    event.read = true

    return true
  })

  if (!found) return fail('NOT_FOUND', 'Disparo não encontrado.', 404)

  return ok({ read: true })
})
