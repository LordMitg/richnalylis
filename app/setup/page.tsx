'use client'

import { useState } from 'react'
import { Check, Copy, Eye, EyeOff, Loader, Lock, CheckCircle2, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'

export default function SetupPage() {
  const router = useRouter()
  const { refreshSession } = useAuth()
  const [currentStep, setCurrentStep] = useState<'initial' | 'complete'>('initial')
  const [masterPassword, setMasterPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [polymKey, setPolymKey] = useState('')
  const [polymSecret, setPolymSecret] = useState('')
  const [walletAddress, setWalletAddress] = useState('')
  const [polymMode, setPolymMode] = useState<'PAPER' | 'LIVE'>('PAPER')
  const [showMasterPassword, setShowMasterPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  // O código real vem do servidor no momento da criação do cofre.
  const [recoveryCode, setRecoveryCode] = useState('')
  const [copied, setCopied] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState<{ [key: string]: string }>({})

  const validateForm = () => {
    const newErrors: { [key: string]: string } = {}

    if (!masterPassword) {
      newErrors.masterPassword = 'Senha é obrigatória'
    } else if (masterPassword.length < 10) {
      newErrors.masterPassword = 'Mínimo de 10 caracteres com ao menos 3 tipos diferentes'
    } else {
      const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((re) =>
        re.test(masterPassword),
      ).length

      if (classes < 3) {
        newErrors.masterPassword = 'Use ao menos 3 tipos: minúscula, maiúscula, número, símbolo'
      }
    }

    if (masterPassword !== confirmPassword) {
      newErrors.confirmPassword = 'Senhas não correspondem'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  /**
   * Envia a senha ao servidor, que a deriva com scrypt e grava apenas o hash.
   * Nada de senha em texto puro no navegador.
   */
  const handleCreateVault = async () => {
    if (!validateForm()) return

    setIsSubmitting(true)
    setErrors({})

    try {
      const response = await fetch('/api/vault/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: masterPassword,
          confirmPassword,
          polymarketKey: polymKey,
          polymarketSecret: polymSecret,
          walletAddress,
          polymarketMode: polymMode,
        }),
      })

      const body = await response.json()

      if (!response.ok || !body.success) {
        setErrors({ form: body?.error?.message || 'Não foi possível criar o cofre.' })
        return
      }

      setRecoveryCode(body.data.recoveryCode)
      // Limpa a senha da memória do componente assim que o cofre é criado.
      setMasterPassword('')
      setConfirmPassword('')
      setPolymKey('')
      setPolymSecret('')
      setCurrentStep('complete')
    } catch (err) {
      console.log('[v0] Erro ao criar cofre:', (err as Error).message)
      setErrors({ form: 'Erro de conexão com o servidor do cofre.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyRecoveryCode = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  /**
   * O AuthProvider leu /api/vault/status quando o cofre ainda não existia, então
   * `vaultConfigured` está false em memória. Sem revalidar, a página de login
   * enxerga esse valor velho e devolve o usuário para cá. Por isso a sessão é
   * relida antes de navegar.
   */
  const handleGoToLogin = async () => {
    await refreshSession()
    router.replace('/login')
  }

  if (currentStep === 'initial') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-3xl">
          {/* Header do Modal */}
          <div className="bg-gradient-to-b from-slate-900 to-slate-950 border border-cyan-900/30 rounded-2xl p-8 shadow-2xl">
            {/* Header com Logo e Breadcrumb */}
            <div className="flex items-start justify-between mb-8">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-gradient-to-br from-cyan-500 via-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-lg">
                  <Lock className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h1 className="text-white font-bold text-2xl">Configuração Inicial</h1>
                  <p className="text-slate-400 text-xs uppercase tracking-widest">Passo Único • Criação do Cofre Criptografado</p>
                </div>
              </div>
            </div>

            {/* Descrição Premium */}
            <div className="bg-gradient-to-r from-slate-800/50 to-slate-800/20 border border-cyan-500/20 rounded-xl p-5 mb-8">
              <p className="text-slate-200 text-sm leading-relaxed">
                Este terminal <span className="font-semibold text-cyan-300">não guarda senhas em disco</span>. A senha que você escolher agora deriva a chave que oferta os segredos com <span className="font-mono text-cyan-300">AES-256 + scrypt</span>. Sem ela (ou sem o código de recuperação) o conteúdo do cofre é <span className="font-semibold text-emerald-300">matematicamente inacessível</span> — inclusive para quem tiver o arquivo em mãos.
              </p>
            </div>

            {/* Step 1: Senha Mestra */}
            <div className="mb-8 pb-8 border-b border-slate-800/50">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-500/50 flex items-center justify-center">
                    <span className="text-cyan-400 font-bold text-sm">1</span>
                  </div>
                  <h2 className="text-white font-bold text-base">Senha Mestra</h2>
                </div>
                <span className="text-emerald-400 text-xs uppercase px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-full font-semibold">
                  Obrigatório
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-4">
                {/* Senha */}
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    Senha
                  </label>
                  <div className="relative">
                    <Input
                      type={showMasterPassword ? 'text' : 'password'}
                      value={masterPassword}
                      onChange={(e) => {
                        setMasterPassword(e.target.value)
                        if (errors.masterPassword) setErrors((prev) => ({ ...prev, masterPassword: '' }))
                      }}
                      className="bg-slate-800/50 border border-slate-700/50 text-white h-11 pr-10 focus:border-cyan-500/50 focus:bg-slate-800/80 transition-all"
                      placeholder="Mínimo 10 caracteres"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMasterPassword(!showMasterPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
                    >
                      {showMasterPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.masterPassword && (
                    <p className="text-red-400 text-xs mt-2 flex items-center gap-1">
                      <AlertCircle size={14} /> {errors.masterPassword}
                    </p>
                  )}
                </div>

                {/* Confirmar Senha */}
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    Confirmar Senha
                  </label>
                  <div className="relative">
                    <Input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value)
                        if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: '' }))
                      }}
                      className="bg-slate-800/50 border border-slate-700/50 text-white h-11 pr-10 focus:border-cyan-500/50 focus:bg-slate-800/80 transition-all"
                      placeholder="Confirme a senha"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-red-400 text-xs mt-2 flex items-center gap-1">
                      <AlertCircle size={14} /> {errors.confirmPassword}
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-slate-800/30 border border-slate-700/50 rounded-lg p-3 text-slate-300 text-xs leading-relaxed">
                <p className="font-semibold text-slate-200 mb-1">Requisitos de segurança:</p>
                <p>Mínimo de 10 caracteres com ao menos 3 tipos diferentes (minúscula, maiúscula, número, símbolo). Não existe recuperação por e-mail — o único backup é o código exibido ao final.</p>
              </div>
            </div>

            {/* Step 2: Polymarket - Trading Real */}
            <div className="mb-8 pb-8 border-b border-slate-800/50">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-green-500/20 border border-green-500/50 flex items-center justify-center">
                    <span className="text-green-400 font-bold text-sm">2</span>
                  </div>
                  <h2 className="text-white font-bold text-base">Polymarket - Trading Real</h2>
                </div>
                <span className="text-slate-400 text-xs uppercase px-3 py-1 bg-slate-800/50 border border-slate-700/50 rounded-full font-semibold">
                  Opcional
                </span>
              </div>

              <p className="text-slate-400 text-xs mb-4 leading-relaxed">
                Configure as credenciais da Polymarket para habilitar trading em modo <span className="text-red-400 font-semibold">LIVE</span>. Deixe em branco para operar apenas em PAPER (simulação).
              </p>

              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    API Key da Polymarket
                  </label>
                  <Input
                    type="password"
                    value={polymKey}
                    onChange={(e) => setPolymKey(e.target.value)}
                    placeholder="Deixe vazio para desativar"
                    className="bg-slate-800/50 border border-slate-700/50 text-white h-11 focus:border-green-500/50 transition-all"
                  />
                </div>
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    API Secret da Polymarket
                  </label>
                  <Input
                    type="password"
                    value={polymSecret}
                    onChange={(e) => setPolymSecret(e.target.value)}
                    placeholder="Deixe vazio para desativar"
                    className="bg-slate-800/50 border border-slate-700/50 text-white h-11 focus:border-green-500/50 transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    Wallet Address (USDC)
                  </label>
                  <Input
                    type="text"
                    value={walletAddress}
                    onChange={(e) => setWalletAddress(e.target.value)}
                    placeholder="0x..."
                    className="bg-slate-800/50 border border-slate-700/50 text-white h-11 focus:border-green-500/50 transition-all"
                  />
                </div>
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    Modo Inicial
                  </label>
                  <select
                    value={polymMode}
                    onChange={(e) => setPolymMode(e.target.value as 'PAPER' | 'LIVE')}
                    className="w-full bg-slate-800/50 border border-slate-700/50 text-white h-11 px-3 rounded-lg focus:border-green-500/50 transition-all"
                  >
                    <option value="PAPER">PAPER - Simulação (recomendado)</option>
                    <option value="LIVE">LIVE - Trading Real (CUIDADO!)</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-800/30 border border-slate-700/50 rounded-lg p-3 text-slate-300 text-xs leading-relaxed">
                <p className="font-semibold text-slate-200 mb-1">Segurança:</p>
                <p>Suas credenciais são cifradas imediatamente com AES-256 + scrypt e nunca armazenadas em plain text. Não compartilhe suas API keys com ninguém.</p>
              </div>
            </div>

            {/* Step 3: Rede e Sessão */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-500/20 border border-blue-500/50 flex items-center justify-center">
                    <span className="text-blue-400 font-bold text-sm">3</span>
                  </div>
                  <h2 className="text-white font-bold text-base">Rede e Sessão</h2>
                </div>
                <span className="text-cyan-400 text-xs uppercase px-3 py-1 bg-cyan-500/10 border border-cyan-500/30 rounded-full font-semibold">
                  Padrão Seguro
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    Host de Escuta
                  </label>
                  <Input
                    type="text"
                    value="127.0.0.1"
                    readOnly
                    className="bg-slate-800/50 border border-slate-700/50 text-slate-400 h-11"
                  />
                </div>
                <div>
                  <label className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5">
                    Porta
                  </label>
                  <Input
                    type="text"
                    value="5000"
                    readOnly
                    className="bg-slate-800/50 border border-slate-700/50 text-slate-400 h-11"
                  />
                </div>
              </div>
            </div>

            {/* Erro geral do formulário */}
            {errors.form && (
              <div
                role="alert"
                className="mb-4 p-4 border border-red-500/30 bg-red-500/10 rounded-lg flex gap-3"
              >
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-red-200 text-sm">{errors.form}</p>
              </div>
            )}

            {/* Botão Principal */}
            <Button
              onClick={handleCreateVault}
              disabled={isSubmitting}
              className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:from-slate-700 disabled:to-slate-700 text-white font-bold text-base h-12 rounded-lg transition-all shadow-lg hover:shadow-cyan-500/30 disabled:shadow-none"
            >
              {isSubmitting ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader size={18} className="animate-spin" />
                  Criando cofre...
                </span>
              ) : (
                'Criar Cofre Criptografado'
              )}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // Tela de Sucesso
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="bg-gradient-to-b from-slate-900 to-slate-950 border border-cyan-900/30 rounded-2xl p-8 shadow-2xl">
          {/* Header com Animação */}
          <div className="flex items-center gap-4 mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-emerald-400 to-green-500 rounded-xl flex items-center justify-center shadow-lg animate-pulse">
              <CheckCircle2 className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-white font-bold text-3xl">Configuração Concluída!</h1>
              <p className="text-slate-400 text-xs uppercase tracking-widest">Código de Recuperação Offline</p>
            </div>
          </div>

          {/* Aviso Crítico */}
          <div className="border border-red-500/50 bg-red-500/10 rounded-xl p-5 mb-8 backdrop-blur-sm">
            <div className="flex gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-red-200 text-sm font-semibold mb-1">Salve este código AGORA</p>
                <p className="text-red-300/80 text-xs">Ele não será exibido novamente. Sem este código e sem a senha, o cofre é perdido para sempre.</p>
              </div>
            </div>
          </div>

          {/* Código com Decoração */}
          <div className="relative mb-8">
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 via-cyan-500/20 to-emerald-500/20 blur-xl rounded-xl"></div>
            <div className="relative bg-slate-950 border border-emerald-500/50 rounded-xl p-8 font-mono text-center">
              <p className="text-emerald-400 text-3xl font-bold tracking-[0.25em] break-all">
                {recoveryCode}
              </p>
              <button
                type="button"
                onClick={handleCopyRecoveryCode}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-sans font-semibold hover:bg-emerald-500/20 transition"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Código copiado' : 'Copiar código'}
              </button>
            </div>
          </div>

          {/* Checklist Importante */}
          <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-6 mb-8">
            <p className="text-slate-300 font-semibold text-sm mb-4">O que você precisa saber:</p>
            <ul className="space-y-3">
              <li className="flex gap-3 text-sm">
                <span className="text-emerald-400 font-bold">✓</span>
                <span className="text-slate-200">Este código <span className="font-semibold">destranca o cofre SEM a senha</span>. Trate com igual importância.</span>
              </li>
              <li className="flex gap-3 text-sm">
                <span className="text-emerald-400 font-bold">✓</span>
                <span className="text-slate-200">O servidor <span className="font-semibold">não armazena</span> o código, nem em hash. Se perder, desaparece.</span>
              </li>
              <li className="flex gap-3 text-sm">
                <span className="text-emerald-400 font-bold">✓</span>
                <span className="text-slate-200">Anote em papel ou num gestor de senhas. <span className="font-semibold">Nunca</span> deixe em arquivo de texto na máquina.</span>
              </li>
              <li className="flex gap-3 text-sm">
                <span className="text-emerald-400 font-bold">✓</span>
                <span className="text-slate-200">Gerar um novo código na aba Segurança <span className="font-semibold">invalida este imediatamente</span>.</span>
              </li>
            </ul>
          </div>

          {/* Botão Principal */}
          <Button
            onClick={handleGoToLogin}
            className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-base h-12 rounded-lg transition-all shadow-lg hover:shadow-cyan-500/30 mb-4"
          >
            Ir para o Terminal
          </Button>

          {/* Rodapé */}
          <p className="text-slate-500 text-xs text-center leading-relaxed">
            Garantiu que o código está salvo? Ele não aparecerá novamente. Próximo passo: entrar com sua senha.
          </p>
        </div>
      </div>
    </div>
  )
}
