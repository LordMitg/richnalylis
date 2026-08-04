/**
 * POLÍTICA DE CAPITAL
 *
 * Traduz uma única escolha do operador — "quanto da minha banca pode ficar
 * exposto" — em todos os números que a execução e o dimensionamento usam.
 *
 * ── Por que este arquivo existe ─────────────────────────────────────────────
 *
 * A tela de parâmetros já pedia "Banca Inicial" e "% de Banca a Usar", gravava em
 * `localStorage` e o motor nunca leu nada disso. Os limites vinham de constantes
 * no código (`DEFAULT_EXECUTION_LIMITS`, `DEFAULT_CONFIG.maxStakeFraction`). Ou
 * seja: a configuração era decorativa, e o pior tipo de decoração — a que o
 * usuário acredita que está funcionando.
 *
 * ── O problema real de banca pequena (medido, não estimado) ─────────────────
 *
 * A Polymarket exige lote mínimo (tipicamente 5 contratos). Com banca de $12 e
 * exposição de 30%, o orçamento por evento é 10% = $1,20, o que paga 5 contratos
 * só até $0,24 por contrato. Três de cada quatro oportunidades morrem em
 * `applyPortfolioGuards` com "orçamento permite apenas N contratos, abaixo do
 * mínimo" — recusadas por TAMANHO, não por falta de edge. E as que passam são as
 * faixas de cauda barata, justamente onde o próprio motor documenta que a
 * estimativa é menos confiável.
 *
 * A conclusão prática é a mesma que o operador chegou por conta própria: banca
 * pequena precisa de exposição alta para o bot conseguir operar; banca grande
 * precisa de exposição baixa para o bot não se arruinar. É exatamente isso que
 * `recommendExposure` calcula — e a recomendação não é achismo, é a inversão da
 * conta do lote mínimo.
 *
 * ── O que NÃO muda com a exposição ─────────────────────────────────────────
 *
 * A fração de Kelly (1/4) permanece intocada, e isso é deliberado. Exposição
 * controla quanto do capital pode estar em risco ao mesmo tempo; Kelly controla o
 * tamanho de CADA aposta em relação ao edge estimado. Aumentar a exposição para
 * viabilizar o lote mínimo é operacional. Aumentar Kelly seria apostar que a
 * estimativa de probabilidade está mais certa do que ela é — e a simulação
 * documentada em `edge-engine.ts` mostra que esse é o caminho da ruína (17 de 25
 * séries quebradas com Kelly cheio).
 */

import 'server-only'

import type {
  CapitalPolicy,
  EffectiveExecutionLimits,
  ExposureRecommendation,
} from '@/lib/types'

// ============================================================================
// CONSTANTES DE MERCADO
// ============================================================================

/**
 * Lote mínimo assumido nos cálculos de recomendação.
 *
 * O valor real vem por faixa em `bucket.minOrderSize` e é o que a execução
 * respeita. Aqui uso o padrão observado (5) porque a recomendação precisa de um
 * número antes de qualquer varredura acontecer.
 */
const ASSUMED_MIN_ORDER_SIZE = 5

/**
 * Faixa de preço em que este bot realmente opera.
 *
 * O piso é `DEFAULT_CONFIG.minPrice` (0.03): abaixo disso a granularidade do tick
 * domina o edge e a cauda perde calibração. O teto de 0.95 é onde o retorno
 * potencial (5 centavos por contrato) deixa de pagar o risco de resolução.
 */
const OPERABLE_PRICE_FLOOR = 0.03
const OPERABLE_PRICE_CEILING = 0.95

/** Percentual mínimo e máximo aceitos para exposição. */
export const MIN_EXPOSURE_PERCENTAGE = 10
export const MAX_EXPOSURE_PERCENTAGE = 100

/**
 * Piso da recomendação para bancas grandes.
 *
 * 30% é a exposição que o projeto vinha usando por padrão e que a simulação de
 * Kelly fracionário sustenta com folga. Recomendar menos que isso não aumenta a
 * segurança de forma relevante e só reduz o número de operações.
 */
const BASELINE_EXPOSURE_FRACTION = 0.3

export const DEFAULT_CAPITAL_POLICY: CapitalPolicy = {
  simulationStartingBalance: 10_000,
  exposurePercentage: 30,
  liveCapitalMode: 'ONCHAIN',
  liveDeclaredBalance: null,
  simulationResetAt: null,
  updatedAt: new Date(0).toISOString(),
}

