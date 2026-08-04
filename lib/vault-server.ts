/**
 * COFRE CRIPTOGRAFADO — MÓDULO SERVER-ONLY
 *
 * Este arquivo NUNCA deve ser importado por um Client Component.
 * Ele concentra toda a criptografia do cofre:
 *   - Senha mestra e código de recuperação: scrypt + salt aleatório (nunca em texto puro)
 *   - Segredos da Polymarket: AES-256-GCM com chave derivada da senha mestra
 *   - Sessão: token HMAC-SHA256 assinado, entregue em cookie httpOnly
 */

import 'server-only'

import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

// ============================================================================
// LOCALIZAÇÃO DO COFRE
// ============================================================================

const VAULT_DIR = process.env.VAULT_DIR || path.join(process.cwd(), '.data')
const VAULT_FILE = path.join(VAULT_DIR, 'vault.json')

export const SESSION_COOKIE = 'rq_session'
export const SESSION_TTL_SECONDS = 60 * 60 * 8 // 8 horas

// ============================================================================
// PARÂMETROS DE DERIVAÇÃO (scrypt)
// ============================================================================

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 } as const

// ============================================================================
// TIPOS
// ============================================================================

export interface HashedSecret {
  salt: string
  hash: string
  N: number
  r: number
  p: number
  keylen: number
}

export interface EncryptedBlob {
  salt: string
  iv: string
  tag: string
  data: string
}

export interface VaultConfig {
  polymarketMode: 'PAPER' | 'LIVE'
  walletAddress: string
  hasPolymarketCredentials: boolean
  secrets: EncryptedBlob | null
}

export interface Vault {
  version: number
  createdAt: string
  updatedAt: string
  password: HashedSecret
  recovery: HashedSecret
  sessionSecret: string
  config: VaultConfig
}

export interface SessionPayload {
  sub: string
  iat: number
  exp: number
}

// ============================================================================
// PERSISTÊNCIA
// ============================================================================

export async function readVault(): Promise<Vault | null> {
  try {
    const raw = await fs.readFile(VAULT_FILE, 'utf8')
    return JSON.parse(raw) as Vault
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    if (code === 'ENOENT') return null
    console.log('[v0] Falha ao ler o cofre:', (error as Error).message)
    return null
  }
}

export async function writeVault(vault: Vault): Promise<void> {
  await fs.mkdir(VAULT_DIR, { recursive: true })
  // Escreve em arquivo temporário e renomeia, para não corromper o cofre
  // se o processo morrer no meio da escrita.
  const tmp = `${VAULT_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`
  await fs.writeFile(tmp, JSON.stringify(vault, null, 2), { mode: 0o600 })
  await fs.rename(tmp, VAULT_FILE)
}

export async function isVaultConfigured(): Promise<boolean> {
  return (await readVault()) !== null
}

/**
 * APAGA O COFRE E TODO O ESTADO LOCAL — operação irreversível.
 *
 * Existe para o caso "esqueci a senha e também perdi o código de recuperação".
 * Sem isso o terminal fica permanentemente inacessível: `/setup` recusa criar um
 * segundo cofre (409) e `/recuperar` exige o código que o usuário não tem mais.
 *
 * O que é removido:
 *   - `vault.json`  → hash da senha mestra, hash do código de recuperação,
 *                     segredo de sessão e as credenciais da Polymarket cifradas;
 *   - `trading.json`→ posições, trades, alertas e preferências;
 *   - `*.tmp`       → sobras de escrita atômica interrompida.
 *
 * Os arquivos são apagados um a um, com lista explícita, em vez de um
 * `rm -rf` no diretório: `VAULT_DIR` é configurável por variável de ambiente e
 * um valor errado (ou vazio) transformaria a remoção recursiva em estrago fora
 * do escopo. Diretórios que não sejam do cofre ficam intactos.
 */
export async function destroyVault(): Promise<{ removed: string[] }> {
  const removed: string[] = []

  const targets = new Set<string>([VAULT_FILE, path.join(VAULT_DIR, 'trading.json')])

  // Sobras de escrita atômica: vault.json.<hex>.tmp / trading.json.<hex>.tmp
  try {
    for (const entry of await fs.readdir(VAULT_DIR)) {
      if (entry.endsWith('.tmp')) targets.add(path.join(VAULT_DIR, entry))
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    // Diretório inexistente é sucesso: não há nada para apagar.
    if (code !== 'ENOENT') {
      console.log('[v0] Falha ao listar o diretório do cofre:', (error as Error).message)
    }
  }

  for (const file of targets) {
    try {
      await fs.unlink(file)
      removed.push(path.basename(file))
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code
      if (code === 'ENOENT') continue
      // Um arquivo travado (antivírus no Windows, por exemplo) não pode passar
      // em silêncio: o cofre continuaria existindo e o usuário seguiria preso.
      throw error
    }
  }

  return { removed }
}

// ============================================================================
// HASH DE SEGREDOS (senha mestra / código de recuperação)
// ============================================================================

function scryptAsync(secret: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      secret.normalize('NFKC'),
      salt,
      keylen,
      { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p },
      (err, derived) => (err ? reject(err) : resolve(derived)),
    )
  })
}

