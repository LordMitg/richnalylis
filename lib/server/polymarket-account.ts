/**
 * SALDO REAL DA CONTA POLYMARKET
 *
 * Responde uma pergunta que o sistema até agora não sabia responder: quanto
 * dinheiro o operador tem de fato na Polymarket.
 *
 * ── Por que isto é possível sem chave privada ───────────────────────────────
 *
 * O cofre guarda o **endereço** da carteira, e endereço é informação pública.
 * Saldo de token na Polygon e valor de posições na Polymarket são ambos
 * consultáveis por leitura pura:
 *
 *   1. `eth_call` de `balanceOf(address)` nos contratos de USDC — o colateral que
 *      a Polymarket usa. Leitura de nó público, nada é assinado.
 *   2. `data-api.polymarket.com/value?user=` — valor de mercado das posições
 *      abertas daquele endereço, endpoint público da própria Polymarket.
 *
 * Nenhuma das duas move dinheiro nem exige credencial. A trava do modo LIVE
 * (documentada em `execution.ts`) continua exatamente onde estava: **enviar** uma
 * ordem exige assinatura EIP-712 com a chave privada, que este cofre não guarda.
 * Ler saldo e assinar ordem são capacidades diferentes, e confundi-las seria
 * inventar uma permissão que o sistema não tem.
 *
 * ── Por que dois contratos de USDC ─────────────────────────────────────────
 *
 * A Polygon tem USDC nativo (emitido pela Circle) e USDC.e (a versão em ponte,
 * mais antiga). Depósitos na Polymarket historicamente usaram USDC.e e hoje usam o
 * nativo, e uma conta real pode ter saldo nos dois. Somar os dois é o que faz o
 * número exibido bater com o que o operador vê no site; ler apenas um mostraria
 * zero para metade das contas.
 *
 * ── Por que a falha é sempre explícita ─────────────────────────────────────
 *
 * Toda leitura que não deu certo entra em `warnings` e o campo correspondente de
 * `sources` fica `false`. Um RPC fora do ar não pode virar "saldo zero": zero é um
 * número que o operador usaria para decidir, e decidir com base numa falha de rede
 * é pior do que não ver número nenhum.
 */

import 'server-only'

import type { PolymarketAccountBalance } from '@/lib/types'

// ============================================================================
// CONSTANTES DE REDE
// ============================================================================

/**
 * Nós públicos da Polygon, em ordem de preferência.
 *
 * Mais de um porque nó público cai, aplica limite de taxa e às vezes passa a
 * exigir chave sem avisar — foi o caso do `polygon-rpc.com`, que hoje responde
 * "tenant disabled" para requisição anônima. A lista é percorrida até alguém
 * responder.
 */
const POLYGON_RPCS = [
  'https://polygon-bor-rpc.publicnode.com',
  'https://polygon.drpc.org',
  'https://polygon.llamarpc.com',
] as const

/** USDC nativo (Circle) e USDC.e (ponte). Ambos com 6 decimais. */
const USDC_CONTRACTS = [
  { label: 'USDC', address: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359' },
  { label: 'USDC.e', address: '0x2791bca1f2de4661ed88a30c99a7a9449aa84174' },
] as const

const USDC_DECIMALS = 6

const DATA_API = 'https://data-api.polymarket.com'

/**
 * Cache curto.
 *
 * Saldo muda devagar comparado ao livro de ofertas, e a tela de capital é
 * consultada por polling. 30 segundos evita marretar nó público sem deixar o
 * número visivelmente velho.
 */
const CACHE_TTL_MS = 30_000

interface CacheEntry {
  value: PolymarketAccountBalance
  expiresAt: number
}

const cache = new Map<string, CacheEntry>()

// ============================================================================
// UTILIDADES
// ============================================================================

/** Endereço EVM válido: 0x + 40 hexadecimais. */
export function isEvmAddress(value: string | undefined | null): boolean {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value.trim())
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Converte a palavra de 32 bytes devolvida por `balanceOf` em número decimal.
 *
 * `BigInt` no meio do caminho porque saldo em unidades mínimas pode passar do
 * inteiro seguro do JavaScript, e `parseInt` num hex de 64 dígitos perde precisão
 * silenciosamente — o tipo de erro que só aparece quando a conta tem muito
 * dinheiro, que é o pior momento para descobrir.
 */
function decodeUint256ToDecimal(hex: string, decimals: number): number | null {
  if (typeof hex !== 'string' || !hex.startsWith('0x')) return null

  try {
    const raw = BigInt(hex)
    const divisor = 10n ** BigInt(decimals)

    const whole = raw / divisor
    const fraction = raw % divisor

    return Number(whole) + Number(fraction) / Number(divisor)
  } catch {
    return null
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

// ============================================================================
// LEITURA ON-CHAIN
// ============================================================================

interface RpcResult {
  balance: number | null
  error: string | null
}

/**
 * Chama `balanceOf(address)` percorrendo os nós até um responder.
 *
 * O seletor `0x70a08231` é o hash da assinatura `balanceOf(address)`, e o
 * argumento é o endereço alinhado à direita em 32 bytes. Montar isso à mão evita
 * trazer uma biblioteca de ABI inteira para uma única chamada de leitura.
 */
async function readTokenBalance(
  tokenAddress: string,
  walletAddress: string,
): Promise<RpcResult> {
  const argument = walletAddress.toLowerCase().replace(/^0x/, '').padStart(64, '0')
  const data = `0x70a08231${argument}`

  const body = JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'eth_call',
    params: [{ to: tokenAddress, data }, 'latest'],
  })

  let lastError = 'nenhum nó público respondeu'

  for (const rpc of POLYGON_RPCS) {
    const response = await fetchWithTimeout(
      rpc,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body },
      8_000,
    )

    if (!response || !response.ok) {
      lastError = response ? `HTTP ${response.status}` : 'falha de rede'
      continue
    }

    let payload: { result?: string; error?: { message?: string } }

    try {
      payload = (await response.json()) as typeof payload
    } catch {
      lastError = 'resposta não era JSON'
      continue
    }

    if (payload.error) {
      lastError = payload.error.message ?? 'erro do nó'
      continue
    }

    const balance = decodeUint256ToDecimal(payload.result ?? '', USDC_DECIMALS)

    if (balance === null) {
      lastError = 'resposta do nó não decodificou'
      continue
    }

    return { balance, error: null }
  }

  return { balance: null, error: lastError }
}

