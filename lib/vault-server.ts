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