export async function hashSecret(secret: string): Promise<HashedSecret> {
  const salt = crypto.randomBytes(32)
  const derived = await scryptAsync(secret, salt, SCRYPT.keylen)

  return {
    salt: salt.toString('hex'),
    hash: derived.toString('hex'),
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
    keylen: SCRYPT.keylen,
  }
}

export async function verifySecret(secret: string, stored: HashedSecret): Promise<boolean> {
  try {
    const salt = Buffer.from(stored.salt, 'hex')
    const expected = Buffer.from(stored.hash, 'hex')

    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(
        secret.normalize('NFKC'),
        salt,
        stored.keylen,
        { N: stored.N, r: stored.r, p: stored.p },
        (err, out) => (err ? reject(err) : resolve(out)),
      )
    })

    if (derived.length !== expected.length) return false
    // Comparação em tempo constante evita ataque de timing.
    return crypto.timingSafeEqual(derived, expected)
  } catch (error) {
    console.log('[v0] Falha ao verificar segredo:', (error as Error).message)
    return false
  }
}

// ============================================================================
// CÓDIGO DE RECUPERAÇÃO
// ============================================================================

// Alfabeto sem caracteres ambíguos (sem I, L, O, U, 0, 1) para transcrição em papel.
const RECOVERY_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'

export function generateRecoveryCode(): string {
  const groups: string[] = []

  for (let g = 0; g < 5; g++) {
    let group = ''
    // randomInt é criptograficamente seguro e sem viés de módulo.
    for (let c = 0; c < 5; c++) {
      group += RECOVERY_ALPHABET[crypto.randomInt(0, RECOVERY_ALPHABET.length)]
    }
    groups.push(group)
  }

  return groups.join('-')
}

export function normalizeRecoveryCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
}

// ============================================================================
// CRIPTOGRAFIA DOS SEGREDOS (AES-256-GCM)
// ============================================================================

export async function encryptSecrets(
  password: string,
  payload: Record<string, unknown>,
): Promise<EncryptedBlob> {
  const salt = crypto.randomBytes(32)
  const key = await scryptAsync(password, salt, 32)
  const iv = crypto.randomBytes(12)

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])

  return {
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag: cipher.getAuthTag().toString('hex'),
    data: data.toString('hex'),
  }
}

export async function decryptSecrets(
  password: string,
  blob: EncryptedBlob,
): Promise<Record<string, unknown> | null> {
  try {
    const key = await scryptAsync(password, Buffer.from(blob.salt, 'hex'), 32)
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(blob.iv, 'hex'))
    decipher.setAuthTag(Buffer.from(blob.tag, 'hex'))

    const out = Buffer.concat([
      decipher.update(Buffer.from(blob.data, 'hex')),
      decipher.final(),
    ])

    return JSON.parse(out.toString('utf8')) as Record<string, unknown>
  } catch (error) {
    console.log('[v0] Falha ao decifrar segredos:', (error as Error).message)
    return null
  }
}

// ============================================================================
// SESSÃO ASSINADA (HMAC-SHA256)
// ============================================================================

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function fromBase64url(input: string): Buffer {
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}

function sign(payload: string, secret: string): string {
  return base64url(crypto.createHmac('sha256', Buffer.from(secret, 'hex')).update(payload).digest())
}

export function createSessionToken(sessionSecret: string, subject = 'vault'): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: SessionPayload = { sub: subject, iat: now, exp: now + SESSION_TTL_SECONDS }
  const encoded = base64url(JSON.stringify(payload))

  return `${encoded}.${sign(encoded, sessionSecret)}`
}

export function verifySessionToken(
  token: string | undefined,
  sessionSecret: string,
): SessionPayload | null {
  if (!token) return null

  const [encoded, signature] = token.split('.')
  if (!encoded || !signature) return null

  const expected = sign(encoded, sessionSecret)
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null

  try {
    const payload = JSON.parse(fromBase64url(encoded).toString('utf8')) as SessionPayload
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null
    return payload
  } catch {
    return null
  }
}

/** Lê o cofre e valida o token de sessão em uma só chamada. */
export async function getSession(token: string | undefined): Promise<SessionPayload | null> {
  const vault = await readVault()
  if (!vault) return null
  return verifySessionToken(token, vault.sessionSecret)
}

// ============================================================================
// ATRIBUTOS DO COOKIE DE SESSÃO
// ============================================================================

/**
 * Descobre se a requisição chegou por HTTPS.
 *
 * `x-forwarded-proto` é o que vale atrás de proxy (é o caso de qualquer deploy e
 * também do runtime de preview). O protocolo da própria URL é o fallback para
 * quando o servidor é acessado direto, sem proxy na frente.
 */