// ============================================================================
// UTILIDADES
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/** Normaliza a política, tolerando arquivos antigos e valores fora de faixa. */
export function normalizeCapitalPolicy(input?: Partial<CapitalPolicy> | null): CapitalPolicy {
  const base = DEFAULT_CAPITAL_POLICY

  const starting = Number(input?.simulationStartingBalance)
  const exposure = Number(input?.exposurePercentage)
  const declared = Number(input?.liveDeclaredBalance)

  return {
    simulationStartingBalance:
      Number.isFinite(starting) && starting > 0 ? round(starting) : base.simulationStartingBalance,
    exposurePercentage: Number.isFinite(exposure)
      ? clamp(Math.round(exposure), MIN_EXPOSURE_PERCENTAGE, MAX_EXPOSURE_PERCENTAGE)
      : base.exposurePercentage,
    liveCapitalMode: input?.liveCapitalMode === 'MANUAL' ? 'MANUAL' : 'ONCHAIN',
    liveDeclaredBalance:
      Number.isFinite(declared) && declared > 0 ? round(declared) : null,
    simulationResetAt: input?.simulationResetAt ?? null,
    updatedAt: input?.updatedAt ?? base.updatedAt,
  }
}

export function exposureFractionOf(policy: CapitalPolicy): number {
  return clamp(
    policy.exposurePercentage / 100,
    MIN_EXPOSURE_PERCENTAGE / 100,
    MAX_EXPOSURE_PERCENTAGE / 100,
  )
}

// ============================================================================
// LIMITES DERIVADOS
// ============================================================================

/**
 * Exposição máxima por evento, dado o teto total.
 *
 * Um terço do total, com teto absoluto. Este é o limite de CORRELAÇÃO e o mais
 * importante de todos: as faixas de um mesmo evento não são apostas
 * independentes, são recortes da mesma previsão. Se o ensemble errar o dia em
 * Nova York, todas erram juntas.
 *
 * Um terço, e não a metade, para que a carteira precise de pelo menos três
 * eventos distintos para chegar ao teto total — três previsões independentes, que
 * é o mínimo para a diversificação significar algo. Com exposição de 100% o
 * evento chega a 33% do patrimônio, que é agressivo e é a escolha consciente de
 * quem opera banca pequena.
 */
function eventFractionFor(totalFraction: number): number {
  return clamp(totalFraction / 3, 0.05, 0.34)
}

/**
 * Converte a política em limites de carteira.
 *
 * A reserva de caixa é o complemento exato da exposição: o que não pode estar
 * exposto tem que estar em caixa. Antes eram dois números independentes (30% de
 * exposição com 25% de reserva), o que permitia combinações contraditórias — como
 * 90% de exposição com 25% de reserva obrigatória, que se anulam e produzem
 * recusas sem explicação visível.
 *
 * A perda diária máxima também escala com a exposição, e precisa escalar: um teto
 * fixo de 8% com exposição de 100% pararia o bot no primeiro dia ruim, quando
 * quem escolheu 100% aceitou justamente a oscilação maior.
 */
export function deriveExecutionLimits(policy: CapitalPolicy): EffectiveExecutionLimits {
  const total = exposureFractionOf(policy)
  const event = eventFractionFor(total)

  return {
    maxConcurrentPositions: 10,
    maxTotalExposureFraction: round(total, 4),
    maxEventExposureFraction: round(event, 4),
    maxPositionsPerEvent: 2,
    minCashReserveFraction: round(Math.max(0, 1 - total), 4),
    maxDailyLossFraction: round(clamp(total * 0.25, 0.05, 0.25), 4),
  }
}

/**
 * Teto de aposta por operação.
 *
 * Nunca acima do teto do próprio evento: uma aposta que já estoura o limite de
 * correlação sozinha é dimensionada por um número que o controle de carteira vai
 * cortar em seguida — e um tamanho recomendado na tela que a execução reduz sem
 * avisar é a forma mais fácil de perder confiança no bot.
 */
export function deriveMaxStakeFraction(policy: CapitalPolicy): number {
  const total = exposureFractionOf(policy)
  const event = eventFractionFor(total)

  return round(Math.min(event, clamp(total * 0.25, 0.02, 0.25)), 4)
}

