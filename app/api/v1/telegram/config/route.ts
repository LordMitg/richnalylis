/**
 * CONFIGURAÇÃO DO TELEGRAM
 *
 * GET    — resumo da conexão (sem o token)
 * POST   — conecta: valida token com `getMe`, valida chat com `sendMessage`
 * PUT    — atualiza quais notificações são enviadas
 * DELETE — desconecta e apaga o token
 *
 * O token nunca é devolvido na resposta. A UI só recebe `hasToken`, o username
 * do bot e o chat, que é o suficiente para mostrar o estado da integração.
 */

import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import { mutateState, readState, type TelegramState } from '@/lib/server/store'
import { getBotIdentity, sendMessage } from '@/lib/server/telegram'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function summarize(telegram: TelegramState) {
  return {
    isConnected: Boolean(telegram.botToken && telegram.chatId),
    hasToken: Boolean(telegram.botToken),
    chatId: telegram.chatId,
    botUsername: telegram.botUsername,
    connectedAt: telegram.connectedAt,
    notificationSettings: telegram.notificationSettings,
  }
}

export const GET = withSession(async () => {
  const state = await readState()
  return ok(summarize(state.telegram))
})

interface ConnectBody {
  botToken?: string
  chatId?: string
}

export const POST = withSession(async (request) => {
  const body = await parseJsonBody<ConnectBody>(request)

  const botToken = body?.botToken?.trim()
  const chatId = body?.chatId?.trim()

  if (!botToken || !chatId) {
    return fail('VALIDATION_ERROR', 'Informe o token do bot e o chat ID.', 422)
  }

  // Formato do token: `<id do bot>:<segredo>`. Checar antes evita uma ida
  // inútil à API para um valor obviamente errado.
  if (!/^\d{6,}:[\w-]{30,}$/.test(botToken)) {
    return fail(
      'VALIDATION_ERROR',
      'O token não parece válido. Ele tem o formato 123456789:AA... fornecido pelo @BotFather.',
      422,
    )
  }

  const identity = await getBotIdentity(botToken)

  if (!identity.ok) {
    return fail('TELEGRAM_ERROR', `Token rejeitado pelo Telegram: ${identity.message}`, 422)
  }

  // Só consideramos conectado depois de uma mensagem entregue de verdade —
  // é o único jeito de saber que o chat existe e permite o bot.
  const delivered = await sendMessage(
    botToken,
    chatId,
    '<b>Terminal conectado</b>\nAs notificações de alertas, sinais e posições chegarão por aqui.',
  )

  if (!delivered.ok) {
    return fail(
      'TELEGRAM_ERROR',
      `O bot foi validado, mas a mensagem não foi entregue: ${delivered.message}. Envie /start para @${identity.result.username} antes de conectar.`,
      422,
    )
  }

  const telegram = await mutateState((state) => {
    state.telegram.botToken = botToken
    state.telegram.chatId = chatId
    state.telegram.botUsername = identity.result.username
    state.telegram.connectedAt = new Date().toISOString()

    return state.telegram
  })

  return ok(summarize(telegram))
})

export const PUT = withSession(async (request) => {
  const body = await parseJsonBody<Partial<TelegramState['notificationSettings']>>(request)

  if (!body) return fail('VALIDATION_ERROR', 'Corpo da requisição inválido.', 400)

  const allowed = ['alerts', 'signals', 'positions', 'dailyReport', 'criticalAlerts'] as const

  const telegram = await mutateState((state) => {
    for (const key of allowed) {
      if (typeof body[key] === 'boolean') {
        state.telegram.notificationSettings[key] = body[key] as boolean
      }
    }

    return state.telegram
  })

  return ok(summarize(telegram))
})

export const DELETE = withSession(async () => {
  const telegram = await mutateState((state) => {
    delete state.telegram.botToken
    delete state.telegram.chatId
    delete state.telegram.botUsername
    delete state.telegram.connectedAt

    return state.telegram
  })

  return ok(summarize(telegram))
})
