'use client';

import React, { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTelegram, type TelegramNotificationSettings } from '@/hooks/useTelegram';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-3xl font-bold text-slate-900">Configurações</h1>
          <p className="text-slate-600 mt-1">Gerencie suas preferências e integrações</p>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-8">
          {/* User Profile */}
          <Card>
            <CardHeader>
              <CardTitle>Perfil</CardTitle>
              <CardDescription>Informações da sua conta</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700">Nome</label>
                <p className="mt-1 text-slate-900 font-medium">{user?.name}</p>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">Email</label>
                <p className="mt-1 text-slate-900 font-medium">{user?.email}</p>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">ID de Usuário</label>
                <p className="mt-1 text-slate-900 font-mono text-xs">{user?.id}</p>
              </div>

              <div className="pt-4">
                <button
                  disabled
                  className="px-4 py-2 bg-slate-200 text-slate-500 rounded-md text-sm font-medium cursor-not-allowed"
                >
                  Editar Perfil (Em Breve)
                </button>
              </div>
            </CardContent>
          </Card>

          {/* Telegram Integration */}
          <TelegramCard />

          {/* Preferences */}
          <Card>
            <CardHeader>
              <CardTitle>Preferências</CardTitle>
              <CardDescription>Customize sua experiência</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700">Tema</label>
                <select disabled className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm opacity-50 cursor-not-allowed">
                  <option>Claro</option>
                  <option>Escuro</option>
                  <option>Automático</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">Moeda Padrão</label>
                <select disabled className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm opacity-50 cursor-not-allowed">
                  <option>USD</option>
                  <option>BRL</option>
                  <option>EUR</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">Timezone</label>
                <select disabled className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm opacity-50 cursor-not-allowed">
                  <option>America/Sao_Paulo</option>
                  <option>America/New_York</option>
                  <option>Europe/London</option>
                </select>
              </div>

              <button
                disabled
                className="w-full px-4 py-2 bg-slate-200 text-slate-500 rounded-md text-sm font-medium cursor-not-allowed"
              >
                Salvar Preferências (Em Breve)
              </button>
            </CardContent>
          </Card>

          {/* Security */}
          <Card>
            <CardHeader>
              <CardTitle>Segurança</CardTitle>
              <CardDescription>Proteja sua conta</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <button
                disabled
                className="w-full px-4 py-2 bg-slate-100 text-slate-600 rounded-md text-sm font-medium cursor-not-allowed"
              >
                Alterar Senha (Em Breve)
              </button>

              <button
                disabled
                className="w-full px-4 py-2 bg-slate-100 text-slate-600 rounded-md text-sm font-medium cursor-not-allowed"
              >
                Verificação de Dois Fatores (Em Breve)
              </button>

              <button
                disabled
                className="w-full px-4 py-2 bg-slate-100 text-slate-600 rounded-md text-sm font-medium cursor-not-allowed"
              >
                Sessions Ativas (Em Breve)
              </button>
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-red-200">
            <CardHeader>
              <CardTitle className="text-red-900">Zona de Risco</CardTitle>
              <CardDescription>Ações irreversíveis</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {showLogoutConfirm ? (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-900 mb-3">Tem certeza que deseja sair?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={handleLogout}
                      className="px-4 py-2 bg-red-600 text-white rounded-md text-sm font-medium hover:bg-red-700 transition-colors"
                    >
                      Sim, sair
                    </button>
                    <button
                      onClick={() => setShowLogoutConfirm(false)}
                      className="px-4 py-2 bg-slate-200 text-slate-700 rounded-md text-sm font-medium hover:bg-slate-300 transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowLogoutConfirm(true)}
                  className="w-full px-4 py-2 bg-red-50 text-red-600 rounded-md text-sm font-medium hover:bg-red-100 transition-colors"
                >
                  Sair da Conta
                </button>
              )}

              <button
                disabled
                className="w-full px-4 py-2 bg-slate-100 text-slate-600 rounded-md text-sm font-medium cursor-not-allowed"
              >
                Deletar Conta (Em Breve)
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

const NOTIFICATION_LABELS: Array<{ key: keyof TelegramNotificationSettings; label: string }> = [
  { key: 'alerts', label: 'Alertas de preço disparados' },
  { key: 'signals', label: 'Novos sinais gerados' },
  { key: 'positions', label: 'Abertura e fechamento de posições' },
  { key: 'criticalAlerts', label: 'Alertas críticos de risco' },
  { key: 'dailyReport', label: 'Relatório diário' },
];

/**
 * Card do Telegram ligado à API real. Conectar exige token do @BotFather e o
 * chat ID: o servidor valida os dois enviando uma mensagem de verdade antes de
 * salvar, então "Conectado" aqui significa que a notificação chega mesmo.
 */
