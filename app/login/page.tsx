'use client'

import { useEffect, useState } from 'react'
import { Eye, EyeOff, Lock, AlertCircle, Loader, Trash2, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'

/** Frase exigida pela rota /api/vault/reset. Precisa bater exatamente. */
const RESET_CONFIRMATION = 'APAGAR COFRE'

export default function LoginPage() {
  const router = useRouter()
  const { login, resetVault, vaultConfigured } = useAuth()
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // Saída de emergência: apagar o cofre e recomeçar do zero.
  const [showReset, setShowReset] = useState(false)
  const [resetConfirm, setResetConfirm] = useState('')
  const [resetError, setResetError] = useState('')
  const [isResetting, setIsResetting] = useState(false)

  // Sem cofre criado não há o que destravar: manda para o setup.
  useEffect(() => {
    if (vaultConfigured === false) {
      router.replace('/setup')
    }
  }, [vaultConfigured, router])

  /**
   * A senha vai para o servidor, que compara com o hash scrypt do cofre.
   * Não existe mais validação no cliente nem fallback que libere o dashboard.
   */
  const handleLogin = async () => {
    setError('')

    if (!password) {
      setError('Senha é obrigatória')
      return
    }

    setIsLoading(true)

    try {
      await login(password)

      // Lido de window em vez de useSearchParams: só é preciso no clique, e
      // useSearchParams forçaria a página inteira a ter fronteira de Suspense.
      const next = new URLSearchParams(window.location.search).get('next')
      // Só aceita caminho interno, para não virar redirect aberto.
      const destination = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'

      /**
       * Navegação de página inteira, e não `router.replace`.
       *
       * O destino está atrás do guarda de rotas, que roda no servidor e decide
       * pelo cookie de sessão. Com a navegação do App Router, duas coisas podem
       * fazer o usuário voltar para esta tela mesmo com a senha correta: o
       * resultado do redirecionamento anterior (`/dashboard` → `/login`, de
       * quando ainda não havia sessão) já estar no cache do roteador, e o
       * documento continuar rodando com o estado de antes do destravamento.
       *
       * `location.replace` reconstrói o documento: o guarda reavalia do zero, já
       * com o cookie, e — como é `replace` e não `assign` — o login não fica no
       * histórico para o botão "voltar" cair nele.
       */
      window.location.replace(destination)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autenticar. Tente novamente.')
      setPassword('')

      /**
       * O estado de carregamento é desfeito só aqui, no erro.
       *
       * Num `finally` ele também rodaria no caminho de sucesso — e como
       * `location.replace` leva um instante para trocar o documento, o botão
       * voltaria a "Destravar Cofre" e piscaria clicável enquanto a navegação
       * acontece, convidando a um segundo envio.
       */
      setIsLoading(false)
    }
  }

  /**
   * Apaga o cofre e todo o estado local, e leva de volta ao setup.
   *
   * Usa `location.replace` pelo mesmo motivo do login: o cookie de sessão acabou
   * de ser invalidado no servidor, e só um documento novo faz o guarda de rotas
   * reavaliar sem cache. `replace` também tira o login do histórico, para o
   * botão "voltar" não cair numa tela que agora aponta para um cofre inexistente.
   */
  const handleReset = async () => {
    setResetError('')

    if (resetConfirm.trim().toUpperCase() !== RESET_CONFIRMATION) {
      setResetError(`Digite exatamente "${RESET_CONFIRMATION}" para confirmar.`)
      return
    }

    setIsResetting(true)

    try {
      await resetVault(RESET_CONFIRMATION)
      window.location.replace('/setup')
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Não foi possível apagar o cofre.')
      setIsResetting(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // isComposing/229 evita submeter enquanto um IME está compondo texto.
    if (
      e.key === 'Enter' &&
      !e.nativeEvent.isComposing &&
      (e.nativeEvent as KeyboardEvent).keyCode !== 229 &&
      !isLoading
    ) {
      handleLogin()
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-4 overflow-hidden">
      {/* Efeitos de fundo */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-1/2 -right-1/2 w-full h-full bg-gradient-to-br from-cyan-500/10 via-transparent to-transparent rounded-full blur-3xl"></div>
        <div className="absolute -bottom-1/2 -left-1/2 w-full h-full bg-gradient-to-tr from-blue-500/10 via-transparent to-transparent rounded-full blur-3xl"></div>
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Branding Section */}
        <div className="text-center mb-12">
          <div className="flex justify-center mb-6">
            <div className="w-20 h-20 bg-gradient-to-br from-cyan-500 via-blue-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-2xl relative">
              <Lock className="w-10 h-10 text-white" />
              <div className="absolute inset-0 rounded-2xl bg-white/20 opacity-0 hover:opacity-100 transition-opacity"></div>
            </div>
          </div>
          
          <h1 className="text-white font-bold text-4xl mb-2">Richnalysis</h1>
          <p className="text-slate-400 text-base font-semibold">Quant Terminal</p>
          <p className="text-slate-500 text-xs uppercase tracking-widest">Enterprise Grade Trading Platform</p>
          
          <div className="flex items-center justify-center gap-2 mt-4">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            <span className="text-green-400 text-xs font-semibold">Sistema Online</span>
          </div>
        </div>

        {/* Login Card */}
        <div className="bg-gradient-to-b from-slate-900/80 to-slate-950/80 border border-cyan-900/30 backdrop-blur-xl rounded-2xl p-8 shadow-2xl">
          
          {/* Erro de Autenticação */}
          {error && (
            <div className="mb-6 p-4 border border-red-500/30 bg-red-500/10 rounded-lg backdrop-blur-sm">
              <div className="flex gap-3">
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-200 text-sm font-semibold">Autenticação Falhou</p>
                  <p className="text-red-300/80 text-xs mt-1">{error}</p>
                </div>
              </div>
            </div>
          )}

          {/* Form */}
          <div className="space-y-5">
            
            {/* Identificador */}
            <div>
              <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-3">
                Identificador
              </label>
              <div className="relative">
                <Input
                  type="text"
                  value="Cofre Principal"
                  readOnly
                  className="bg-slate-800/50 border border-slate-700/50 text-slate-300 h-11 pl-4 pr-12 rounded-lg"
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  <Lock className="w-5 h-5 text-slate-500" />
                </div>
              </div>
              <p className="text-slate-500 text-xs mt-2">Cofre criptografado no seu dispositivo</p>
            </div>

            {/* Divisor */}
            <div className="relative py-2">
              <div className="absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-transparent via-slate-700/50 to-transparent"></div>
            </div>

            {/* Campo de Senha */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold">
                  Senha Mestra
                </label>
                <button 
                  type="button"
                  onClick={() => router.push('/recuperar')}
                  className="text-cyan-400 hover:text-cyan-300 text-xs font-semibold transition"
                >
                  Usar Código de Recuperação?
                </button>
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError('')
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="••••••••••"
                  className="bg-slate-800/50 border border-slate-700/50 text-white h-11 pr-11 pl-4 rounded-lg focus:border-cyan-500/50 focus:bg-slate-800/80 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {/* Botão de Destravar */}
            <Button
              onClick={handleLogin}
              disabled={isLoading || isResetting || !password}
              className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:from-slate-700 disabled:to-slate-700 text-white font-bold text-base h-12 rounded-lg transition-all shadow-lg hover:shadow-cyan-500/30 disabled:shadow-none mt-2"
            >
              {isLoading ? (
                <div className="flex items-center justify-center gap-2">
                  <Loader size={18} className="animate-spin" />
                  <span>Destravando Cofre...</span>
                </div>
              ) : (
                'Destravar Cofre'
              )}
            </Button>

            {/* Saída de emergência: apagar o cofre e começar do zero */}
            <div className="pt-4 border-t border-slate-800/50">
              {!showReset ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowReset(true)
                    setResetError('')
                    setResetConfirm('')
                  }}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-900/40 bg-red-950/20 py-2.5 text-xs font-semibold text-red-300 transition hover:border-red-800/60 hover:bg-red-950/40 hover:text-red-200 disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  Apagar cofre e começar do zero
                </button>
              ) : (
                <div className="rounded-lg border border-red-900/40 bg-red-950/20 p-4">
                  <div className="flex gap-3">
                    <ShieldAlert className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-red-200">Isso não tem volta</p>
                      <p className="mt-1 text-xs leading-relaxed text-red-300/80">
                        Serão apagados a senha mestra, o código de recuperação, as credenciais da
                        Polymarket e todo o histórico local (posições, trades, alertas e
                        preferências). Só faça isso se perdeu o acesso de vez.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <label
                      htmlFor="reset-confirm"
                      className="mb-2 block text-xs font-semibold uppercase tracking-wider text-red-300/90"
                    >
                      Digite {RESET_CONFIRMATION} para confirmar
                    </label>
                    <Input
                      id="reset-confirm"
                      type="text"
                      autoComplete="off"
                      value={resetConfirm}
                      onChange={(e) => {
                        setResetConfirm(e.target.value)
                        if (resetError) setResetError('')
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.key === 'Enter' &&
                          !e.nativeEvent.isComposing &&
                          (e.nativeEvent as unknown as KeyboardEvent).keyCode !== 229 &&
                          !isResetting
                        ) {
                          handleReset()
                        }
                      }}
                      placeholder={RESET_CONFIRMATION}
                      className="h-11 rounded-lg border border-red-900/50 bg-slate-900/70 pl-4 text-white transition-all focus:border-red-500/60"
                    />
                  </div>

                  {resetError && (
                    <p className="mt-3 flex items-start gap-2 text-xs text-red-300">
                      <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                      <span>{resetError}</span>
                    </p>
                  )}

                  <div className="mt-4 flex gap-3">
                    <Button
                      type="button"
                      onClick={() => {
                        setShowReset(false)
                        setResetConfirm('')
                        setResetError('')
                      }}
                      disabled={isResetting}
                      className="h-10 flex-1 rounded-lg border border-slate-700/60 bg-slate-800/60 text-sm font-semibold text-slate-300 hover:bg-slate-800"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      onClick={handleReset}
                      disabled={isResetting || resetConfirm.trim().toUpperCase() !== RESET_CONFIRMATION}
                      className="h-10 flex-1 rounded-lg bg-red-600 text-sm font-bold text-white transition-all hover:bg-red-500 disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      {isResetting ? (
                        <span className="flex items-center justify-center gap-2">
                          <Loader size={16} className="animate-spin" />
                          Apagando...
                        </span>
                      ) : (
                        'Apagar cofre'
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="pt-4 border-t border-slate-800/50">
              <p className="text-slate-500 text-xs leading-relaxed">
                <span className="font-semibold text-slate-400">Enterprise Grade Platform</span><br/>
                Richnalysis • Trading Quantitativo • Seguro • Privado
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Badge */}
        <div className="text-center mt-8">
          <p className="text-slate-600 text-xs">
            © 2026 Richnalysis. Todos os direitos reservados.
          </p>
        </div>
      </div>
    </div>
  )
}
