'use client';

import React, { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTelegram } from '@/hooks/useTelegram';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { isConnected, connectTelegram, disconnectTelegram, isSending } = useTelegram();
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
          <Card>
            <CardHeader>
              <CardTitle>Integração Telegram</CardTitle>
              <CardDescription>Receba notificações via Telegram</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-4 border border-slate-200 rounded-lg bg-slate-50">
                <div>
                  <p className="font-medium text-slate-900">Status da Conexão</p>
                  <p className={`text-sm ${isConnected ? 'text-green-600' : 'text-gray-600'}`}>
                    {isConnected ? '🟢 Conectado' : '⚪ Desconectado'}
                  </p>
                </div>

                {isConnected ? (
                  <button
                    onClick={() => disconnectTelegram()}
                    disabled={isSending}
                    className="px-4 py-2 bg-red-50 text-red-600 rounded-md text-sm font-medium hover:bg-red-100 disabled:opacity-50 transition-colors"
                  >
                    {isSending ? 'Desconectando...' : 'Desconectar'}
                  </button>
                ) : (
                  <button
                    onClick={() => connectTelegram('seu-token-aqui')}
                    disabled={isSending}
                    className="px-4 py-2 bg-blue-50 text-blue-600 rounded-md text-sm font-medium hover:bg-blue-100 disabled:opacity-50 transition-colors"
                  >
                    {isSending ? 'Conectando...' : 'Conectar'}
                  </button>
                )}
              </div>

              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-900">
                  <strong>Como conectar:</strong> Faça login em sua conta Telegram e autorize o bot para receber alertas em tempo real.
                </p>
              </div>

              {isConnected && (
                <>
                  <div className="pt-4 space-y-3">
                    <h4 className="font-medium text-slate-900">Notificações</h4>
                    <label className="flex items-center gap-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4" />
                      <span className="text-sm text-slate-700">Alertas de Preço</span>
                    </label>
                    <label className="flex items-center gap-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4" />
                      <span className="text-sm text-slate-700">Sinais de Trading</span>
                    </label>
                    <label className="flex items-center gap-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4" />
                      <span className="text-sm text-slate-700">Execução de Posições</span>
                    </label>
                    <label className="flex items-center gap-3">
                      <input type="checkbox" defaultChecked className="w-4 h-4" />
                      <span className="text-sm text-slate-700">Relatório Diário</span>
                    </label>
                  </div>

                  <button
                    disabled
                    className="w-full px-4 py-2 bg-slate-100 text-slate-600 rounded-md text-sm font-medium cursor-not-allowed"
                  >
                    Salvar Preferências (Em Breve)
                  </button>
                </>
              )}
            </CardContent>
          </Card>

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