function TelegramCard() {
  const {
    isConnected,
    botUsername,
    chatId,
    notificationSettings,
    connectTelegram,
    disconnectTelegram,
    updateSettings,
    sendTestMessage,
    isSending,
    isUpdatingSettings,
    isLoading,
  } = useTelegram();

  const [botToken, setBotToken] = useState('');
  const [chatIdInput, setChatIdInput] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; message: string } | null>(null);

  const handleConnect = async () => {
    setFeedback(null);
    const result = await connectTelegram(botToken, chatIdInput);

    if (result.ok) {
      setBotToken('');
      setChatIdInput('');
      setFeedback({ tone: 'ok', message: 'Conectado. Uma mensagem de confirmação foi enviada.' });
    } else {
      setFeedback({ tone: 'error', message: result.message ?? 'Não foi possível conectar.' });
    }
  };

  const handleDisconnect = async () => {
    setFeedback(null);
    const result = await disconnectTelegram();

    setFeedback(
      result.ok
        ? { tone: 'ok', message: 'Telegram desconectado e token removido.' }
        : { tone: 'error', message: result.message ?? 'Não foi possível desconectar.' },
    );
  };

  const handleTest = async () => {
    setFeedback(null);
    const result = await sendTestMessage();

    setFeedback(
      result.ok
        ? { tone: 'ok', message: 'Mensagem de teste entregue.' }
        : { tone: 'error', message: result.message ?? 'A mensagem não foi entregue.' },
    );
  };

  const handleToggle = async (key: keyof TelegramNotificationSettings, value: boolean) => {
    setFeedback(null);
    const result = await updateSettings({ [key]: value });

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message ?? 'Preferência não salva.' });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Integração Telegram</CardTitle>
        <CardDescription>Receba alertas, sinais e execuções no seu Telegram</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-4 p-4 border border-slate-200 rounded-lg bg-slate-50">
          <div>
            <p className="font-medium text-slate-900">Status da conexão</p>
            <p className={`text-sm ${isConnected ? 'text-green-600' : 'text-slate-600'}`}>
              {isLoading
                ? 'Verificando...'
                : isConnected
                  ? `Conectado a @${botUsername} · chat ${chatId}`
                  : 'Desconectado'}
            </p>
          </div>

          {isConnected && (
            <div className="flex gap-2">
              <button
                onClick={handleTest}
                disabled={isSending}
                className="px-3 py-2 bg-blue-50 text-blue-600 rounded-md text-sm font-medium hover:bg-blue-100 disabled:opacity-50 transition-colors"
              >
                {isSending ? 'Enviando...' : 'Testar'}
              </button>
              <button
                onClick={handleDisconnect}
                disabled={isSending}
                className="px-3 py-2 bg-red-50 text-red-600 rounded-md text-sm font-medium hover:bg-red-100 disabled:opacity-50 transition-colors"
              >
                Desconectar
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <p
            className={`text-sm rounded-md border p-3 ${
              feedback.tone === 'ok'
                ? 'border-green-200 bg-green-50 text-green-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.message}
          </p>
        )}

        {!isConnected && (
          <div className="space-y-3">
            <div>
              <label htmlFor="bot-token" className="text-sm font-medium text-slate-700">
                Token do bot
              </label>
              <Input
                id="bot-token"
                type="password"
                autoComplete="off"
                placeholder="123456789:AA..."
                value={botToken}
                onChange={(event) => setBotToken(event.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <label htmlFor="chat-id" className="text-sm font-medium text-slate-700">
                Chat ID
              </label>
              <Input
                id="chat-id"
                inputMode="numeric"
                placeholder="123456789"
                value={chatIdInput}
                onChange={(event) => setChatIdInput(event.target.value)}
                className="mt-1"
              />
            </div>

            <button
              onClick={handleConnect}
              disabled={isSending || !botToken.trim() || !chatIdInput.trim()}
              className="w-full px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {isSending ? 'Validando com o Telegram...' : 'Conectar'}
            </button>

            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-900">
              <p className="font-semibold mb-1">Como obter os dados</p>
              <ol className="list-decimal list-inside space-y-1 text-xs">
                <li>{'Crie um bot com o @BotFather e copie o token.'}</li>
                <li>{'Envie /start para o seu bot no Telegram.'}</li>
                <li>{'Pegue o chat ID com o @userinfobot e cole acima.'}</li>
              </ol>
              <p className="text-xs mt-2 opacity-80">
                O token é guardado apenas no servidor e nunca é devolvido para o navegador.
              </p>
            </div>
          </div>
        )}

        {isConnected && notificationSettings && (
          <div className="pt-2 space-y-3">
            <h4 className="font-medium text-slate-900">Notificações</h4>
            {NOTIFICATION_LABELS.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-3">
                <input
                  type="checkbox"
                  className="w-4 h-4"
                  checked={notificationSettings[key]}
                  disabled={isUpdatingSettings}
                  onChange={(event) => handleToggle(key, event.target.checked)}
                />
                <span className="text-sm text-slate-700">{label}</span>
              </label>
            ))}
            <p className="text-xs text-slate-500">As alterações são salvas automaticamente.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