// ============================================================================
// VALOR DAS POSIÇÕES
// ============================================================================

async function readPositionsValue(walletAddress: string): Promise<RpcResult> {
  const response = await fetchWithTimeout(
    `${DATA_API}/value?user=${encodeURIComponent(walletAddress)}`,
    { method: 'GET', headers: { accept: 'application/json' } },
    8_000,
  )

  if (!response || !response.ok) {
    return {
      balance: null,
      error: response ? `data-api respondeu HTTP ${response.status}` : 'data-api inacessível',
    }
  }

  try {
    const payload = (await response.json()) as Array<{ user?: string; value?: number }>

    if (!Array.isArray(payload) || payload.length === 0) {
      // Conta sem posição abre nenhuma linha. Isso é zero de verdade, não falha.
      return { balance: 0, error: null }
    }

    const value = Number(payload[0]?.value)

    return Number.isFinite(value)
      ? { balance: Math.max(0, value), error: null }
      : { balance: null, error: 'data-api devolveu valor não numérico' }
  } catch {
    return { balance: null, error: 'resposta da data-api não era JSON' }
  }
}

// ============================================================================
// SALDO CONSOLIDADO
// ============================================================================

/**
 * Lê o saldo da carteira: USDC livre e valor das posições abertas.
 *
 * As duas fontes são consultadas em paralelo e falham de forma independente. Se o
 * RPC cair mas a data-api responder, o operador ainda vê o valor das posições, com
 * o aviso de que o caixa não foi lido — informação parcial rotulada como parcial é
 * útil; informação parcial apresentada como completa é armadilha.
 */
export async function getPolymarketBalance(
  walletAddress: string,
): Promise<PolymarketAccountBalance | null> {
  if (!isEvmAddress(walletAddress)) return null

  const address = walletAddress.trim().toLowerCase()

  const cached = cache.get(address)

  if (cached && cached.expiresAt > Date.now()) return cached.value

  const [nativeUsdc, bridgedUsdc, positions] = await Promise.all([
    readTokenBalance(USDC_CONTRACTS[0].address, address),
    readTokenBalance(USDC_CONTRACTS[1].address, address),
    readPositionsValue(address),
  ])

  const warnings: string[] = []

  const cashReadings = [
    { label: USDC_CONTRACTS[0].label, result: nativeUsdc },
    { label: USDC_CONTRACTS[1].label, result: bridgedUsdc },
  ]

  const readCash = cashReadings.filter((entry) => entry.result.balance !== null)

  for (const entry of cashReadings) {
    if (entry.result.balance === null) {
      warnings.push(`Saldo de ${entry.label} não foi lido: ${entry.result.error}.`)
    }
  }

  if (positions.error) {
    warnings.push(`Valor das posições não foi lido: ${positions.error}.`)
  }

  const cash = readCash.reduce((sum, entry) => sum + (entry.result.balance ?? 0), 0)
  const positionsValue = positions.balance ?? 0

  const balance: PolymarketAccountBalance = {
    address,
    cash: round(cash),
    positionsValue: round(positionsValue),
    total: round(cash + positionsValue),
    checkedAt: new Date().toISOString(),
    sources: {
      cash: readCash.length > 0,
      positions: positions.balance !== null,
    },
    warnings,
  }

  /**
   * Leitura totalmente falha não entra no cache.
   *
   * Guardar um zero vindo de erro por 30 segundos multiplicaria o efeito da falha
   * — a tela continuaria mostrando zero mesmo depois de a rede voltar.
   */
  if (balance.sources.cash || balance.sources.positions) {
    cache.set(address, { value: balance, expiresAt: Date.now() + CACHE_TTL_MS })
  }

  console.log(
    `[v0] Saldo Polymarket ${address.slice(0, 10)}…: caixa $${balance.cash.toFixed(2)}, ` +
      `posições $${balance.positionsValue.toFixed(2)}${warnings.length > 0 ? ` (${warnings.length} aviso(s))` : ''}`,
  )

  return balance
}

/** Descarta o cache de um endereço, para o botão de atualizar ser honesto. */
export function invalidatePolymarketBalance(walletAddress?: string): void {
  if (walletAddress) cache.delete(walletAddress.trim().toLowerCase())
  else cache.clear()
}
