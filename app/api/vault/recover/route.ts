import crypto from 'node:crypto'

import { NextResponse } from 'next/server'

import {
  generateRecoveryCode,
  hashSecret,
  normalizeRecoveryCode,
  readVault,
  validateMasterPassword,
  verifySecret,
  writeVault,
} from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RecoverBody {
  recoveryCode?: string
  newPassword?: string
  confirmPassword?: string
}

/**
 * Redefine a senha mestra usando o código de recuperação.
 * Gera um novo código e invalida o anterior, além de rotacionar o segredo de
 * sessão — o que derruba todas as sessões abertas.
 */
export async function POST(request: Request) {
  let body: RecoverBody

  try {
    body = (await request.json()) as RecoverBody
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Corpo da requisição inválido.' } },
      { status: 400 },
    )
  }

  const recoveryCode = normalizeRecoveryCode(body.recoveryCode ?? '')
  const newPassword = body.newPassword ?? ''
  const confirmPassword = body.confirmPassword ?? ''

  const vault = await readVault()

  if (!vault) {
    return NextResponse.json(
      {
        success: false,
        error: { code: 'NOT_FOUND', message: 'Nenhum cofre foi configurado. Faça o setup primeiro.' },
      },
      { status: 404 },
    )
  }

  const passwordError = validateMasterPassword(newPassword)
  if (passwordError) {
    return NextResponse.json(
      {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: passwordError, details: { field: 'newPassword' } },
      },
      { status: 422 },
    )
  }

  if (newPassword !== confirmPassword) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'As senhas não correspondem.',
          details: { field: 'confirmPassword' },
        },
      },
      { status: 422 },
    )
  }

  const valid = await verifySecret(recoveryCode, vault.recovery)

  if (!valid) {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Código de recuperação inválido.' } },
      { status: 401 },
    )
  }

  const nextRecoveryCode = generateRecoveryCode()

  const [password, recovery] = await Promise.all([
    hashSecret(newPassword),
    hashSecret(normalizeRecoveryCode(nextRecoveryCode)),
  ])

  await writeVault({
    ...vault,
    password,
    recovery,
    // Rotacionar o segredo invalida qualquer cookie de sessão emitido antes.
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    updatedAt: new Date().toISOString(),
    config: {
      ...vault.config,
      // Os segredos antigos foram cifrados com a senha anterior e não podem
      // mais ser abertos; é preciso reinformá-los em Configurações.
      secrets: null,
      hasPolymarketCredentials: false,
    },
  })

  return NextResponse.json({
    success: true,
    data: {
      recoveryCode: nextRecoveryCode,
      credentialsCleared: vault.config.hasPolymarketCredentials,
    },
  })
}
