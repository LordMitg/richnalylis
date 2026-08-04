import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import { mutateState, newId, readState } from '@/lib/server/store'
import type { Alert } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ALERT_TYPES: Alert['type'][] = ['PRICE', 'VOLUME', 'TECHNICAL', 'RISK']

/** Alertas configurados e os disparos registrados. */
export const GET = withSession(async () => {
  const state = await readState()

  return ok({
    alerts: state.alerts,
    // Mais recentes primeiro: é o que a UI mostra no topo.
    events: [...state.alertEvents].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    ),
  })
})

/** Cria um alerta. */
export const POST = withSession(async (request) => {
  const body = await parseJsonBody<Partial<Alert>>(request)

  if (!body?.symbol || typeof body.symbol !== 'string') {
    return fail('VALIDATION_ERROR', 'Informe o símbolo do alerta.', 400)
  }

  if (!body.type || !ALERT_TYPES.includes(body.type)) {
    return fail('VALIDATION_ERROR', 'Tipo de alerta inválido.', 400)
  }

  if (!body.condition || typeof body.condition !== 'string') {
    return fail('VALIDATION_ERROR', 'Informe a condição do alerta.', 400)
  }

  const alert: Alert = {
    id: newId('alert'),
    userId: 'vault',
    symbol: body.symbol.trim().toUpperCase(),
    type: body.type,
    condition: body.condition.trim(),
    targetValue:
      body.targetValue === undefined ? undefined : Number(body.targetValue) || undefined,
    isActive: body.isActive ?? true,
    createdAt: new Date().toISOString(),
    triggerCount: 0,
  }

  await mutateState((state) => {
    state.alerts.push(alert)
  })

  return ok({ alert }, 201)
})
