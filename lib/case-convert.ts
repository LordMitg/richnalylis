/**
 * CONVERSÃO DE CONVENÇÃO DE NOMES
 *
 * O backend FastAPI responde em `snake_case` (padrão Python) enquanto o
 * frontend inteiro é escrito em `camelCase` (padrão TypeScript). Em vez de
 * espalhar `response.total_pn_l` pelas páginas, a conversão acontece em um
 * único ponto: aqui.
 */

/** `total_balance` -> `totalBalance` */
export function snakeToCamel(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase())
}

/** `totalBalance` -> `total_balance` */
export function camelToSnake(key: string): string {
  return key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`)
}

/**
 * Valores que NÃO devem ser percorridos recursivamente: convertê-los
 * corromperia o dado (uma `Date` viraria `{}`, um `File` perderia o conteúdo).
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false
  if (Array.isArray(value)) return false
  if (value instanceof Date) return false
  if (typeof File !== 'undefined' && value instanceof File) return false
  if (typeof Blob !== 'undefined' && value instanceof Blob) return false

  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function convertKeys<T>(value: unknown, transform: (key: string) => string): T {
  if (Array.isArray(value)) {
    return value.map((item) => convertKeys(item, transform)) as unknown as T
  }

  if (isPlainObject(value)) {
    const output: Record<string, unknown> = {}

    for (const [key, nested] of Object.entries(value)) {
      output[transform(key)] = convertKeys(nested, transform)
    }

    return output as T
  }

  return value as T
}

/**
 * Converte recursivamente todas as chaves de `snake_case` para `camelCase`.
 * Aplique na fronteira de entrada (resposta do backend).
 */
export function keysToCamel<T = unknown>(value: unknown): T {
  return convertKeys<T>(value, snakeToCamel)
}

/**
 * Converte recursivamente todas as chaves de `camelCase` para `snake_case`.
 * Aplique na fronteira de saída (corpo enviado ao backend).
 */
export function keysToSnake<T = unknown>(value: unknown): T {
  return convertKeys<T>(value, camelToSnake)
}
