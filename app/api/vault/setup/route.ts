import { NextResponse } from 'next/server'

import { createVault, isVaultConfigured, validateMasterPassword } from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface SetupBody {
  password?: string
  confirmPassword?: string
  polymarketKey?: string
  polymarketSecret?: string
  walletAddress?: string
  polymarketMode?: string
}

/**
 * Cria o cofre. A senha é derivada com scrypt (nunca armazenada em texto puro)
 * e o código de recuperação é devolvido UMA única vez — só o hash fica no disco.
 */
export async function POST(request: Request) {
  let body: SetupBody

  try {
    body = (await request.json()) as SetupBody
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Corpo da requisição inválido.' } },
      { status: 400 },
    )
  }

  const password = body.password ?? ''
  const confirmPassword = body.confirmPassword ?? ''

  if (await isVaultConfigured()) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'Já existe um cofre configurado. Use o código de recuperação para redefinir a senha.',
        },
      },
      { status: 409 },
    )
  }

  const passwordError = validateMasterPassword(password)
  if (passwordError) {
    return NextResponse.json(
      {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: passwordError, details: { field: 'password' } },
      },
      { status: 422 },
    )
  }

  if (password !== confirmPassword) {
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

  try {
    const { recoveryCode } = await createVault({
      password,
      polymarketKey: body.polymarketKey?.trim() || undefined,
      polymarketSecret: body.polymarketSecret?.trim() || undefined,
      walletAddress: body.walletAddress,
      polymarketMode: body.polymarketMode === 'LIVE' ? 'LIVE' : 'PAPER',
    })

    // O código só existe nesta resposta. Depois disso, apenas o hash permanece.
    return NextResponse.json({ success: true, data: { recoveryCode } }, { status: 201 })
  } catch (error) {
    console.log('[v0] Falha ao criar o cofre:', (error as Error).message)

    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Não foi possível criar o cofre.' } },
      { status: 500 },
    )
  }
}