// ============================================================================
// RECOMENDAÇÃO DE EXPOSIÇÃO
// ============================================================================

/**
 * Fração dos preços operáveis que um orçamento por evento alcança.
 *
 * É a tradução honesta de "quantos sinais o bot consegue executar": um orçamento
 * de $1,20 no lote mínimo de 5 contratos só paga contratos até $0,24, então
 * qualquer faixa acima disso é inalcançável independentemente do edge.
 */
function coverageOf(eventBudget: number, minOrderSize: number): {
  coverage: number
  maxAffordablePrice: number
} {
  if (eventBudget <= 0 || minOrderSize <= 0) {
    return { coverage: 0, maxAffordablePrice: 0 }
  }

  const maxAffordablePrice = Math.min(OPERABLE_PRICE_CEILING, eventBudget / minOrderSize)

  if (maxAffordablePrice <= OPERABLE_PRICE_FLOOR) {
    return { coverage: 0, maxAffordablePrice: round(maxAffordablePrice, 4) }
  }

  const coverage =
    (maxAffordablePrice - OPERABLE_PRICE_FLOOR) /
    (OPERABLE_PRICE_CEILING - OPERABLE_PRICE_FLOOR)

  return {
    coverage: round(clamp(coverage, 0, 1), 4),
    maxAffordablePrice: round(maxAffordablePrice, 4),
  }
}

/**
 * Calcula o percentual de exposição recomendado para uma banca.
 *
 * A conta é a inversão direta da restrição de lote mínimo. Para o bot alcançar
 * faixas de até `PRICE_TARGET` com as duas posições por evento que os limites
 * permitem, o orçamento por evento precisa ser:
 *
 *     orçamento = lote mínimo × preço alvo × posições por evento
 *
 * E como o orçamento por evento é um terço da exposição total:
 *
 *     exposição = 3 × orçamento / banca
 *
 * Com banca de $12 isso dá 150%, que é limitado a 100% — a leitura correta desse
 * estouro é "esta banca é pequena para o lote mínimo do mercado", e é informação
 * útil, não erro de conta. Com banca de $60 dá 30%, o piso.
 *
 * `PRICE_TARGET` é 0.60 e não 0.95 de propósito: faixas muito caras pagam pouco
 * por contrato e não vale distorcer toda a política de risco para alcançá-las.
 */
