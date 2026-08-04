/**
 * FORMATAÇÃO DO MERCADO BINÁRIO
 *
 * Num mercado 0–1 o mesmo número aparece em três vestimentas diferentes e
 * confundi-las é a forma mais fácil de ler um sinal errado:
 *
 *   - **preço**   `0.34`  → 34 centavos por contrato
 *   - **chance**  `0.34`  → 34% de probabilidade
 *   - **edge**    `0.07`  → 7 PONTOS de vantagem, não 7%
 *
 * O terceiro é o perigoso. "Edge de 7%" lido como "7% de retorno" subestima
 * grosseiramente uma compra a 0.10 (onde 7 pontos são 70% de retorno) e
 * superestima uma a 0.80. Por isso edge é sempre escrito em *pontos* e o retorno
 * relativo tem função própria.
 *
 * Centralizar aqui evita que seis componentes inventem seis arredondamentos e a
 * mesma faixa apareça como 34% numa tela e 33,9% na outra.
 */

/** Probabilidade `0–1` como porcentagem: `0.342` → `"34,2%"`. */
export function formatProbability(value: number, decimals = 1): string {
  return `${(value * 100).toFixed(decimals).replace('.', ',')}%`
}

/** Preço `0–1` em centavos de dólar: `0.34` → `"34,0¢"`. */
export function formatCents(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'

  return `${(value * 100).toFixed(1).replace('.', ',')}¢`
}

/**
 * Edge em pontos de probabilidade, sempre com sinal explícito.
 *
 * O `+` à frente do positivo não é enfeite: numa lista onde a maioria das faixas
 * tem edge negativo, o sinal é a informação que se procura primeiro.
 */
export function formatPoints(value: number, decimals = 1): string {
  const points = value * 100
  const sign = points > 0 ? '+' : ''

  return `${sign}${points.toFixed(decimals).replace('.', ',')} pts`
}

/** Retorno relativo ao preço: `0.8` → `"+80%"`. */
export function formatRatio(value: number): string {
  const sign = value > 0 ? '+' : ''

  return `${sign}${Math.round(value * 100)}%`
}

/** Dólares com duas casas: `1234.5` → `"US$ 1.234,50"`. */
export function formatMoney(value: number): string {
  return `US$ ${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** Temperatura com a unidade da estação: `84.3, 'F'` → `"84,3 °F"`. */
export function formatTemperature(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return '—'

  return `${value.toFixed(1).replace('.', ',')} °${unit}`
}

/**
 * Horas até o fechamento em linguagem de operador.
 *
 * Abaixo de uma hora mostra minutos, porque é justamente aí que a diferença entre
 * "50 min" e "5 min" decide se vale abrir a posição.
 */
export function formatTimeToClose(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return 'sem prazo'

  if (hours <= 0) return 'fechado'

  if (hours < 1) return `${Math.round(hours * 60)} min`

  if (hours < 48) return `${hours.toFixed(1).replace('.', ',')} h`

  return `${Math.round(hours / 24)} dias`
}

/** Data `YYYY-MM-DD` no formato brasileiro, sem passar por `Date` (evita fuso). */
export function formatTargetDate(iso: string): string {
  const [year, month, day] = iso.split('-')

  if (!year || !month || !day) return iso

  return `${day}/${month}/${year}`
}

/** Faixa de confiança, para colorir sem repetir os cortes em cada componente. */
export function confidenceTier(confidence: number): 'alta' | 'média' | 'baixa' {
  if (confidence >= 60) return 'alta'
  if (confidence >= 35) return 'média'
  return 'baixa'
}