function isSecureRequest(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')

  if (forwarded) {
    // O header pode vir encadeado ("https,http"); o primeiro salto é o do cliente.
    return forwarded.split(',')[0].trim() === 'https'
  }

  try {
    return new URL(request.url).protocol === 'https:'
  } catch {
    return false
  }
}

export interface SessionCookieAttributes {
  httpOnly: true
  sameSite: 'lax' | 'none'
  secure: boolean
  path: '/'
}

/**
 * Atributos do cookie de sessão, decididos pelo protocolo da requisição.
 *
 * ── Por que `sameSite` não pode ser fixo em 'lax' ──────────────────────────
 *
 * Este era o motivo real de "digito a senha certa e continuo no login".
 *
 * Com `SameSite=Lax` o cookie só é enviado em requisições que o navegador
 * classifica como same-site. Quando o terminal é aberto **dentro de um iframe de
 * outro domínio** — exatamente o caso do preview, servido em `vusercontent.net`
 * e embutido em `v0.app` — todas as requisições do documento passam a ser
 * cross-site. O resultado é perverso justamente porque nada parece falhar:
 *
 *   1. `POST /api/vault/unlock` responde 200 e a senha é aceita;
 *   2. o `Set-Cookie` é até armazenado;
 *   3. a navegação seguinte para `/dashboard` sai **sem** o cookie;
 *   4. o guarda de rotas conclui "não tem sessão" e devolve para `/login`.
 *
 * Nenhum erro é exibido — a senha estava certa e o servidor concordou. Do lado
 * de fora, o sintoma é a tela de login se repintando.
 *
 * `SameSite=None` é o único valor que permite o cookie viajar em contexto de
 * terceiros, e o navegador exige `Secure` junto com ele. Por isso os dois andam
 * em par, e por isso a decisão precisa ser tomada por requisição.
 *
 * ── Por que não usar NODE_ENV ─────────────────────────────────────────────
 *
 * `secure: process.env.NODE_ENV === 'production'` errava nas duas pontas. Este
 * terminal foi feito para rodar local (o próprio setup mostra `127.0.0.1:5000`),
 * então um `pnpm build && pnpm start` em `http://` marcava o cookie como Secure
 * numa conexão que não é — e o navegador descarta. Ao mesmo tempo, um preview em
 * HTTPS rodando com NODE_ENV de desenvolvimento ficava SEM Secure, o que impede
 * `SameSite=None`. O protocolo real da requisição responde certo aos dois casos.
 */
export function sessionCookieAttributes(request: Request): SessionCookieAttributes {
  const https = isSecureRequest(request)

  return {
    // httpOnly impede que JavaScript (e portanto um XSS) leia a sessão.
    httpOnly: true,
    /**
     * Em HTTP local, `None` seria simplesmente ignorado (falta o Secure), e
     * `Lax` é o valor mais restrito que funciona ali — não há iframe cross-site
     * num terminal aberto em 127.0.0.1.
     */
    sameSite: https ? 'none' : 'lax',
    secure: https,
    path: '/',
  }
}

// ============================================================================
// VALIDAÇÃO DE SENHA
// ============================================================================

export function validateMasterPassword(password: string): string | null {
  if (password.length < 10) {
    return 'A senha precisa ter no mínimo 10 caracteres.'
  }

  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((re) => re.test(password)).length

  if (classes < 3) {
    return 'Use ao menos 3 tipos diferentes: minúscula, maiúscula, número e símbolo.'
  }

  return null
}

// ============================================================================
// CRIAÇÃO DO COFRE
// ============================================================================

export interface CreateVaultInput {
  password: string
  polymarketKey?: string
  polymarketSecret?: string
  walletAddress?: string
  polymarketMode?: 'PAPER' | 'LIVE'
}

export async function createVault(
  input: CreateVaultInput,
): Promise<{ vault: Vault; recoveryCode: string }> {
  const recoveryCode = generateRecoveryCode()

  const hasCredentials = Boolean(input.polymarketKey && input.polymarketSecret)

  const [password, recovery] = await Promise.all([
    hashSecret(input.password),
    hashSecret(normalizeRecoveryCode(recoveryCode)),
  ])

  const secrets = hasCredentials
    ? await encryptSecrets(input.password, {
        polymarketKey: input.polymarketKey,
        polymarketSecret: input.polymarketSecret,
      })
    : null

  const now = new Date().toISOString()

  const vault: Vault = {
    version: 1,
    createdAt: now,
    updatedAt: now,
    password,
    recovery,
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    config: {
      polymarketMode: input.polymarketMode === 'LIVE' ? 'LIVE' : 'PAPER',
      walletAddress: input.walletAddress?.trim() || '',
      hasPolymarketCredentials: hasCredentials,
      secrets,
    },
  }

  await writeVault(vault)

  return { vault, recoveryCode }
}
