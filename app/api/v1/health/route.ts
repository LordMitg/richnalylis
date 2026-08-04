import { NextResponse } from 'next/server'

import { callBackend, isBackendConfigured } from '@/lib/server/backend'
import { isVaultConfigured } from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Health check. Deliberadamente PÚBLICO (não exige sessão) para servir de
 * sonda de disponibilidade, mas sem revelar nada sensível: informa apenas se
 * o cofre existe, não quem é o usuário nem qualquer configuração.
 */
export async function GET() {
  const vaultReady = await isVaultConfigured()

  let backend: 'not_configured' | 'online' | 'offline' = 'not_configured'

  if (isBackendConfigured()) {
    const probe = await callBackend<unknown>('/api/v1/health')
    backend = probe.ok ? 'online' : 'offline'
  }

  return NextResponse.json({
    success: true,
    data: {
      status: 'ok',
      vaultConfigured: vaultReady,
      backend,
      // Sem backend, os preços vêm do simulador determinístico local.
      dataSource: backend === 'online' ? 'backend' : 'simulator',
      time: new Date().toISOString(),
    },
    timestamp: new Date().toISOString(),
  })
}
