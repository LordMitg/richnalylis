'use client'

/**
 * CONTEXTO DE AUTENTICAÇÃO — MODELO DE COFRE
 *
 * A sessão vive em um cookie httpOnly assinado (HMAC), emitido por
 * /api/vault/unlock. O JavaScript não tem acesso ao token, o que remove a
 * superfície de XSS que existia quando os tokens ficavam no localStorage.
 *
 * A senha mestra nunca é guardada no cliente: quem valida é o servidor,
 * comparando o hash scrypt gravado no cofre.
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react'

import type { AuthTokens, User } from './types'

export interface VaultConfig {
  polymarketMode: 'PAPER' | 'LIVE'
  walletAddress: string
  hasPolymarketCredentials: boolean
}

interface AuthContextType {
  user: User | null
  /** Mantido por compatibilidade. A sessão agora é um cookie httpOnly. */
  tokens: AuthTokens | null
  isAuthenticated: boolean
  isLoading: boolean
  /** null enquanto ainda não sabemos se o cofre existe. */
  vaultConfigured: boolean | null
  config: VaultConfig | null
  /** Aceita `login(senha)` ou `login(email, senha)` — o email é ignorado. */
  login: (emailOrPassword: string, maybePassword?: string) => Promise<void>
  /** Cria o cofre e devolve o código de recuperação (exibido uma única vez). */
  register: (email: string, password: string, name?: string) => Promise<string>
  logout: () => Promise<void>
  /**
   * Apaga o cofre e todo o estado local. Irreversível.
   * `confirm` precisa ser a frase exigida pelo servidor ("APAGAR COFRE").
   */
  resetVault: (confirm: string) => Promise<void>
  refreshSession: () => Promise<void>
  /** Alias legado de refreshSession. */
  refreshTokens: () => Promise<void>
  updateUser: (user: Partial<User>) => void
  setError: (error: string | null) => void
  error: string | null
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

interface ApiEnvelope<T> {
  success: boolean
  data?: T
  error?: { code: string; message: string; details?: Record<string, unknown> }
}

async function callVault<T>(
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; data?: T; message?: string }> {
  try {
    const response = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      // Necessário para o cookie httpOnly ir e voltar.
      credentials: 'same-origin',
      cache: 'no-store',
    })

    let body: ApiEnvelope<T> | null = null

    try {
      body = (await response.json()) as ApiEnvelope<T>
    } catch {
      body = null
    }

    if (!response.ok || !body?.success) {
      return { ok: false, message: body?.error?.message || `Erro ${response.status}` }
    }

    return { ok: true, data: body.data }
  } catch (err) {
    console.log('[v0] Falha de rede ao falar com o cofre:', (err as Error).message)
    return { ok: false, message: 'Não foi possível falar com o servidor do cofre.' }
  }
}

interface SessionData {
  user: User
  config: VaultConfig
  expiresAt: number
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [config, setConfig] = useState<VaultConfig | null>(null)
  const [vaultConfigured, setVaultConfigured] = useState<boolean | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Guarda o timer de renovação para poder limpá-lo no unmount.
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  /**
   * Consulta a sessão no servidor. É a única fonte de verdade — não há estado
   * de autenticação derivado do localStorage.
   */
  const refreshSession = useCallback(async () => {
    const status = await callVault<{ configured: boolean }>('/api/vault/status')
    setVaultConfigured(status.ok ? Boolean(status.data?.configured) : false)

    const session = await callVault<SessionData>('/api/vault/session')

    if (session.ok && session.data) {
      setUser(session.data.user)
      setConfig(session.data.config)
    } else {
      setUser(null)
      setConfig(null)
    }
  }, [])

  useEffect(() => {
    let active = true

    const initialize = async () => {
      await refreshSession()
      if (active) setIsLoading(false)
    }

    initialize()

    return () => {
      active = false
      if (refreshTimer.current) clearTimeout(refreshTimer.current)
    }
  }, [refreshSession])

  // Revalida a sessão periodicamente para refletir expiração no servidor.
  useEffect(() => {
    if (!user) return

    const interval = setInterval(() => {
      refreshSession()
    }, 5 * 60 * 1000)

    return () => clearInterval(interval)
  }, [user, refreshSession])

  const login = useCallback(
    async (emailOrPassword: string, maybePassword?: string) => {
      // Compatibilidade: chamadas antigas passam (email, senha).
      const password = maybePassword ?? emailOrPassword

      setIsLoading(true)
      setError(null)

      try {
        const result = await callVault<{ user: User; config: VaultConfig }>('/api/vault/unlock', {
          method: 'POST',
          body: JSON.stringify({ password }),
        })

        if (!result.ok || !result.data) {
          const message = result.message || 'Não foi possível destravar o cofre.'
          setError(message)
          throw new Error(message)
        }

        setUser(result.data.user)
        setConfig(result.data.config)
        setVaultConfigured(true)
      } finally {
        setIsLoading(false)
      }
    },
    [],
  )

  const register = useCallback(async (_email: string, password: string) => {
    setIsLoading(true)
    setError(null)

    try {
      const result = await callVault<{ recoveryCode: string }>('/api/vault/setup', {
        method: 'POST',
        body: JSON.stringify({ password, confirmPassword: password }),
      })

      if (!result.ok || !result.data) {
        const message = result.message || 'Não foi possível criar o cofre.'
        setError(message)
        throw new Error(message)
      }

      setVaultConfigured(true)
      return result.data.recoveryCode
    } finally {
      setIsLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    setIsLoading(true)

    try {
      await callVault('/api/vault/lock', { method: 'POST' })
    } finally {
      setUser(null)
      setConfig(null)
      setError(null)
      setIsLoading(false)
    }
  }, [])

  /**
   * Destrói o cofre no disco. Usado pela saída de emergência do login, para
   * quem perdeu a senha mestra E o código de recuperação.
   *
   * O estado local é zerado aqui mesmo (inclusive `vaultConfigured`), para que a
   * tela que chamou possa mandar o usuário direto ao `/setup` sem esperar um
   * novo `refreshSession`.
   */
  const resetVault = useCallback(async (confirm: string) => {
    setIsLoading(true)
    setError(null)

    try {
      const result = await callVault<{ removed: string[] }>('/api/vault/reset', {
        method: 'POST',
        body: JSON.stringify({ confirm }),
      })

      if (!result.ok) {
        const message = result.message || 'Não foi possível apagar o cofre.'
        setError(message)
        throw new Error(message)
      }

      setUser(null)
      setConfig(null)
      setVaultConfigured(false)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const updateUser = useCallback((userData: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...userData } : null))
  }, [])

  const value: AuthContextType = {
    user,
    tokens: null,
    isAuthenticated: !!user,
    isLoading,
    vaultConfigured,
    config,
    login,
    register,
    logout,
    resetVault,
    refreshSession,
    refreshTokens: refreshSession,
    updateUser,
    setError,
    error,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider')
  }

  return context
}
