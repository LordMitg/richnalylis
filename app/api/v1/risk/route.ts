/**
 * RISCO AVANÇADO
 *
 * Devolve VaR/CVaR, concentração, correlação e cenários de estresse calculados
 * sobre as posições abertas reais e as séries de preço do mercado. Sem posição
 * aberta a resposta vem com `hasPositions: false` e as seções nulas, para a UI
 * dizer "não há exposição" em vez de exibir números inventados.
 */

import { ok, withSession } from '@/lib/server/api-route'
import { buildRiskReport } from '@/lib/server/risk'
import { buildPortfolio, readState } from '@/lib/server/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withSession(async () => {
  const state = await readState()
  const now = Date.now()
  const portfolio = buildPortfolio(state, now)

  // A base do percentual é caixa + margem, a mesma usada no retorno do
  // portfólio, para os dois números conversarem entre as telas.
  const equity = portfolio.availableBalance + portfolio.investedBalance

  return ok(buildRiskReport(portfolio.positions, equity, now))
})
