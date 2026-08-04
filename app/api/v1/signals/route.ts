import { ok, withSession } from '@/lib/server/api-route'
import { scanForEdge } from '@/lib/server/edge-engine'
import {
  evaluateLiveGate,
  getPortfolioSnapshot,
  resolveEngineSettings,
} from '@/lib/server/execution'
import { readState } from '@/lib/server/store'
import type { EdgeSignal, LadderRow, MarketLadder } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * SINAIS DO MOTOR DE EDGE
 *
 * Esta rota trocou de fundamento. Antes ela devolvia `generateSignals()` —
 * indicadores RSI/MACD sobre candles **simulados** de cripto, marcados no próprio
 * módulo como `simulated: true`. O sintoma era discreto e o problema não: a tela
 * exibia números que nada tinham a ver com temperatura, e uma decisão tomada em
 * cima deles era um chute com aparência de análise.
 *
 * Agora ela roda `scanForEdge`, que compara a distribuição de ~122 membros de três
 * centros meteorológicos contra o preço real do livro da Polymarket.
 *
 * ── Por que a varredura sempre inclui os recusados ──────────────────────────
 *
 * `includeSkipped` é ligado por padrão. Parece desperdício devolver centenas de
 * faixas que o motor reprovou, mas são elas que sustentam duas coisas que a
 * interface precisa:
 *
 *   1. **A escada.** Uma faixa reprovada continua tendo probabilidade do modelo e
 *      preço de mercado. Sem ela a escada teria buracos exatamente onde o mercado
 *      está mais líquido, e ficaria impossível julgar se o motor está calibrado.
 *   2. **A auditoria.** Um bot que recusa 400 de 418 faixas só é confiável se der
 *      para ler POR QUE recusou cada uma.
 *
 * Isso não custa requisições extras: o motor avalia todas as faixas de qualquer
 * forma para poder escolher entre elas. Filtrar antes de responder economizaria
 * bytes, não trabalho.
 *
 * ── Por que a banca vem do servidor ────────────────────────────────────────
 *
 * `scanForEdge` exige a banca, porque tamanho e liquidez são inseparáveis: sem
 * saber quanto se pretende apostar não há como dizer se o livro aguenta. Essa
 * banca é lida do estado (caixa + marcação das posições abertas) e NUNCA aceita
 * valor do cliente — quem informa a própria banca dimensiona a própria posição.
 *
 * Filtros: `?stationId=`, `?minEdge=` (pontos), `?minConfidence=`,
 * `?onlyOpportunities=true`.
 */
export const GET = withSession(async (request) => {
  const params = new URL(request.url).searchParams

  const stationId = params.get('stationId')?.trim() || undefined
  const onlyOpportunities = params.get('onlyOpportunities') === 'true'

  // Filtros de exibição, aplicados DEPOIS da varredura. Eles não relaxam os
  // limites do motor: um sinal reprovado nunca vira aprovado por causa de filtro.
  const minEdgePoints = Number(params.get('minEdge')) || 0
  const minConfidence = Number(params.get('minConfidence')) || 0

  const state = await readState()

  const snapshot = await getPortfolioSnapshot(state)

  /**
   * Banca e teto de aposta saem da política de capital do operador.
   *
   * A tela precisa dimensionar exatamente como a execução vai dimensionar. Quando
   * a varredura usava a banca crua e o teto embutido no motor, o custo estimado
   * mostrado aqui podia ser maior do que a execução aceitaria — o sinal aparecia
   * viável e falhava por tamanho na hora de executar.
   */
  const settings = await resolveEngineSettings({
    state,
    simulationEquity: snapshot.portfolio.equity,
  })

  const bankroll = settings.bankroll

  const scan = await scanForEdge({
    bankroll,
    stationId,
    includeSkipped: !onlyOpportunities,
    config: settings.config,
  })

  /**
   * Reaplica a decisão já registrada.
   *
   * Sem isso, um sinal rejeitado à mão reaparece pedindo aprovação na varredura
   * seguinte — o motor recalcula tudo do zero e não tem memória do que o operador
   * já respondeu. O `id` do sinal é estável (evento + faixa), então serve de
   * chave entre varreduras.
   */
  const decorate = (signal: EdgeSignal) => ({
    ...signal,
    decision: state.edgeDecisions[signal.id] ?? null,
  })

  const decorated = scan.signals.map(decorate)

  const visible = decorated.filter((signal) => {
    if (signal.action === 'BUY') {
      if (signal.edge * 100 < minEdgePoints) return false
      if (signal.confidence < minConfidence) return false
    }
    return true
  })

  const approved = decorated.filter(
    (signal) => signal.action === 'BUY' && signal.decision === null,
  )

  return ok({
    signals: visible,
    /** Aprovados e ainda não decididos, do melhor para o pior. */
    opportunities: scan.opportunities
      .map(decorate)
      .filter((signal) => signal.decision === null),
    ladders: buildLadders(decorated),
    scan: {
      marketsScanned: scan.marketsScanned,
      bucketsEvaluated: scan.bucketsEvaluated,
      citiesScanned: scan.citiesScanned,
      marketsSkipped: scan.marketsSkipped,
      scannedAt: scan.scannedAt,
      noMarkets: scan.noMarkets,
    },
    stats: buildStats(decorated, approved),
    bankroll,
    portfolio: snapshot.portfolio,
    marketStats: snapshot.stats,
    tradingMode: state.tradingMode,
    executionMode: state.executionMode,
    gate: await evaluateLiveGate(state.executionMode),
  })
})

