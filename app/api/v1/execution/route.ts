import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import {
  closePositionAtMarket,
  DEFAULT_EXECUTION_LIMITS,
  evaluateLiveGate,
  getMarks,
  getPortfolioSnapshot,
  markMarketPositions,
  runExecutionCycle,
  settleDuePositions,
} from '@/lib/server/execution'
import { mutateState, openMarketPositions, readState } from '@/lib/server/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * CARTEIRA BINÁRIA E CICLO DE EXECUÇÃO
 *
 * As rotas antigas de posições e carteira (`/api/v1/positions`, `/api/v1/portfolio`)
 * continuam servindo o livro à vista, que outras telas ainda consomem. Esta é a
 * porta do livro **binário**: posições em faixas de temperatura, marcadas a
 * mercado contra o bid real.
 *
 * Rota separada em vez de trocar as antigas por um motivo prático: as duas
 * carteiras têm formatos incompatíveis (quantidade e preço livre contra contratos
 * de 0 a 1), e reescrever as rotas existentes derrubaria o dashboard, o histórico
 * e a tela de risco de uma vez — sem que nada disso tenha sido pedido.
 */

/**
 * Estado da carteira binária, marcado a mercado.
 *
 * `GET` marca as posições antes de responder. Isso é uma escrita dentro de um
 * `GET`, o que normalmente é ruim, e aqui é o comportamento correto: a marcação
 * não é um efeito colateral, é a leitura do valor atual — e persistir a marca faz
 * o P&L exibido em qualquer outra tela concordar com esta, em vez de cada uma
 * mostrar um número diferente da mesma posição.
 */
export const GET = withSession(async () => {
  const state = await readState()

  const open = openMarketPositions(state)

  if (open.length > 0) {
    const marks = await getMarks(open)

    // `markMarketPositions` é puro: devolve uma lista nova em vez de mutar. O
    // resultado precisa ser atribuído de volta, senão a marcação é calculada e
    // descartada — e o P&L persistido continua parado na marca anterior.
    await mutateState((current) => {
      current.marketPositions = markMarketPositions(current.marketPositions, marks)
    })
  }

  const snapshot = await getPortfolioSnapshot()

  return ok({
    portfolio: snapshot.portfolio,
    stats: snapshot.stats,
    marks: snapshot.marks,
    tradingMode: state.tradingMode,
    executionMode: state.executionMode,
    gate: await evaluateLiveGate(state.executionMode),
    limits: DEFAULT_EXECUTION_LIMITS,
  })
})

interface CycleBody {
  /**
   * `cycle`  — liquida o que resolveu e executa o que passar (só em AUTOMATIC)
   * `settle` — apenas liquida posições cujo mercado já resolveu
   * `close`  — venda antecipada de uma posição contra os bids
   */
  action: 'cycle' | 'settle' | 'close'
  positionId?: string
}

/**
 * Dispara uma ação de execução.
 *
 * `POST` e não `GET` porque todas as três movem dinheiro ou mudam o estado, e
 * nenhuma pode ser disparada por um prefetch do navegador ou por um retry
 * automático de cache.
 */
export const POST = withSession(async (request) => {
  const body = await parseJsonBody<CycleBody>(request)

  if (!body?.action) {
    return fail('VALIDATION_ERROR', 'Informe uma ação: cycle, settle ou close.', 400)
  }

  if (body.action === 'settle') {
    return ok({ settlement: await settleDuePositions() })
  }

  if (body.action === 'close') {
    if (!body.positionId) {
      return fail('VALIDATION_ERROR', 'Informe a posição a encerrar.', 400)
    }

    const result = await closePositionAtMarket(body.positionId)

    if (!result.ok) {
      return fail(
        result.code,
        result.message,
        result.code === 'NOT_FOUND' ? 404 : result.code === 'NO_BID' ? 422 : 500,
      )
    }

    const snapshot = await getPortfolioSnapshot()

    return ok({
      message: result.message,
      pnl: result.pnl,
      position: result.position,
      portfolio: snapshot.portfolio,
      stats: snapshot.stats,
    })
  }

  /**
   * O ciclo completo é seguro de chamar em modo MANUAL.
   *
   * `runAutoExecution` verifica `tradingMode` por conta própria e não abre nada
   * fora de AUTOMATIC, então esta rota nunca executa por trás do operador que
   * escolheu aprovar à mão. A liquidação, por outro lado, roda nos dois modos — ela
   * registra um fato que já aconteceu no mercado, não uma decisão.
   */
  const report = await runExecutionCycle()

  return ok(report)
})
