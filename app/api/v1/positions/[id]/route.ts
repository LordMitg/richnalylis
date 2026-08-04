import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import {
  buildPortfolio,
  closePosition,
  mutateState,
  readState,
  revalue,
} from '@/lib/server/store'
import { getPriceMap } from '@/lib/server/market'
import type { Position } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** No Next 16 os params de rota são assíncronos. */
type Context = { params: Promise<{ id: string }> }

/** Atualiza stop loss / alvo / risco de uma posição aberta. */
export const PATCH = withSession<Context>(async (request, _session, context) => {
  const { id } = await context.params

  const body = await parseJsonBody<Partial<Position>>(request)

  if (!body) return fail('VALIDATION_ERROR', 'Corpo da requisição inválido.', 400)

  const result = await mutateState((state) => {
    const position = state.positions.find((item) => item.id === id)

    if (!position) return { ok: false as const, message: 'Posição não encontrada.' }

    if (position.status !== 'OPEN') {
      return { ok: false as const, message: 'Só é possível editar uma posição aberta.' }
    }

    // Apenas campos que o usuário tem direito de alterar. Preço de entrada,
    // quantidade e P&L são derivados ou históricos — alterá-los falsificaria
    // o resultado da operação.
    if (body.stopLoss !== undefined) {
      const value = Number(body.stopLoss)
      if (!Number.isFinite(value) || value < 0) {
        return { ok: false as const, message: 'Stop loss inválido.' }
      }
      position.stopLoss = value
    }

    if (body.targetPrice !== undefined) {
      const value = Number(body.targetPrice)
      if (!Number.isFinite(value) || value < 0) {
        return { ok: false as const, message: 'Preço alvo inválido.' }
      }
      position.targetPrice = value
    }

    if (body.riskPercentage !== undefined) {
      const value = Number(body.riskPercentage)
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        return { ok: false as const, message: 'Percentual de risco inválido.' }
      }
      position.riskPercentage = value
    }

    position.updatedAt = new Date().toISOString()

    return { ok: true as const, position: revalue(position, getPriceMap()) }
  })

  if (!result.ok) {
    return fail('VALIDATION_ERROR', result.message ?? 'Não foi possível atualizar.', 422)
  }

  return ok({ position: result.position })
})

/** Fecha a posição a preço de mercado. */
export const DELETE = withSession<Context>(async (_request, _session, context) => {
  const { id } = await context.params

  const result = await mutateState((state) => closePosition(state, id))

  if (!result.ok) {
    return fail('VALIDATION_ERROR', result.message ?? 'Não foi possível fechar a posição.', 422)
  }

  const state = await readState()

  return ok({ closed: true, pnl: result.pnl, portfolio: buildPortfolio(state) })
})
