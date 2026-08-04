'use client'

import { useState } from 'react'
import { AlertCircle, Check, CheckCircle2, Copy, Eye, EyeOff, KeyRound, Loader } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export default function RecoverPage() {
  const router = useRouter()
  const [recoveryCode, setRecoveryCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [newRecoveryCode, setNewRecoveryCode] = useState('')
  const [credentialsCleared, setCredentialsCleared] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleRecover = async () => {
    setError('')

    if (!recoveryCode.trim()) {
      setError('Informe o código de recuperação.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('As senhas não correspondem.')
      return
    }

    setIsLoading(true)

    try {
      const response = await fetch('/api/vault/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryCode, newPassword, confirmPassword }),
      })

      const body = await response.json()

      if (!response.ok || !body.success) {
        setError(body?.error?.message || 'Não foi possível redefinir a senha.')
        return
      }

      setNewRecoveryCode(body.data.recoveryCode)
      setCredentialsCleared(Boolean(body.data.credentialsCleared))
      setRecoveryCode('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      console.log('[v0] Erro ao recuperar cofre:', (err as Error).message)
      setError('Erro de conexão com o servidor do cofre.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(newRecoveryCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (
      e.key === 'Enter' &&
      !e.nativeEvent.isComposing &&
      (e.nativeEvent as KeyboardEvent).keyCode !== 229 &&
      !isLoading
    ) {
      handleRecover()
    }
  }

  // Tela de sucesso: mostra o novo código, que substitui o anterior.
  if (newRecoveryCode) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-xl bg-gradient-to-b from-slate-900 to-slate-950 border border-cyan-900/30 rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-14 h-14 bg-gradient-to-br from-emerald-400 to-green-500 rounded-xl flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-white font-bold text-2xl">Senha redefinida</h1>
              <p className="text-slate-400 text-xs uppercase tracking-widest">Novo código de recuperação</p>
            </div>
          </div>

          <div className="border border-red-500/50 bg-red-500/10 rounded-xl p-4 mb-6 flex gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-red-200 text-sm leading-relaxed">
              O código anterior foi invalidado e todas as sessões abertas foram encerradas. Salve o
              novo código agora — ele não será exibido novamente.
            </p>
          </div>

          <div className="bg-slate-950 border border-emerald-500/50 rounded-xl p-6 text-center mb-6">
            <p className="text-emerald-400 text-2xl font-mono font-bold tracking-[0.2em] break-all">
              {newRecoveryCode}
            </p>
            <button
              type="button"
              onClick={handleCopy}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 transition"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Código copiado' : 'Copiar código'}
            </button>
          </div>

          {credentialsCleared && (
            <p className="text-amber-300/90 text-xs leading-relaxed mb-6">
              As credenciais da Polymarket estavam cifradas com a senha antiga e foram removidas.
              Reinforme-as em Configurações para voltar a operar em modo LIVE.
            </p>
          )}

          <Button
            onClick={() => router.replace('/login')}
            className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold h-12 rounded-lg"
          >
            Ir para o Login
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-gradient-to-b from-slate-900 to-slate-950 border border-cyan-900/30 rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-14 h-14 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl flex items-center justify-center">
            <KeyRound className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-white font-bold text-2xl">Recuperar Cofre</h1>
            <p className="text-slate-400 text-xs uppercase tracking-widest">Código offline</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-6 p-4 border border-red-500/30 bg-red-500/10 rounded-lg flex gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-red-200 text-sm">{error}</p>
          </div>
        )}

        <div className="flex flex-col gap-5">
          <div>
            <label
              htmlFor="recovery-code"
              className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5"
            >
              Código de Recuperação
            </label>
            <Input
              id="recovery-code"
              type="text"
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
              autoComplete="off"
              className="bg-slate-800/50 border border-slate-700/50 text-white h-11 font-mono tracking-wider"
            />
          </div>

          <div>
            <label
              htmlFor="new-password"
              className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5"
            >
              Nova Senha Mestra
            </label>
            <div className="relative">
              <Input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Mínimo 10 caracteres"
                className="bg-slate-800/50 border border-slate-700/50 text-white h-11 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="text-slate-300 text-xs uppercase tracking-wider font-semibold block mb-2.5"
            >
              Confirmar Nova Senha
            </label>
            <Input
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Repita a nova senha"
              className="bg-slate-800/50 border border-slate-700/50 text-white h-11"
            />
          </div>

          <Button
            onClick={handleRecover}
            disabled={isLoading || !recoveryCode || !newPassword}
            className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:from-slate-700 disabled:to-slate-700 text-white font-bold h-12 rounded-lg"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader size={18} className="animate-spin" />
                Redefinindo...
              </span>
            ) : (
              'Redefinir Senha'
            )}
          </Button>

          <button
            type="button"
            onClick={() => router.push('/login')}
            className="text-cyan-400 hover:text-cyan-300 text-xs font-semibold transition"
          >
            Voltar para o login
          </button>
        </div>
      </div>
    </main>
  )
}
