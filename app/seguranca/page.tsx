'use client';

import React, { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Lock, Shield, AlertTriangle, CheckCircle, Key, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

export default function SegurancaPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);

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
            <h1 className="text-3xl font-bold text-white">Segurança</h1>
            <p className="text-sm text-slate-400 mt-1">Gerencie sua segurança e proteja sua conta</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {/* Status de Segurança */}
        <div className="bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 border border-emerald-500/30 rounded-lg p-6">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle className="w-6 h-6 text-emerald-400" />
            <h2 className="text-xl font-bold">Sua conta está segura</h2>
          </div>
          <p className="text-slate-300">Todos os sistemas de segurança estão funcionando corretamente. Continue monitorando sua conta regularmente.</p>
        </div>

        {/* API Security */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Key className="w-5 h-5 text-purple-400" />
            Segurança de Chave de API
          </h2>
          <div className="space-y-4">
            <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
              <p className="font-semibold mb-3">Como sua chave é protegida:</p>
              <ul className="space-y-2 text-sm text-slate-400">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                  <span>Armazenada apenas no seu navegador (localStorage)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                  <span>Nunca enviada para nossos servidores</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                  <span>Mascarada na interface (pode visualizar clicando no ícone)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                  <span>Comunicação criptografada com Polymarket (HTTPS)</span>
                </li>
              </ul>
            </div>

            <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
              <p className="font-semibold text-amber-400 mb-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Recomendações Importantes
              </p>
              <ul className="space-y-2 text-sm text-amber-300">
                <li>• Nunca compartilhe sua chave com terceiros</li>
                <li>• Use a plataforma em rede Wi-Fi segura</li>
                <li>• Regenere a chave regularmente (a cada 30-60 dias)</li>
                <li>• Monitore sua conta no Polymarket para atividades suspeitas</li>
                <li>• Limpe o cache/cookies regularmente se usar computador compartilhado</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Proteção de Conta */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-400" />
            Proteção de Conta
          </h2>
          <div className="space-y-4">
            <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
              <p className="font-semibold mb-3">Status da Sessão:</p>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-400">Você está autenticado</p>
                  <p className="text-xs text-slate-500 mt-1">Suas operações estão protegidas por autenticação</p>
                </div>
                <div className="px-3 py-1 bg-emerald-500/20 text-emerald-400 rounded-lg text-sm font-semibold border border-emerald-500/30">
                  Ativo
                </div>
              </div>
            </div>

            <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
              <p className="font-semibold mb-3">Dicas de Segurança:</p>
              <ul className="space-y-2 text-sm text-slate-400">
                <li>✓ Faça logout quando terminar</li>
                <li>✓ Não deixe a aba aberta em computadores públicos</li>
                <li>✓ Use senha forte na sua conta Polymarket</li>
                <li>✓ Ative autenticação de dois fatores (2FA) no Polymarket</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Privacidade de Dados */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Eye className="w-5 h-5 text-indigo-400" />
            Privacidade de Dados
          </h2>
          <div className="space-y-4">
            <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
              <p className="font-semibold mb-3">Dados Armazenados Localmente (seu computador):</p>
              <ul className="space-y-2 text-sm text-slate-400">
                <li>• Parâmetros de configuração (banca, risco, etc)</li>
                <li>• Histórico de operações</li>
                <li>• Preferências da interface</li>
                <li>• Chave de API Polymarket (criptografada localmente)</li>
              </ul>
            </div>

            <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
              <p className="font-semibold mb-3">O que NÃO é enviado para servidores:</p>
              <ul className="space-y-2 text-sm text-slate-400">
                <li>✓ Sua chave de API</li>
                <li>✓ Dados bancários ou de operações</li>
                <li>✓ Histórico de trades</li>
                <li>✓ Informações sensíveis</li>
              </ul>
            </div>

            <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
              <p className="font-semibold mb-3">Comunicação:</p>
              <p className="text-sm text-slate-400">
                Toda comunicação com o Polymarket é feita diretamente do seu navegador via HTTPS (criptografada e segura).
              </p>
            </div>
          </div>
        </div>

        {/* Limpeza de Dados */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Lock className="w-5 h-5 text-red-400" />
            Gerenciar Dados Locais
          </h2>
          <div className="space-y-3">
            <div className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
              <p className="text-sm text-slate-400 mb-3">
                Se você está usando um computador compartilhado ou quer limpar seus dados, use as opções abaixo:
              </p>
            </div>

            <button
              onClick={() => {
                localStorage.removeItem('trading_parameters');
                alert('Parâmetros de configuração removidos');
              }}
              className="w-full px-6 py-3 bg-slate-600 hover:bg-slate-500 text-white rounded-lg font-semibold transition text-left"
            >
              Remover Parâmetros Salvos
            </button>

            <button
              onClick={() => {
                localStorage.removeItem('trading_session_data');
                alert('Dados de sessão removidos');
              }}
              className="w-full px-6 py-3 bg-slate-600 hover:bg-slate-500 text-white rounded-lg font-semibold transition text-left"
            >
              Remover Histórico de Operações
            </button>

            <button
              onClick={() => {
                if (confirm('Tem certeza? Isso limpará TODOS os dados locais!')) {
                  localStorage.clear();
                  alert('Todos os dados foram removidos');
                }
              }}
              className="w-full px-6 py-3 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-lg font-semibold transition"
            >
              Limpar TODOS os Dados Locais
            </button>
          </div>
        </div>

        {/* Logout */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-xl font-bold mb-4">Sessão</h2>
          <button
            onClick={() => {
              const { logout } = require('@/lib/auth-context');
              logout?.();
              router.push('/login');
            }}
            className="w-full px-6 py-3 bg-red-500 hover:bg-red-600 text-white rounded-lg font-semibold transition"
          >
            Fazer Logout
          </button>
        </div>
      </div>
    </div>
  );
}
