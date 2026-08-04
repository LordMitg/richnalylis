/**
 * MENSAGEM DE TESTE
 *
 * Envia de verdade pela API do Telegram usando o token guardado no servidor.
 * O cliente nunca precisa (nem consegue) ver o token para disparar o teste.
 */

import { fail, ok, withSession } from '@/lib/server/api-route'
import { buildPortfolio, readState } from '@/lib/server/store'
import { sendMessage } from '@/lib/server/telegram'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withSession(async () => {
  const state = await readState()
  const { botToken, chatId } = state.telegram

  if (!botToken || !chatId) {
    return fail('NOT_CONNECTED', 'Conecte o Telegram antes de enviar um teste.', 409)
  }

  // A mensagem carrega o estado real da conta: serve como teste e como
  // conferência de que os números que chegam no celular batem com a tela.
  const portfolio = buildPortfolio(state)

  const text = [
    '<b>Teste de notificação</b>',
    '',
    `Modo: ${state.tradingMode} · ${state.executionMode}`,
    `Saldo total: $${portfolio.totalBalance.toFixed(2)}`,
    `Posições abertas: ${portfolio.positions.length}`,
    `Resultado aberto: $${portfolio.totalPnL.toFixed(2)}`,
  ].join('\n')

  const result = await sendMessage(botToken, chatId, text)

  if (!result.ok) {
    return fail('TELEGRAM_ERROR', result.message, 502)
  }

  return ok({ delivered: true, messageId: result.result.message_id })
})
