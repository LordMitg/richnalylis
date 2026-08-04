import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import {
  executeEdgeSignal,
  getPortfolioSnapshot,
  rejectEdgeSignal,
  type ExecutionResult,
} from '@/lib/server/execution'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

interface DecisionBody {
  decision: 'APPROVED' | 'REJECTED'
  /**
   * Teto de contratos, para aprovar em tamanho reduzido.
   *
   * É um TETO, nunca um alvo: o servidor pega o menor entre este valor e o que o
   * Kelly + os limites de carteira permitem. Um cliente que pedir 10 milhões de
   * contratos recebe o tamanho que o motor calculou, não o que pediu.
   */
  maxShares?: number
}

/**
 * DECISÃO SOBRE UM SINAL DO MOTOR DE EDGE
 *
 * Esta rota também trocou de fundamento. Ela chamava `evaluateSymbol()` +
 * `openPosition()` — o caminho do mercado à vista de cripto, com stop loss e
 * dimensionamento por distância até o stop. Nada disso existe num binário: o
 * contrato resolve em 0 ou 1 num horário conhecido, não há stop a percorrer, e a
 * perda máxima é o desembolso inteiro desde o instante da compra.
 *
 * Pior: o id do sinal era fatiado para extrair um símbolo (`sig_btcusdt_...`).
 * Com ids do motor de edge (`edge_<evento>_<faixa>`) esse `split` devolveria o
 * slug do evento como se fosse um par de cripto, e a rota responderia 404 para
 * todo sinal legítimo.
 *
 * Agora aprovar delega a `executeEdgeSignal`, que é onde vivem as travas que
 * importam: idempotência, revalidação contra livro fresco, limites de carteira,
 * preço médio apurado varrendo os asks e a trava do modo LIVE.
 *
 * ── Por que o tamanho não vem do cliente ───────────────────────────────────
 *
 * O corpo aceita `maxShares` apenas para REDUZIR. Aceitar o tamanho pretendido
 * seria entregar o controle de risco ao navegador: bastaria uma requisição
 * montada à mão para furar o Kelly fracionário, o teto por evento e a reserva de
 * caixa de uma vez.
 */
export const POST = withSession<Context>(async (request, _session, context) => {
  const { id } = await context.params

  const body = await parseJsonBody<DecisionBody>(request)

  if (!body || (body.decision !== 'APPROVED' && body.decision !== 'REJECTED')) {
    return fail('VALIDATION_ERROR', 'Informe uma decisão: APPROVED ou REJECTED.', 400)
  }

  if (body.decision === 'REJECTED') {
    await rejectEdgeSignal(id)

    return ok({ id, decision: 'REJECTED', message: 'Sinal descartado.' })
  }

  const maxShares =
    Number.isFinite(Number(body.maxShares)) && Number(body.maxShares) > 0
      ? Number(body.maxShares)
      : undefined

  const result = await executeEdgeSignal({ signalId: id, maxShares })

  if (!result.ok) {
    return fail(
      result.code,
      result.message,
      statusForCode(result.code),
      result.reasons && result.reasons.length > 0 ? { reasons: result.reasons } : undefined,
    )
  }

  // Carteira já atualizada, para a interface não precisar de uma segunda volta.
  const snapshot = await getPortfolioSnapshot()

  return ok({
    id,
    decision: 'EXECUTED',
    message: result.message,
    position: result.position,
    fill: result.fill,
    executionMode: result.executionMode,
    portfolio: snapshot.portfolio,
    marketStats: snapshot.stats,
  })
})

/**
 * Traduz o código do motor para HTTP.
 *
 * Vale distinguir os casos em vez de responder 422 para tudo, porque cada um pede
 * uma reação diferente do cliente: `409` já aconteceu (não repita), `423` está
 * bloqueado por configuração (vá ao cofre), `422` foi recusado pela análise
 * (recarregue e reavalie).
 */
function statusForCode(code: ExecutionResult['code']): number {
  switch (code) {
    case 'ALREADY_EXECUTED':
      return 409
    case 'SIGNAL_NOT_FOUND':
      return 404
    // 423 Locked: a semântica exata do trava-LIVE. Não é erro do pedido, é um
    // recurso trancado — e a interface usa isso para mandar o usuário ao cofre
    // em vez de sugerir "tente de novo".
    case 'LIVE_BLOCKED':
      return 423
    case 'STORE_ERROR':
      return 500
    default:
      return 422
  }
}
