import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import { mutateState } from '@/lib/server/store'
import type { Alert } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

/** Atualiza condição, alvo ou o liga/desliga. */
export const PATCH = withSession<Context>(async (request, _session, context) => {
  const { id } = await context.params

  const body = await parseJsonBody<Partial<Alert>>(request)

  if (!body) return fail('VALIDATION_ERROR', 'Corpo da requisição inválido.', 400)

  const result = await mutateState((state) => {
    const alert = state.alerts.find((item) => item.id === id)

    if (!alert) return { ok: false as const, message: 'Alerta não encontrado.' }

    if (body.isActive !== undefined) alert.isActive = Boolean(body.isActive)

    if (body.condition !== undefined) {
      if (typeof body.condition !== 'string' || body.condition.trim() === '') {
        return { ok: false as const, message: 'Condição inválida.' }
      }
      alert.condition = body.condition.trim()
    }

    if (body.targetValue !== undefined) {
      const value = Number(body.targetValue)
      if (!Number.isFinite(value)) {
        return { ok: false as const, message: 'Valor alvo inválido.' }
      }
      alert.targetValue = value
    }

    return { ok: true as const, alert }
  })

  if (!result.ok) {
    return fail('NOT_FOUND', result.message ?? 'Alerta não encontrado.', 404)
  }

  return ok({ alert: result.alert })
})

/** Remove o alerta e os disparos associados. */
export const DELETE = withSession<Context>(async (_request, _session, context) => {
  const { id } = await context.params

  const removed = await mutateState((state) => {
    const index = state.alerts.findIndex((item) => item.id === id)

    if (index === -1) return false

    state.alerts.splice(index, 1)
    // Deixar os eventos órfãos faria a UI listar disparos de um alerta que
    // não existe mais.
    state.alertEvents = state.alertEvents.filter((event) => event.alertId !== id)

    return true
  })

  if (!removed) return fail('NOT_FOUND', 'Alerta não encontrado.', 404)

  return ok({ deleted: true })
})
