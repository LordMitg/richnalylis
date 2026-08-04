import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/* -------------------------------------------------------------------------- */
/*  Formatação numérica                                                        */
/* -------------------------------------------------------------------------- */

const LOCALE = 'pt-BR'

/**
 * Converte qualquer entrada em um número finito.
 * Protege a UI contra `null`, `undefined`, `NaN` e strings vindas da API.
 */
function toFiniteNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

/**
 * Formata um valor monetário.
 * `formatCurrency(1234.5)` -> "US$ 1.234,50"
 */
export function formatCurrency(
  value: unknown,
  currency = 'USD',
  options: Intl.NumberFormatOptions = {},
): string {
  const amount = toFiniteNumber(value)

  // Cripto costuma ter preços muito pequenos: preserva casas decimais úteis.
  const absolute = Math.abs(amount)
  const fractionDigits =
    absolute > 0 && absolute < 1 ? 6 : absolute < 1000 ? 2 : 2

  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    ...options,
  }).format(amount)
}

/**
 * Formata um número que JÁ está em unidades percentuais.
 * `formatPercentage(12.34)` -> "+12,34%"
 */
export function formatPercentage(
  value: unknown,
  fractionDigits = 2,
  withSign = true,
): string {
  const percent = toFiniteNumber(value)

  const formatted = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(percent)

  const sign = withSign && percent > 0 ? '+' : ''
  return `${sign}${formatted}%`
}

/**
 * Formata um número simples com separadores de milhar.
 */
export function formatNumber(value: unknown, fractionDigits = 2): string {
  return new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(toFiniteNumber(value))
}

/**
 * Abrevia números grandes: 1.500.000 -> "1,5 mi"
 */
export function formatCompactNumber(value: unknown): string {
  const amount = toFiniteNumber(value)
  return new Intl.NumberFormat(LOCALE, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount)
}

/* -------------------------------------------------------------------------- */
/*  Formatação de data                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Converte entrada em `Date` válida, ou `null` se não for possível.
 */
function toValidDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  return null
}

/**
 * `formatDate('2025-01-15T10:00:00Z')` -> "15/01/2025"
 */
export function formatDate(value: unknown, fallback = '--'): string {
  const date = toValidDate(value)
  if (!date) return fallback

  return new Intl.DateTimeFormat(LOCALE, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

/**
 * `formatDateTime('2025-01-15T10:00:00Z')` -> "15/01/2025 10:00"
 */
export function formatDateTime(value: unknown, fallback = '--'): string {
  const date = toValidDate(value)
  if (!date) return fallback

  return new Intl.DateTimeFormat(LOCALE, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/**
 * `formatTime('2025-01-15T10:30:00Z')` -> "10:30"
 */
export function formatTime(value: unknown, fallback = '--'): string {
  const date = toValidDate(value)
  if (!date) return fallback

  return new Intl.DateTimeFormat(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/**
 * Tempo relativo em português: "agora", "há 5 min", "há 2 h", "há 3 d".
 */
export function getTimeAgo(value: unknown, fallback = '--'): string {
  const date = toValidDate(value)
  if (!date) return fallback

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000)

  // Datas no futuro: trata como "agora" em vez de mostrar valor negativo.
  if (seconds < 60) return 'agora'

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `há ${minutes} min`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `há ${hours} h`

  const days = Math.floor(hours / 24)
  if (days < 30) return `há ${days} d`

  const months = Math.floor(days / 30)
  if (months < 12) return `há ${months} ${months === 1 ? 'mês' : 'meses'}`

  const years = Math.floor(months / 12)
  return `há ${years} ${years === 1 ? 'ano' : 'anos'}`
}

/* -------------------------------------------------------------------------- */
/*  Cores de P&L                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Cor de texto conforme o resultado: verde (lucro), vermelho (perda),
 * neutro (zero).
 */
export function getPnLColor(value: unknown): string {
  const amount = toFiniteNumber(value)
  if (amount > 0) return 'text-emerald-500'
  if (amount < 0) return 'text-red-500'
  return 'text-muted-foreground'
}

/**
 * Fundo (com borda) conforme o resultado, para destacar cartões de P&L.
 */
export function getPnLBgColor(value: unknown): string {
  const amount = toFiniteNumber(value)
  if (amount > 0) return 'bg-emerald-500/10 border-emerald-500/20'
  if (amount < 0) return 'bg-red-500/10 border-red-500/20'
  return 'bg-muted border-border'
}

/* -------------------------------------------------------------------------- */
/*  Helpers gerais                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Limita um número a um intervalo.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Divisão segura: evita `Infinity` e `NaN` quando o denominador é zero.
 */
export function safeDivide(numerator: unknown, denominator: unknown): number {
  const a = toFiniteNumber(numerator)
  const b = toFiniteNumber(denominator)
  if (b === 0) return 0
  return a / b
}
