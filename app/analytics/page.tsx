'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Filter, TrendingUp, BarChart3, PieChart as PieChartIcon, LineChart, Calendar, Eye, EyeOff } from 'lucide-react';

interface Trade {
  id: string;
  date: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  entry: number;
  exit: number;
  quantity: number;
  pnl: number;
  pnlPercent: number;
  result: 'WIN' | 'LOSS' | 'BREAK_EVEN';
  city: string;
  commission: number;
  duration: number;
}

export default function AnalyticsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);

  const [trades, setTrades] = useState<Trade[]>([]);
  const [period, setPeriod] = useState<'week' | 'month' | 'all'>('month');
  const [showDetails, setShowDetails] = useState(true);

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

  // Carregar trades
  useEffect(() => {
    if (!isAuthenticated) return;

    const simulatedTrades: Trade[] = [
      { id: '1', date: '2025-08-03', symbol: 'BTC/USD', type: 'BUY', entry: 42500, exit: 43100, quantity: 0.5, pnl: 300, pnlPercent: 1.41, result: 'WIN', city: 'São Paulo', commission: 25, duration: 45 },
      { id: '2', date: '2025-08-03', symbol: 'ETH/USD', type: 'SELL', entry: 2300, exit: 2280, quantity: 1, pnl: 20, pnlPercent: 0.87, result: 'WIN', city: 'Rio de Janeiro', commission: 15, duration: 30 },
      { id: '3', date: '2025-08-02', symbol: 'SOL/USD', type: 'BUY', entry: 165, exit: 162, quantity: 10, pnl: -30, pnlPercent: -1.82, result: 'LOSS', city: 'São Paulo', commission: 10, duration: 60 },
      { id: '4', date: '2025-08-02', symbol: 'ADA/USD', type: 'BUY', entry: 0.95, exit: 0.98, quantity: 100, pnl: 250, pnlPercent: 3.16, result: 'WIN', city: 'Fortaleza', commission: 20, duration: 120 },
      { id: '5', date: '2025-08-01', symbol: 'BTC/USD', type: 'SELL', entry: 42000, exit: 42000, quantity: 0.5, pnl: 0, pnlPercent: 0, result: 'BREAK_EVEN', city: 'São Paulo', commission: 25, duration: 15 },
      { id: '6', date: '2025-08-01', symbol: 'XRP/USD', type: 'BUY', entry: 0.58, exit: 0.62, quantity: 200, pnl: 800, pnlPercent: 6.90, result: 'WIN', city: 'Rio de Janeiro', commission: 30, duration: 180 },
      { id: '7', date: '2025-07-31', symbol: 'DOGE/USD', type: 'BUY', entry: 0.12, exit: 0.11, quantity: 500, pnl: -50, pnlPercent: -8.33, result: 'LOSS', city: 'Belo Horizonte', commission: 20, duration: 45 },
      { id: '8', date: '2025-07-31', symbol: 'BTC/USD', type: 'BUY', entry: 41800, exit: 42200, quantity: 0.25, pnl: 100, pnlPercent: 0.96, result: 'WIN', city: 'Brasília', commission: 12, duration: 90 },
    ];

    setTrades(simulatedTrades);
  }, [isAuthenticated]);

  // Análises calculadas
  const analysis = useMemo(() => {
    const wins = trades.filter((t) => t.result === 'WIN').length;
    const losses = trades.filter((t) => t.result === 'LOSS').length;
    const total = trades.length;
    const winRate = total > 0 ? (wins / total) * 100 : 0;
    const totalProfit = trades.reduce((sum, t) => sum + t.pnl, 0);
    const avgProfit = total > 0 ? totalProfit / total : 0;
    const profitFactor = losses > 0 ? trades.filter((t) => t.result === 'WIN').reduce((sum, t) => sum + t.pnl, 0) / Math.abs(trades.filter((t) => t.result === 'LOSS').reduce((sum, t) => sum + t.pnl, 0)) : 0;

    // Por símbolo
    const bySymbol = trades.reduce((acc, t) => {
      if (!acc[t.symbol]) {
        acc[t.symbol] = { count: 0, profit: 0, wins: 0, losses: 0 };
      }
      acc[t.symbol].count += 1;
      acc[t.symbol].profit += t.pnl;
      if (t.result === 'WIN') acc[t.symbol].wins += 1;
      else if (t.result === 'LOSS') acc[t.symbol].losses += 1;
      return acc;
    }, {} as Record<string, { count: number; profit: number; wins: number; losses: number }>);

    // Por tipo
    const byType = {
      buy: trades.filter((t) => t.type === 'BUY').reduce((sum, t) => sum + t.pnl, 0),
      sell: trades.filter((t) => t.type === 'SELL').reduce((sum, t) => sum + t.pnl, 0),
      buyCount: trades.filter((t) => t.type === 'BUY').length,
      sellCount: trades.filter((t) => t.type === 'SELL').length,
    };

    // Por cidade
    const byCity = trades.reduce((acc, t) => {
      if (!acc[t.city]) {
        acc[t.city] = { count: 0, profit: 0, winRate: 0 };
      }
      acc[t.city].count += 1;
      acc[t.city].profit += t.pnl;
      return acc;
    }, {} as Record<string, { count: number; profit: number; winRate: number }>);

    // Duração média
    const avgDuration = total > 0 ? Math.round(trades.reduce((sum, t) => sum + t.duration, 0) / total) : 0;
    const bestTrade = trades.length > 0 ? Math.max(...trades.map((t) => t.pnl)) : 0;
    const worstTrade = trades.length > 0 ? Math.min(...trades.map((t) => t.pnl)) : 0;

    return { wins, losses, total, winRate, totalProfit, avgProfit, profitFactor, bySymbol, byType, byCity, avgDuration, bestTrade, worstTrade };
  }, [trades]);

  // Exportar dados
  const exportJSON = () => {
    const data = {
      exportDate: new Date().toISOString(),
      analysis: analysis,
      trades: trades,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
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
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 hover:bg-slate-800 rounded-lg transition">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-3xl font-bold text-white">Analytics</h1>
              <p className="text-sm text-slate-400 mt-1">Análise completa de operações e estratégias</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={exportJSON} className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 rounded-lg transition flex items-center gap-2">
              <Download className="w-4 h-4" />
              Export JSON
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* KPIs Principais */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <KPICard label="Total Trades" value={analysis.total} color="cyan" icon="📊" />
          <KPICard label="Win Rate" value={`${analysis.winRate.toFixed(1)}%`} color={analysis.winRate >= 50 ? 'emerald' : 'red'} icon="🎯" />
          <KPICard label="P&L Total" value={`$${analysis.totalProfit.toFixed(2)}`} color={analysis.totalProfit >= 0 ? 'emerald' : 'red'} icon="💰" />
          <KPICard label="Profit Factor" value={analysis.profitFactor.toFixed(2)} color={analysis.profitFactor > 1 ? 'emerald' : 'red'} icon="📈" />
        </div>

        {/* Análise por Símbolo */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6 mb-8">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            Performance por Símbolo
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  <th className="text-left p-3 text-slate-400">Símbolo</th>
                  <th className="text-center p-3 text-slate-400">Trades</th>
                  <th className="text-center p-3 text-slate-400">Wins</th>
                  <th className="text-center p-3 text-slate-400">Losses</th>
                  <th className="text-center p-3 text-slate-400">Win Rate</th>
                  <th className="text-right p-3 text-slate-400">P&L</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(analysis.bySymbol)
                  .sort((a, b) => b[1].profit - a[1].profit)
                  .map(([symbol, data]) => (
                    <tr key={symbol} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                      <td className="p-3 font-semibold">{symbol}</td>
                      <td className="p-3 text-center">{data.count}</td>
                      <td className="p-3 text-center text-emerald-400">{data.wins}</td>
                      <td className="p-3 text-center text-red-400">{data.losses}</td>
                      <td className="p-3 text-center text-cyan-400">{((data.wins / data.count) * 100).toFixed(1)}%</td>
                      <td className={`p-3 text-right font-semibold ${data.profit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        ${data.profit.toFixed(2)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Análise Tipo BUY vs SELL */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
            <h3 className="font-bold mb-4 flex items-center gap-2">
              <PieChartIcon className="w-5 h-5 text-emerald-400" />
              BUY vs SELL
            </h3>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-2">
                  <span className="text-slate-400">BUY Trades</span>
                  <span className={`font-semibold ${analysis.byType.buy >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>${analysis.byType.buy.toFixed(2)}</span>
                </div>
                <div className="bg-slate-700/50 rounded-full h-2 overflow-hidden">
                  <div className={`h-full ${analysis.byType.buy >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`} style={{ width: '60%' }} />
                </div>
                <p className="text-xs text-slate-500 mt-1">{analysis.byType.buyCount} operações</p>
              </div>
              <div>
                <div className="flex justify-between mb-2">
                  <span className="text-slate-400">SELL Trades</span>
                  <span className={`font-semibold ${analysis.byType.sell >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>${analysis.byType.sell.toFixed(2)}</span>
                </div>
                <div className="bg-slate-700/50 rounded-full h-2 overflow-hidden">
                  <div className={`h-full ${analysis.byType.sell >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`} style={{ width: '40%' }} />
                </div>
                <p className="text-xs text-slate-500 mt-1">{analysis.byType.sellCount} operações</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
            <h3 className="font-bold mb-4 flex items-center gap-2">
              <LineChart className="w-5 h-5 text-blue-400" />
              Performance Geral
            </h3>
            <div className="space-y-3">
              <div>
                <p className="text-slate-400 text-sm">Melhor Trade</p>
                <p className="text-2xl font-bold text-emerald-400">${analysis.bestTrade.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Pior Trade</p>
                <p className="text-2xl font-bold text-red-400">${analysis.worstTrade.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Duração Média</p>
                <p className="text-2xl font-bold text-cyan-400">{analysis.avgDuration}m</p>
              </div>
            </div>
          </div>
        </div>

        {/* Análise por Cidade */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6 mb-8">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Filter className="w-5 h-5 text-purple-400" />
            Análise por Cidade
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(analysis.byCity)
              .sort((a, b) => b[1].profit - a[1].profit)
              .map(([city, data]) => (
                <div key={city} className="bg-slate-700/30 rounded-lg p-4 border border-slate-600/50">
                  <p className="font-semibold mb-3">{city}</p>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Operações:</span>
                      <span className="text-white">{data.count}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">P&L:</span>
                      <span className={data.profit >= 0 ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>${data.profit.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* Detalhes Adicionais */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6 mb-8">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            Resumo Estatístico
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="bg-slate-700/30 rounded-lg p-4">
              <p className="text-slate-400 mb-2">Taxa de Vitória</p>
              <div className="flex items-baseline gap-2">
                <p className="text-3xl font-bold text-cyan-400">{analysis.winRate.toFixed(1)}</p>
                <span className="text-slate-500">%</span>
              </div>
              <p className="text-xs text-slate-500 mt-2">{analysis.wins} vitórias em {analysis.total} trades</p>
            </div>
            <div className="bg-slate-700/30 rounded-lg p-4">
              <p className="text-slate-400 mb-2">Ticket Médio</p>
              <div className="flex items-baseline gap-2">
                <p className={`text-3xl font-bold ${analysis.avgProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>${analysis.avgProfit.toFixed(2)}</p>
              </div>
              <p className="text-xs text-slate-500 mt-2">Lucro médio por trade</p>
            </div>
            <div className="bg-slate-700/30 rounded-lg p-4">
              <p className="text-slate-400 mb-2">Profit Factor</p>
              <div className="flex items-baseline gap-2">
                <p className={`text-3xl font-bold ${analysis.profitFactor > 1 ? 'text-emerald-400' : 'text-red-400'}`}>{analysis.profitFactor.toFixed(2)}</p>
              </div>
              <p className="text-xs text-slate-500 mt-2">Lucros / Perdas</p>
            </div>
          </div>
        </div>

        {/* Insights */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-lg font-bold mb-4">Insights</h2>
          <div className="space-y-3">
            {analysis.winRate >= 60 && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-emerald-400 text-sm flex items-start gap-2">
                <span>✓</span>
                <div>
                  <p className="font-semibold">Win Rate Excelente</p>
                  <p className="text-xs mt-1">Seu win rate está acima de 60%. Estratégia está funcionando muito bem!</p>
                </div>
              </div>
            )}
            {analysis.profitFactor > 1.5 && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-emerald-400 text-sm flex items-start gap-2">
                <span>✓</span>
                <div>
                  <p className="font-semibold">Profit Factor Saudável</p>
                  <p className="text-xs mt-1">Profit factor acima de 1.5. Você está ganhando mais do que perdendo.</p>
                </div>
              </div>
            )}
            {analysis.winRate < 50 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-amber-400 text-sm flex items-start gap-2">
                <span>⚠️</span>
                <div>
                  <p className="font-semibold">Win Rate Abaixo de 50%</p>
                  <p className="text-xs mt-1">Ajuste sua estratégia. Win rate abaixo de 50% pode comprometer resultados.</p>
                </div>
              </div>
            )}
            {Object.values(analysis.bySymbol).some((s) => s.profit > 200) && (
              <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 text-blue-400 text-sm flex items-start gap-2">
                <span>📈</span>
                <div>
                  <p className="font-semibold">Símbolo com Alto Lucro</p>
                  <p className="text-xs mt-1">Você tem símbolos altamente lucrativos. Considere concentrar mais recursos neles.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KPICard({ label, value, color, icon }: { label: string; value: string | number; color: string; icon: string }) {
  const bgColor =
    color === 'cyan'
      ? 'bg-cyan-500/10 border-cyan-500/20'
      : color === 'emerald'
        ? 'bg-emerald-500/10 border-emerald-500/20'
        : color === 'red'
          ? 'bg-red-500/10 border-red-500/20'
          : 'bg-slate-800/50 border-slate-700/50';

  const textColor = color === 'cyan' ? 'text-cyan-400' : color === 'emerald' ? 'text-emerald-400' : color === 'red' ? 'text-red-400' : 'text-slate-300';

  return (
    <div className={`p-4 rounded-lg border ${bgColor}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-lg">{icon}</span>
        <p className="text-xs text-slate-400">{label}</p>
      </div>
      <p className={`text-2xl font-bold ${textColor}`}>{value}</p>
    </div>
  );
}
