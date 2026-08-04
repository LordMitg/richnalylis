/**
 * TELEGRAM BOT API — CHAMADAS REAIS
 *
 * O token do bot é uma credencial: fica apenas no estado do servidor e NUNCA
 * é devolvido para o cliente. Antes o fluxo era falso (abria uma "authUrl"
 * inexistente), então nada era validado de verdade.
 *
 * Aqui `getMe` confirma que o token existe antes de salvar, e `sendMessage`
 * confirma que o chat informado é alcançável.
 */

import 'server-only'

const API_ROOT = 'https://api.telegram.org'
const TIMEOUT_MS = 8000

interface TelegramApiResponse<T> {
  ok: boolean
  result?: T
  description?: string
}

async function call<T>(
  botToken: string,
  method: string,
  body?: Record<string, unknown>,
): Promise<{ ok: true; result: T } | { ok: false; message: string }> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(`${API_ROOT}/bot${botToken}/${method}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    })

    const payload = (await response.json().catch(() => null)) as TelegramApiResponse<T> | null

    if (!response.ok || !payload?.ok) {
      // A descrição da própria API do Telegram é a mensagem mais útil aqui
      // ("Unauthorized", "chat not found", etc.).
      return { ok: false, message: payload?.description ?? `Telegram respondeu HTTP ${response.status}.` }
    }

    return { ok: true, result: payload.result as T }
  } catch (error) {
    const aborted = (error as Error).name === 'AbortError'

    return {
      ok: false,
      message: aborted
        ? 'A API do Telegram não respondeu no tempo esperado.'
        : 'Não foi possível falar com a API do Telegram.',
    }
  } finally {
    clearTimeout(timeout)
  }
}

export interface BotIdentity {
  id: number
  username: string
  first_name: string
}

/** Valida o token e devolve a identidade do bot. */
export function getBotIdentity(botToken: string) {
  return call<BotIdentity>(botToken, 'getMe')
}

/** Envia uma mensagem. `chatId` precisa já ter iniciado conversa com o bot. */
export function sendMessage(botToken: string, chatId: string, text: string) {
  return call<{ message_id: number }>(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  })
}