export function recommendExposure(options: {
  bankroll: number
  policy: CapitalPolicy
  minOrderSize?: number
}): ExposureRecommendation {
  const minOrderSize = options.minOrderSize ?? ASSUMED_MIN_ORDER_SIZE
  const bankroll = Number.isFinite(options.bankroll) ? Math.max(0, options.bankroll) : 0

  const PRICE_TARGET = 0.6
  const POSITIONS_PER_EVENT = 2

  const currentTotal = exposureFractionOf(options.policy)
  const currentEvent = eventFractionFor(currentTotal)
  const currentBudget = round(bankroll * currentEvent)

  const current = coverageOf(currentBudget, minOrderSize)

  if (bankroll <= 0) {
    return {
      recommendedPercentage: options.policy.exposurePercentage,
      currentCoverage: 0,
      recommendedCoverage: 0,
      maxAffordablePrice: 0,
      eventBudget: 0,
      rationale:
        'Sem banca registrada não há o que dimensionar. Defina a banca da simulação ou ' +
        'registre a carteira no cofre para ler o capital real.',
      warning: null,
    }
  }

  const desiredEventBudget = minOrderSize * PRICE_TARGET * POSITIONS_PER_EVENT
  const requiredTotal = (desiredEventBudget * 3) / bankroll

  // Arredonda para múltiplo de 5, que é o passo do controle na interface.
  const recommendedFraction = clamp(
    Math.ceil((Math.max(requiredTotal, BASELINE_EXPOSURE_FRACTION) * 100) / 5) * 5 / 100,
    MIN_EXPOSURE_PERCENTAGE / 100,
    MAX_EXPOSURE_PERCENTAGE / 100,
  )

  const recommendedPercentage = Math.round(recommendedFraction * 100)

  const recommendedBudget = bankroll * eventFractionFor(recommendedFraction)
  const recommended = coverageOf(recommendedBudget, minOrderSize)

  // ── Texto explicativo ──────────────────────────────────────────────────

  const limitedByLotSize = requiredTotal > BASELINE_EXPOSURE_FRACTION

  const rationale = limitedByLotSize
    ? `Com banca de $${round(bankroll).toFixed(2)}, o lote mínimo de ${minOrderSize} contratos é a ` +
      `restrição dominante: na exposição atual de ${options.policy.exposurePercentage}% o orçamento ` +
      `por evento é $${currentBudget.toFixed(2)}, que paga contratos só até ` +
      `${(current.maxAffordablePrice * 100).toFixed(0)} centavos — ` +
      `${Math.round(current.coverage * 100)}% da faixa de preços operável. A ` +
      `${recommendedPercentage}% o orçamento vai a $${round(recommendedBudget).toFixed(2)} e o ` +
      `alcance sobe para ${Math.round(recommended.coverage * 100)}%. Sinais recusados por tamanho ` +
      `mínimo não são sinais ruins: são operações boas que a banca não consegue pagar.`
    : `Com banca de $${round(bankroll).toFixed(2)} o lote mínimo deixa de ser restrição: a ` +
      `${recommendedPercentage}% de exposição o orçamento por evento já é ` +
      `$${round(recommendedBudget).toFixed(2)} e alcança ` +
      `${Math.round(recommended.coverage * 100)}% da faixa de preços operável. Subir mais a ` +
      `exposição não abre oportunidades novas, apenas aumenta a oscilação da banca.`

  // ── Alerta de exposição agressiva ──────────────────────────────────────

  let warning: string | null = null

  if (!limitedByLotSize && currentTotal > recommendedFraction + 0.1) {
    const eventRisk = round(bankroll * currentEvent)

    warning =
      `Exposição de ${options.policy.exposurePercentage}% é agressiva para esta banca: um único ` +
      `evento pode carregar $${eventRisk.toFixed(2)} (${Math.round(currentEvent * 100)}% do ` +
      `patrimônio), e as faixas de um mesmo dia erram juntas quando a previsão erra. O lote ` +
      `mínimo já está coberto a ${recommendedPercentage}%.`
  }

  if (currentTotal >= 0.95) {
    warning =
      (warning ? `${warning} ` : '') +
      'Com 100% de exposição não sobra reserva de caixa: o motor só volta a operar quando uma ' +
      'posição é liquidada.'
  }

  return {
    recommendedPercentage,
    currentCoverage: current.coverage,
    recommendedCoverage: recommended.coverage,
    maxAffordablePrice: current.maxAffordablePrice,
    eventBudget: currentBudget,
    rationale,
    warning,
  }
}

// ============================================================================
// BANCA ATIVA
// ============================================================================

/**
 * Decide qual número dimensiona as operações agora.
 *
 * Em PAPER é o patrimônio da simulação. Em LIVE é o capital real — porque
 * dimensionar operação real com o caixa fictício da simulação produziria tamanhos
 * que não têm relação nenhuma com o dinheiro disponível.
 *
 * O fallback é o patrimônio da simulação, e nunca zero: banca zero faz
 * `applyPortfolioGuards` recusar tudo com "patrimônio zerado", o que apareceria
 * como um bot quebrado quando o problema é apenas capital real desconhecido.
 */
export function resolveActiveBankroll(input: {
  executionMode: 'PAPER' | 'LIVE'
  simulationEquity: number
  liveCapital: number | null
}): number {
  if (input.executionMode === 'LIVE' && input.liveCapital !== null && input.liveCapital > 0) {
    return round(input.liveCapital)
  }

  return round(input.simulationEquity)
}

/**
 * Capital real efetivo, conforme a política.
 *
 * `ONCHAIN` prefere a leitura da carteira e cai para o valor declarado se a
 * leitura falhar — uma falha de RPC não deve apagar o capital que o operador já
 * informou.
 */
export function resolveLiveCapital(input: {
  policy: CapitalPolicy
  onchainTotal: number | null
}): number | null {
  if (input.policy.liveCapitalMode === 'MANUAL') {
    return input.policy.liveDeclaredBalance
  }

  if (input.onchainTotal !== null && input.onchainTotal > 0) return round(input.onchainTotal)

  return input.policy.liveDeclaredBalance
}
