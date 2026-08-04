'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Settings, Lock, Copy, Check, AlertCircle, Zap, DollarSign, Target, TrendingUp, MessageCircle, Send } from 'lucide-react';

interface Parameters {
  polymarketApiKey: string;
  bankInitial: number;
  riskPercentage: number;
  profitPercentage: number;
  dailyTarget: number;
  bankUsagePercentage: number;
  simulationMode: boolean;
  manualApproval: boolean;
  timezone: string;
  telegramBotToken: string;
  telegramChatId: string;
  telegramEnabled: boolean;
}

export default function ParametrosPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);
  
  const [activeTab, setActiveTab] = useState<'configuracoes' | 'seguranca'>('configuracoes');
  const [parameters, setParameters] = useState<Parameters>({
    polymarketApiKey: '',
    bankInitial: 10000,
    riskPercentage: 2,
    profitPercentage: 5,
    dailyTarget: 500,
    bankUsagePercentage: 100,
    simulationMode: true,
    manualApproval: true,
    timezone: 'UTC-3',
    telegramBotToken: '',
    telegramChatId: '',
    telegramEnabled: false,
  });
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiKeyCopied, setApiKeyCopied] = useState(false);
  const [showBotToken, setShowBotToken] = useState(false);
  const [botTokenCopied, setBotTokenCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [telegramTestResult, setTelegramTestResult] = useState<'success' | 'error' | null>(null);

  // Verificar autenticação - APENAS na primeira vez
  useEffect(() => {
    if (authLoading) return;
    
    if (!authCheckedRef.current) {
      authCheckedRef.current = true;
      if (!isAuthenticated) {
        router.push('/login');
      }
    }
  }, [authLoading, isAuthenticated, router]);

  // Carregar parâmetros salvos
  useEffect(() => {
    if (!isAuthenticated) return;

    try {
      const saved = localStorage.getItem('trading_parameters');
      if (saved) {
        setParameters(JSON.parse(saved));
      }
    } catch (error) {
      console.error('Erro ao carregar parâmetros:', error);
    }
  }, [isAuthenticated]);

  // Salvar parâmetros
  const handleSave = async () => {
    try {
      setIsSaving(true);
      localStorage.setItem('trading_parameters', JSON.stringify(parameters));
      setTimeout(() => setIsSaving(false), 1000);
    } catch (error) {
      console.error('Erro ao salvar:', error);
      setIsSaving(false);
    }
  };

  // Copiar API Key
  const copyApiKey = () => {
    navigator.clipboard.writeText(parameters.polymarketApiKey);
    setApiKeyCopied(true);
    setTimeout(() => setApiKeyCopied(false), 2000);
  };

  // Copiar Bot Token
  const copyBotToken = () => {
    navigator.clipboard.writeText(parameters.telegramBotToken);
    setBotTokenCopied(true);
    setTimeout(() => setBotTokenCopied(false), 2000);
  };

  // Testar Telegram
  const testTelegram = async () => {
    if (!parameters.telegramBotToken || !parameters.telegramChatId) {
      alert('Configure o bot token e chat ID primeiro');
      return;
    }

    try {
      setTestingTelegram(true);
      setTelegramTestResult(null);
      
      // Simular teste de conexão (em produção, faria uma chamada real à API do Telegram)
      const response = await fetch(`https://api.telegram.org/bot${parameters.telegramBotToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: parameters.telegramChatId,
          text: '✅ Teste de conexão bem-sucedido! Sistema de notificações funcionando corretamente.',
        }),
      });

      if (response.ok) {
        setTelegramTestResult('success');
        setTimeout(() => setTelegramTestResult(null), 3000);
      } else {
        setTelegramTestResult('error');
        setTimeout(() => setTelegramTestResult(null), 3000);
      }
    } catch (error) {
      console.error('Erro ao testar Telegram:', error);
      setTelegramTestResult('error');
      setTimeout(() => setTelegramTestResult(null), 3000);
    } finally {
      setTestingTelegram(false);
    }
  };

  // Zerar dados
  const handleResetData = () => {
    setParameters((prev) => ({
      ...prev,
      bankInitial: 10000,
      dailyTarget: 500,
    }));
    localStorage.removeItem('trading_session_data');
    setShowResetConfirm(false);
    handleSave();
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-cyan-400">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-gradient-to-b from-slate-950/95 to-slate-900/80 backdrop-blur border-b border-cyan-500/10">
        <div className="max-w-4xl mx-auto px-4 py-6 flex items-center gap-4">
          <button onClick={() => router.back()} className="p-2 hover:bg-slate-800 rounded-lg transition">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-white">Parâmetros e Configurações</h1>
            <p className="text-sm text-slate-400 mt-1">Ajuste todas as configurações de operação</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="sticky top-20 z-30 bg-slate-900/80 backdrop-blur border-b border-slate-700">
        <div className="max-w-4xl mx-auto px-4 flex gap-0">
          <button
            onClick={() => setActiveTab('configuracoes')}
            className={`px-6 py-4 font-semibold border-b-2 transition ${
              activeTab === 'configuracoes'
                ? 'border-cyan-500 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4 inline mr-2" />
            Configurações
          </button>
          <button
            onClick={() => setActiveTab('seguranca')}
            className={`px-6 py-4 font-semibold border-b-2 transition ${
              activeTab === 'seguranca'
                ? 'border-cyan-500 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Lock className="w-4 h-4 inline mr-2" />
            Segurança
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto px-4 py-8">
        {activeTab === 'configuracoes' && (
          <div className="space-y-6">
            {/* Polymarket API */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <Zap className="w-5 h-5 text-cyan-400" />
                Polymarket API
              </h2>
              <div className="space-y-3">
                <label className="block text-sm text-slate-400">Chave da API</label>
                <div className="flex gap-2">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={parameters.polymarketApiKey}
                    onChange={(e) => setParameters({ ...parameters, polymarketApiKey: e.target.value })}
                    placeholder="Insira sua chave API do Polymarket"
                    className="flex-1 px-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
                  />
                  <button
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition"
                  >
                    {showApiKey ? '🙈' : '👁️'}
                  </button>
                  <button
                    onClick={copyApiKey}
                    className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition flex items-center gap-2"
                  >
                    {apiKeyCopied ? (
                      <>
                        <Check className="w-4 h-4" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
                {!parameters.polymarketApiKey && (
                  <p className="text-xs text-amber-400 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    API não configurada - funcionalidades de trade estarão limitadas
                  </p>
                )}
              </div>
            </div>

            {/* Banca e Configurações Iniciais */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-400" />
                Banca e Configurações Iniciais
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm text-slate-400 mb-2">Banca Inicial ($)</label>
                  <input
                    type="number"
                    value={parameters.bankInitial}
                    onChange={(e) => setParameters({ ...parameters, bankInitial: parseFloat(e.target.value) })}
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:border-cyan-500/50 focus:outline-none"
                  />
                  <p className="text-xs text-slate-500 mt-2">Valor inicial da sua banca para operação</p>
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-2">Fuso Horário</label>
                  <select
                    value={parameters.timezone}
                    onChange={(e) => setParameters({ ...parameters, timezone: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:border-cyan-500/50 focus:outline-none"
                  >
                    <option>UTC-3</option>
                    <option>UTC-2</option>
                    <option>UTC</option>
                    <option>UTC+1</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Gerenciamento de Risco */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-orange-400" />
                Gerenciamento de Risco
              </h2>
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm text-slate-400">Risco por Trade (%)</label>
                    <span className="text-lg font-bold text-cyan-400">{parameters.riskPercentage}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="5"
                    step="0.5"
                    value={parameters.riskPercentage}
                    onChange={(e) => setParameters({ ...parameters, riskPercentage: parseFloat(e.target.value) })}
                    className="w-full"
                  />
                  <p className="text-xs text-slate-500 mt-2">Quantidade máxima de banca em risco por operação</p>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm text-slate-400">% de Banca a Usar</label>
                    <span className="text-lg font-bold text-cyan-400">{parameters.bankUsagePercentage}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    step="10"
                    value={parameters.bankUsagePercentage}
                    onChange={(e) => setParameters({ ...parameters, bankUsagePercentage: parseFloat(e.target.value) })}
                    className="w-full"
                  />
                  <p className="text-xs text-slate-500 mt-2">Percentual da banca disponível para operações</p>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm text-slate-400">Alvo de Lucro por Trade (%)</label>
                    <span className="text-lg font-bold text-emerald-400">{parameters.profitPercentage}%</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="15"
                    step="0.5"
                    value={parameters.profitPercentage}
                    onChange={(e) => setParameters({ ...parameters, profitPercentage: parseFloat(e.target.value) })}
                    className="w-full"
                  />
                  <p className="text-xs text-slate-500 mt-2">Lucro esperado em cada operação bem-sucedida</p>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm text-slate-400">Meta do Dia ($)</label>
                    <span className="text-lg font-bold text-emerald-400">${parameters.dailyTarget.toFixed(2)}</span>
                  </div>
                  <input
                    type="number"
                    value={parameters.dailyTarget}
                    onChange={(e) => setParameters({ ...parameters, dailyTarget: parseFloat(e.target.value) })}
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:border-cyan-500/50 focus:outline-none"
                  />
                  <p className="text-xs text-slate-500 mt-2">Alvo de lucro para alcançar ao final do dia</p>
                </div>
              </div>
            </div>

            {/* Modo de Operação */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4">Modo de Operação</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-lg border border-slate-600/50">
                  <div>
                    <p className="font-semibold">Modo de Simulação</p>
                    <p className="text-sm text-slate-400">Treinar sem arriscar dinheiro real</p>
                  </div>
                  <button
                    onClick={() => setParameters({ ...parameters, simulationMode: !parameters.simulationMode })}
                    className={`px-6 py-2 rounded-lg font-semibold transition ${
                      parameters.simulationMode
                        ? 'bg-cyan-500 text-white'
                        : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
                    }`}
                  >
                    {parameters.simulationMode ? 'SIMULAÇÃO' : 'TRADE REAL'}
                  </button>
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-lg border border-slate-600/50">
                  <div>
                    <p className="font-semibold">Modo de Operação</p>
                    <p className="text-sm text-slate-400">Manual com aprovação ou automático</p>
                  </div>
                  <button
                    onClick={() => setParameters({ ...parameters, manualApproval: !parameters.manualApproval })}
                    className={`px-6 py-2 rounded-lg font-semibold transition ${
                      parameters.manualApproval
                        ? 'bg-amber-500 text-white'
                        : 'bg-cyan-500 text-white'
                    }`}
                  >
                    {parameters.manualApproval ? 'MANUAL + APROVAÇÃO' : 'AUTOMÁTICO'}
                  </button>
                </div>
              </div>
            </div>

            {/* Telegram Notificações */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-blue-400" />
                Notificações por Telegram
              </h2>
              <div className="space-y-4">
                {/* Status */}
                <div className="flex items-center justify-between p-3 bg-slate-700/30 rounded-lg border border-slate-600/50">
                  <div>
                    <p className="text-sm text-slate-400">Notificações habilitadas</p>
                  </div>
                  <button
                    onClick={() => setParameters({ ...parameters, telegramEnabled: !parameters.telegramEnabled })}
                    className={`px-4 py-1.5 rounded-lg font-semibold text-sm transition ${
                      parameters.telegramEnabled
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
                    }`}
                  >
                    {parameters.telegramEnabled ? 'Ligado' : 'Desligado'}
                  </button>
                </div>

                {/* Bot Token */}
                <div>
                  <label className="block text-sm text-slate-400 mb-2">Token do Bot Telegram</label>
                  <div className="flex gap-2">
                    <input
                      type={showBotToken ? 'text' : 'password'}
                      value={parameters.telegramBotToken}
                      onChange={(e) => setParameters({ ...parameters, telegramBotToken: e.target.value })}
                      placeholder="123456:ABCdef..."
                      disabled={!parameters.telegramEnabled}
                      className="flex-1 px-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none disabled:opacity-50"
                    />
                    <button
                      onClick={() => setShowBotToken(!showBotToken)}
                      disabled={!parameters.telegramEnabled}
                      className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition disabled:opacity-50"
                    >
                      {showBotToken ? '🙈' : '👁️'}
                    </button>
                    <button
                      onClick={copyBotToken}
                      disabled={!parameters.telegramEnabled}
                      className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition disabled:opacity-50 flex items-center gap-2"
                    >
                      {botTokenCopied ? (
                        <>
                          <Check className="w-4 h-4" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copiar
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">Obtenha em @BotFather no Telegram</p>
                </div>

                {/* Chat ID */}
                <div>
                  <label className="block text-sm text-slate-400 mb-2">Chat ID</label>
                  <input
                    type="text"
                    value={parameters.telegramChatId}
                    onChange={(e) => setParameters({ ...parameters, telegramChatId: e.target.value })}
                    placeholder="123456789 ou -123456789"
                    disabled={!parameters.telegramEnabled}
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none disabled:opacity-50"
                  />
                  <p className="text-xs text-slate-500 mt-2">ID único da conversa com seu bot</p>
                </div>

                {/* Teste de Conexão */}
                <button
                  onClick={testTelegram}
                  disabled={!parameters.telegramEnabled || !parameters.telegramBotToken || !parameters.telegramChatId || testingTelegram}
                  className={`w-full px-4 py-2 rounded-lg font-semibold transition flex items-center justify-center gap-2 ${
                    testingTelegram
                      ? 'bg-slate-600 text-slate-400'
                      : 'bg-blue-500 hover:bg-blue-600 text-white disabled:opacity-50 disabled:bg-slate-600'
                  }`}
                >
                  <Send className="w-4 h-4" />
                  {testingTelegram ? 'Testando...' : 'Testar Conexão'}
                </button>

                {/* Resultado do Teste */}
                {telegramTestResult === 'success' && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-emerald-400 text-sm flex items-center gap-2">
                    <Check className="w-4 h-4" />
                    Conexão bem-sucedida! Notificações estão funcionando.
                  </div>
                )}
                {telegramTestResult === 'error' && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Erro na conexão. Verifique token e chat ID.
                  </div>
                )}

                {/* Instruções */}
                <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
                  <p className="text-sm font-semibold mb-2">Como configurar:</p>
                  <ol className="text-xs text-slate-400 space-y-1 list-decimal list-inside">
                    <li>Abra o Telegram e procure @BotFather</li>
                    <li>Crie um novo bot com /newbot</li>
                    <li>Copie o token gerado (comece aqui) em "Token do Bot"</li>
                    <li>Envie /start ao seu novo bot para obter o Chat ID</li>
                    <li>Procure pelo seu Chat ID no @username_to_id_bot</li>
                    <li>Cole o Chat ID acima e teste a conexão</li>
                  </ol>
                </div>
              </div>
            </div>

            {/* Ações Gerais */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4">Ações Gerais</h2>
              <div className="space-y-3">
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="w-full px-6 py-3 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg font-semibold transition disabled:opacity-50"
                >
                  {isSaving ? 'Salvando...' : 'Salvar Configurações'}
                </button>

                <button
                  onClick={() => setShowResetConfirm(true)}
                  className="w-full px-6 py-3 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-lg font-semibold transition"
                >
                  Zerar Dados (Banca, Lucro, Histórico)
                </button>

                {showResetConfirm && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                    <p className="text-red-400 mb-3">Tem certeza? Esta ação não pode ser desfeita!</p>
                    <div className="flex gap-3">
                      <button
                        onClick={handleResetData}
                        className="flex-1 px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg font-semibold transition"
                      >
                        Confirmar
                      </button>
                      <button
                        onClick={() => setShowResetConfirm(false)}
                        className="flex-1 px-4 py-2 bg-slate-600 hover:bg-slate-500 text-white rounded-lg font-semibold transition"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'seguranca' && (
          <div className="space-y-6">
            {/* Segurança da API */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <Lock className="w-5 h-5 text-purple-400" />
                Segurança da API
              </h2>
              <div className="space-y-4">
                <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
                  <p className="font-semibold mb-2">Proteção de Chave</p>
                  <ul className="text-sm text-slate-400 space-y-2">
                    <li>✓ Chave armazenada localmente (nunca enviada para servidor)</li>
                    <li>✓ Mascarada por padrão na interface</li>
                    <li>✓ Somente o navegador tem acesso</li>
                    <li>✓ Remova se não estiver usando a plataforma</li>
                  </ul>
                </div>

                <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
                  <p className="font-semibold mb-2">Boas Práticas</p>
                  <ul className="text-sm text-slate-400 space-y-2">
                    <li>✓ Regenere a chave regularmente no Polymarket</li>
                    <li>✓ Use limites de taxa na sua API</li>
                    <li>✓ Monitore acessos não autorizados</li>
                    <li>✓ Mantenha a banca em conta segregada</li>
                  </ul>
                </div>

                <div className="bg-red-500/10 rounded-lg p-4 border border-red-500/30">
                  <p className="font-semibold text-red-400 mb-2">Aviso Importante</p>
                  <p className="text-sm text-red-300">
                    Nunca compartilhe sua chave API com terceiros. Qualquer pessoa com acesso pode comprometer sua conta.
                  </p>
                </div>
              </div>
            </div>

            {/* Autenticação */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4">Autenticação</h2>
              <div className="space-y-4">
                <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
                  <p className="font-semibold mb-2">Sessão Atual</p>
                  <p className="text-sm text-slate-400">
                    Você está logado e suas operações estão protegidas. Faça logout quando terminar para manter sua segurança.
                  </p>
                </div>

                <button
                  onClick={() => {
                    const { logout } = require('@/lib/auth-context');
                    logout?.();
                    router.push('/login');
                  }}
                  className="w-full px-6 py-3 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-lg font-semibold transition"
                >
                  Fazer Logout
                </button>
              </div>
            </div>

            {/* Privacidade */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
              <h2 className="text-xl font-bold mb-4">Privacidade</h2>
              <div className="space-y-4">
                <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
                  <p className="font-semibold mb-2">Dados Armazenados Localmente</p>
                  <ul className="text-sm text-slate-400 space-y-2">
                    <li>• Parâmetros de configuração (localStorage)</li>
                    <li>• Histórico de operações (localStorage)</li>
                    <li>• Dados de sessão (memoria)</li>
                  </ul>
                </div>

                <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
                  <p className="font-semibold mb-2">O que NÃO é enviado</p>
                  <ul className="text-sm text-slate-400 space-y-2">
                    <li>✓ Chave de API</li>
                    <li>✓ Dados bancários</li>
                    <li>✓ Histórico de operações</li>
                  </ul>
                </div>

                <button
                  onClick={() => {
                    localStorage.clear();
                    alert('Todos os dados locais foram removidos');
                  }}
                  className="w-full px-6 py-3 bg-slate-600 hover:bg-slate-500 text-white rounded-lg font-semibold transition"
                >
                  Limpar Todos os Dados Locais
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
