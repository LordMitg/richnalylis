'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Zap, Activity, Wifi, Clock, AlertCircle, CheckCircle, TrendingUp, Server } from 'lucide-react';

interface PerformanceMetrics {
  responseTime: number; // ms
  ping: number; // ms
  entrySpeed: number; // ms
  latency: number; // ms
  jitter: number; // ms
  uptime: number; // %
  cpuUsage: number; // %
  memoryUsage: number; // %
}

interface HistoryEntry {
  timestamp: string;
  metrics: PerformanceMetrics;
}

export default function PerformancePage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);

  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    responseTime: 45,
    ping: 12,
    entrySpeed: 32,
    latency: 8,
    jitter: 2,
    uptime: 99.8,
    cpuUsage: 35,
    memoryUsage: 42,
  });

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string>(new Date().toLocaleTimeString('pt-BR'));

  // Verificar autenticação
  useEffect(() => {
    if (authLoading) return;
    
    if (!authCheckedRef.current) {
      authCheckedRef.current = true;
      if (!isAuthenticated) {
        router.push('/login');
      }
    }
  }, [authLoading, isAuthenticated, router]);

  // Simular métricas de performance
  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics((prev) => ({
        responseTime: Math.max(20, Math.min(200, prev.responseTime + (Math.random() - 0.5) * 20)),
        ping: Math.max(5, Math.min(50, prev.ping + (Math.random() - 0.5) * 8)),
        entrySpeed: Math.max(15, Math.min(100, prev.entrySpeed + (Math.random() - 0.5) * 15)),
        latency: Math.max(2, Math.min(30, prev.latency + (Math.random() - 0.5) * 5)),
        jitter: Math.max(0, Math.min(15, prev.jitter + (Math.random() - 0.5) * 2)),
        uptime: Math.min(100, prev.uptime + (Math.random() - 0.5) * 0.1),
        cpuUsage: Math.max(10, Math.min(90, prev.cpuUsage + (Math.random() - 0.5) * 10)),
        memoryUsage: Math.max(15, Math.min(85, prev.memoryUsage + (Math.random() - 0.5) * 8)),
      }));

      setLastUpdate(new Date().toLocaleTimeString('pt-BR'));
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  // Atualizar histórico
  useEffect(() => {
    const historyInterval = setInterval(() => {
      setHistory((prev) => [
        {
          timestamp: new Date().toLocaleTimeString('pt-BR'),
          metrics: { ...metrics },
        },
        ...prev.slice(0, 59),
      ]);
    }, 5000);

    return () => clearInterval(historyInterval);
  }, [metrics]);

  // Função para atualizar métricas manualmente
  const refreshMetrics = async () => {
    setRefreshing(true);
    setTimeout(() => {
      setMetrics((prev) => ({
        ...prev,
        responseTime: Math.random() * 100 + 20,
        ping: Math.random() * 30 + 5,
        entrySpeed: Math.random() * 60 + 20,
      }));
      setRefreshing(false);
    }, 1000);
  };

  // Determinar saúde geral
  const getHealthStatus = () => {
    const responseTimeScore = metrics.responseTime <= 50 ? 100 : metrics.responseTime <= 100 ? 50 : 0;
    const pingScore = metrics.ping <= 15 ? 100 : metrics.ping <= 30 ? 50 : 0;
    const entrySpeedScore = metrics.entrySpeed <= 40 ? 100 : metrics.entrySpeed <= 70 ? 50 : 0;
    const avgScore = (responseTimeScore + pingScore + entrySpeedScore) / 3;

    return avgScore;
  };

  const healthScore = getHealthStatus();
  const healthStatus = healthScore >= 80 ? 'Excelente' : healthScore >= 60 ? 'Bom' : healthScore >= 40 ? 'Aceitável' : 'Ruim';
  const healthColor = healthScore >= 80 ? 'text-emerald-400' : healthScore >= 60 ? 'text-cyan-400' : healthScore >= 40 ? 'text-amber-400' : 'text-red-400';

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
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 hover:bg-slate-800 rounded-lg transition">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-3xl font-bold text-white">Performance</h1>
              <p className="text-sm text-slate-400 mt-1">Monitoramento de métricas de sistema em tempo real</p>
            </div>
          </div>
          <button
            onClick={refreshMetrics}
            disabled={refreshing}
            className="px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg font-semibold transition disabled:opacity-50 flex items-center gap-2"
          >
            <Zap className="w-4 h-4" />
            {refreshing ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Status Geral */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="lg:col-span-2 bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-lg p-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold">Saúde Geral do Sistema</h2>
              {healthScore >= 80 ? (
                <CheckCircle className="w-8 h-8 text-emerald-400" />
              ) : healthScore >= 60 ? (
                <Activity className="w-8 h-8 text-cyan-400" />
              ) : (
                <AlertCircle className="w-8 h-8 text-amber-400" />
              )}
            </div>
            <div className="mb-6">
              <div className="flex items-end gap-2 mb-2">
                <span className={`text-5xl font-bold ${healthColor}`}>{healthScore.toFixed(0)}</span>
                <span className="text-slate-400 mb-2">/100</span>
              </div>
              <p className={`text-lg font-semibold ${healthColor}`}>{healthStatus}</p>
            </div>

            {/* Health Bar */}
            <div className="bg-slate-700/50 rounded-full h-3 overflow-hidden mb-4">
              <div
                className={`h-full transition-all ${
                  healthScore >= 80
                    ? 'bg-emerald-500'
                    : healthScore >= 60
                      ? 'bg-cyan-500'
                      : healthScore >= 40
                        ? 'bg-amber-500'
                        : 'bg-red-500'
                }`}
                style={{ width: `${healthScore}%` }}
              />
            </div>

            <p className="text-sm text-slate-400">Última atualização: {lastUpdate}</p>
          </div>

          {/* Recomendação */}
          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
            <h3 className="font-bold mb-4 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-cyan-400" />
              Para Bom Win Rate
            </h3>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-slate-400">Response Time</p>
                <p className={metrics.responseTime <= 50 ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                  {metrics.responseTime <= 50 ? '✓ Ótimo' : metrics.responseTime <= 100 ? '≈ Bom' : '✗ Ruim'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Ideal: &lt;50ms</p>
              </div>
              <div>
                <p className="text-slate-400">Ping</p>
                <p className={metrics.ping <= 15 ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                  {metrics.ping <= 15 ? '✓ Ótimo' : metrics.ping <= 30 ? '≈ Bom' : '✗ Ruim'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Ideal: &lt;15ms</p>
              </div>
              <div>
                <p className="text-slate-400">Entry Speed</p>
                <p className={metrics.entrySpeed <= 40 ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                  {metrics.entrySpeed <= 40 ? '✓ Ótimo' : metrics.entrySpeed <= 70 ? '≈ Bom' : '✗ Ruim'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Ideal: &lt;40ms</p>
              </div>
            </div>
          </div>
        </div>

        {/* Métricas Principais */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <MetricCardComponent
            label="Response Time"
            value={metrics.responseTime.toFixed(0)}
            unit="ms"
            ideal={50}
            icon={<Clock className="w-5 h-5" />}
            color="cyan"
          />
          <MetricCardComponent
            label="Ping"
            value={metrics.ping.toFixed(0)}
            unit="ms"
            ideal={15}
            icon={<Wifi className="w-5 h-5" />}
            color="blue"
          />
          <MetricCardComponent
            label="Entry Speed"
            value={metrics.entrySpeed.toFixed(0)}
            unit="ms"
            ideal={40}
            icon={<Zap className="w-5 h-5" />}
            color="emerald"
          />
          <MetricCardComponent
            label="Latência"
            value={metrics.latency.toFixed(0)}
            unit="ms"
            ideal={10}
            icon={<Server className="w-5 h-5" />}
            color="purple"
          />
        </div>

        {/* Métricas Secundárias */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <MetricCardComponent
            label="Jitter"
            value={metrics.jitter.toFixed(1)}
            unit="ms"
            ideal={3}
            icon={<Activity className="w-5 h-5" />}
            color="orange"
          />
          <MetricCardComponent
            label="Uptime"
            value={metrics.uptime.toFixed(2)}
            unit="%"
            ideal={99}
            icon={<CheckCircle className="w-5 h-5" />}
            color="emerald"
          />
          <MetricCardComponent
            label="CPU Usage"
            value={metrics.cpuUsage.toFixed(0)}
            unit="%"
            ideal={50}
            icon={<Activity className="w-5 h-5" />}
            color="red"
          />
          <MetricCardComponent
            label="Memory"
            value={metrics.memoryUsage.toFixed(0)}
            unit="%"
            ideal={60}
            icon={<Server className="w-5 h-5" />}
            color="blue"
          />
        </div>

        {/* Recomendações */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6 mb-8">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-cyan-400" />
            Recomendações
          </h2>
          <div className="space-y-3">
            {metrics.responseTime > 100 && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm flex items-start gap-2">
                <span>⚠️</span>
                <div>
                  <p className="font-semibold">Response Time Elevado</p>
                  <p className="text-xs mt-1">Response time acima de 100ms pode prejudicar seu win rate. Verifique sua conexão ou servidor.</p>
                </div>
              </div>
            )}

            {metrics.ping > 30 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-amber-400 text-sm flex items-start gap-2">
                <span>⚡</span>
                <div>
                  <p className="font-semibold">Ping Elevado</p>
                  <p className="text-xs mt-1">Ping acima de 30ms pode causar atrasos nas execuções. Considere trocar de servidor ou ISP.</p>
                </div>
              </div>
            )}

            {metrics.entrySpeed > 70 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-amber-400 text-sm flex items-start gap-2">
                <span>🚀</span>
                <div>
                  <p className="font-semibold">Entry Speed Lenta</p>
                  <p className="text-xs mt-1">Velocidade de entrada acima de 70ms pode resultar em slippage. Otimize sua rede ou upgrade de hardware.</p>
                </div>
              </div>
            )}

            {metrics.cpuUsage > 80 && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm flex items-start gap-2">
                <span>🔥</span>
                <div>
                  <p className="font-semibold">CPU Sobrecarregada</p>
                  <p className="text-xs mt-1">CPU em uso elevado pode impactar performance. Feche aplicações desnecessárias ou reinicie o sistema.</p>
                </div>
              </div>
            )}

            {metrics.memoryUsage > 80 && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm flex items-start gap-2">
                <span>💾</span>
                <div>
                  <p className="font-semibold">Memória Crítica</p>
                  <p className="text-xs mt-1">Memória em uso acima de 80%. Libere espaço ou reinicie o navegador para melhor performance.</p>
                </div>
              </div>
            )}

            {metrics.responseTime <= 50 && metrics.ping <= 15 && metrics.entrySpeed <= 40 && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-emerald-400 text-sm flex items-start gap-2">
                <span>✓</span>
                <div>
                  <p className="font-semibold">Sistema Ótimo</p>
                  <p className="text-xs mt-1">Suas métricas estão excelentes! Condições perfeitas para operações com bom win rate.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Guia de Referência */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-lg font-bold mb-4">Guia de Referência</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="font-semibold text-emerald-400 mb-2">Excelente (Ideal para Trading)</p>
              <ul className="text-slate-400 space-y-1 text-xs">
                <li>• Response Time: &lt;50ms</li>
                <li>• Ping: &lt;15ms</li>
                <li>• Entry Speed: &lt;40ms</li>
                <li>• Jitter: &lt;3ms</li>
              </ul>
            </div>
            <div>
              <p className="font-semibold text-amber-400 mb-2">Aceitável (Performance Reduzida)</p>
              <ul className="text-slate-400 space-y-1 text-xs">
                <li>• Response Time: 50-100ms</li>
                <li>• Ping: 15-30ms</li>
                <li>• Entry Speed: 40-70ms</li>
                <li>• Jitter: 3-8ms</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCardComponent({
  label,
  value,
  unit,
  ideal,
  icon,
  color,
}: {
  label: string;
  value: string;
  unit: string;
  ideal: number;
  icon: React.ReactNode;
  color: string;
}) {
  const numValue = parseFloat(value);
  const isGood = numValue <= ideal || (label.includes('Uptime') && numValue >= ideal);
  
  const bgColor = isGood ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-amber-500/10 border-amber-500/20';
  const textColor = isGood ? 'text-emerald-400' : 'text-amber-400';

  return (
    <div className={`p-4 rounded-lg border ${bgColor}`}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs text-slate-400">{label}</p>
        <span className={textColor}>{icon}</span>
      </div>
      <div className="flex items-baseline gap-1 mb-2">
        <span className={`text-2xl font-bold ${textColor}`}>{value}</span>
        <span className="text-xs text-slate-500">{unit}</span>
      </div>
      <p className="text-xs text-slate-500">Ideal: {ideal}{unit}</p>
    </div>
  );
}
