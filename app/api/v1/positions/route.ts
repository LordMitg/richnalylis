import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import {
  buildPortfolio,
  mutateState,
  openPosition,
  readState,
  revalueAll,
  type OpenPositionInput,
} from '@/lib/server/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Lista as posições. `?status=OPEN|CLOSED|ALL` (padrão: OPEN). */
export const GET = withSession(async (request) => {
  const status = new URL(request.url).searchParams.get('status')?.toUpperCase() ?? 'OPEN'

  const state = await readState()

  const filtered =
    status === 'ALL'
      ? state.positions
      : state.positions.filter((position) => position.status === status)

  return ok({
    positions: revalueAll(filtered),
    total: filtered.length,
    simulated: true,
  })
})

/** Abre uma nova posição. */
export const POST = withSession(async (request) => {
  const body = await parseJsonBody<OpenPositionInput>(request)

  if (!body) return fail('VALIDATION_ERROR', 'Corpo da requisição inválido.', 400)

  if (!body.symbol || typeof body.symbol !== 'string') {
    return fail('VALIDATION_ERROR', 'Informe o símbolo do ativo.', 400)
  }

  const quantity = Number(body.quantity)

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return fail('VALIDATION_ERROR', 'A quantidade precisa ser um número positivo.', 400)
  }

  const type = body.type === 'SHORT' || body.type === 'FUTURES' ? body.type : 'LONG'

  const result = await mutateState((state) =>
    openPosition(state, { ...body, quantity, type }),
  )

  if (!result.ok) {
    return fail('VALIDATION_ERROR', result.message ?? 'Não foi possível abrir a posição.', 422)
  }

  const state = await readState()

  return ok({ position: result.position, portfolio: buildPortfolio(state) }, 201)
})