type DecoratedSignal = EdgeSignal & { decision: 'APPROVED' | 'REJECTED' | 'EXECUTED' | null }

/**
 * Agrupa os sinais em escadas, uma por evento.
 *
 * Cada faixa avaliada já é um `EdgeSignal` completo, então a escada é apenas um
 * reagrupamento — nenhuma requisição nova. Ordenar por `lowerBound` (e não pelo
 * rótulo) é o que mantém a escada legível de baixo para cima.
 */
function buildLadders(signals: DecoratedSignal[]): MarketLadder[] {
  const grouped = new Map<string, DecoratedSignal[]>()

  for (const signal of signals) {
    const bucket = grouped.get(signal.eventSlug)

    if (bucket) bucket.push(signal)
    else grouped.set(signal.eventSlug, [signal])
  }

  const ladders: MarketLadder[] = []

  for (const [eventSlug, entries] of grouped) {
    const sorted = [...entries].sort((a, b) => a.lowerBound - b.lowerBound)
    const first = sorted[0]

    const rows: LadderRow[] = sorted.map((signal) => ({
      bucketLabel: signal.bucketLabel,
      lowerBound: signal.lowerBound,
      upperBound: signal.upperBound,
      tokenId: signal.tokenId,
      modelProbability: signal.modelProbability,
      marketProbability: signal.marketProbability,
      bestAsk: signal.liquidity.bestAsk,
      bestBid: signal.liquidity.bestBid,
      edge: signal.edge,
      dead: signal.dead,
      hasSignal: signal.action === 'BUY' && signal.decision === null,
    }))

    ladders.push({
      eventSlug,
      eventTitle: first.eventTitle,
      cityLabel: first.cityLabel,
      stationCode: first.stationCode,
      stationName: first.stationName,
      targetDate: first.targetDate,
      unit: first.unit,
      // `endDate` não viaja no sinal; as horas até o fechamento sim, e é o que a
      // interface realmente mostra.
      endDate: null,
      hoursToClose: first.hoursToClose,
      /**
       * Volume não é campo do sinal. Deixar `0` é preferível a inventar uma soma
       * de outra fonte: um número de volume errado seria usado para julgar
       * liquidez, e a liquidez real já está medida por faixa, contra o livro.
       */
      totalVolume: 0,
      forecast: first.forecast,
      observation: first.observation,
      rows,
    })
  }

  /**
   * Escadas com oportunidade primeiro; depois as de maior edge.
   *
   * O operador abre esta tela para agir. Uma cidade sem nenhuma faixa aprovada é
   * contexto, não decisão, e não deve competir pelo topo com uma que tem.
   */
  return ladders.sort((a, b) => {
    const aHas = a.rows.some((row) => row.hasSignal) ? 1 : 0
    const bHas = b.rows.some((row) => row.hasSignal) ? 1 : 0

    if (aHas !== bHas) return bHas - aHas

    return Math.max(...b.rows.map((r) => r.edge)) - Math.max(...a.rows.map((r) => r.edge))
  })
}

function buildStats(all: DecoratedSignal[], approved: DecoratedSignal[]) {
  const average = (values: number[]) =>
    values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length

  /**
   * As médias saem SÓ dos aprovados.
   *
   * Incluir os recusados diluiria o edge médio com centenas de faixas de edge
   * negativo e a métrica passaria a medir o tamanho do universo varrido em vez da
   * qualidade das oportunidades encontradas.
   */
  return {
    total: all.length,
    approved: approved.length,
    skipped: all.length - approved.length,
    executed: all.filter((signal) => signal.decision === 'EXECUTED').length,
    rejected: all.filter((signal) => signal.decision === 'REJECTED').length,
    dead: all.filter((signal) => signal.dead).length,
    averageEdge: average(approved.map((signal) => signal.edge)),
    averageConfidence: Math.round(average(approved.map((signal) => signal.confidence))),
    bestEdge: approved.length === 0 ? 0 : Math.max(...approved.map((signal) => signal.edge)),
    totalRecommendedCost: approved.reduce((sum, signal) => sum + signal.estimatedCost, 0),
  }
}
