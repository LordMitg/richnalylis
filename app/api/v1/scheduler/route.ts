import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import {
  getSchedulerStatus,
  runScheduledCycle,
  startScheduler,
  stopScheduler,
} from '@/lib/server/scheduler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * SUPERVISÃO DO LAÇO AUTÔNOMO
 *
 * O laço sobe com o processo (`instrumentation.ts`) e opera sem interface. Isso é
 * o objetivo e também o risco: coisa que roda sozinha e não se deixa observar é
 * indistinguível de coisa que parou. Esta rota é a janela — quantos ciclos
 * rodaram, quando foi o último, o que ele fez e o que falhou.
 *
 * O botão de liga/desliga fica aqui, e não no `tradingMode`, porque as duas
 * chaves respondem perguntas diferentes: `tradingMode` decide se o motor tem
 * PERMISSÃO para abrir posição sozinho; o laço decide se alguém está PERGUNTANDO
 * ao motor. Desligar o laço congela até a liquidação automática, o que é uma
 * decisão consciente de manutenção — não um jeito alternativo de virar manual.
 */
export const GET = withSession(async () => ok(getSchedulerStatus()))

interface SchedulerBody {
  /**
   * `start`   — arma o laço (idempotente)
   * `stop`    — desarma; o ciclo em andamento termina
   * `run-now` — roda um ciclo imediatamente, no mesmo histórico do laço
   */
  action: 'start' | 'stop' | 'run-now'
}

export const POST = withSession(async (request) => {
  const body = await parseJsonBody<SchedulerBody>(request)

  if (!body?.action) {
    return fail('VALIDATION_ERROR', 'Informe uma ação: start, stop ou run-now.', 400)
  }

  if (body.action === 'start') {
    return ok(startScheduler())
  }

  if (body.action === 'stop') {
    return ok(stopScheduler())
  }

  if (body.action === 'run-now') {
    try {
      const cycle = await runScheduledCycle()

      return ok({ ...getSchedulerStatus(), cycle })
    } catch (error) {
      /**
       * Ciclo já em andamento devolve 409, não 500.
       *
       * É uma corrida esperada — o operador clicou enquanto o relógio já rodava —
       * e a tela precisa distinguir "espere" de "quebrou".
       */
      return fail('CONFLICT', (error as Error).message, 409)
    }
  }

  return fail('VALIDATION_ERROR', 'Ação desconhecida.', 400)
})
