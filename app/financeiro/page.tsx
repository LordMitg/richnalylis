'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Filter, TrendingUp, TrendingDown, DollarSign, Percent, Calendar, Eye, EyeOff, BarChart3, PieChart } from 'lucide-react';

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
  duration: number; // minutos
}

export default function FinanceiroPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);

  const [trades, setTrades] = useState<Trade[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');
  const [filterPeriod, setFilterPeriod] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [sortBy, setSortBy] = useState<'date' | 'pnl' | 'symbol'>('date');
  const [showPnl, setShowPnl] = useState(true);
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null);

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

  // Carregar trades simulados
  useEffect(() => {
    if (!isAuthenticated) return;

    try {
      setIsLoading(true);
      
      // Gerar dados simulados de trades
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
    } catch (error) {
      console.error('Erro ao carregar trades:', error);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  // Filtrar trades
  const filteredTrades = useMemo(() => {
    let filtered = trades;

    // Filtro por resultado
    if (filterType !== 'ALL') {
      filtered = filtered.filter((t) => t.result === filterType);
    }

    // Filtro por período
    const now = new Date();
    const filterDate = new Date();
    if (filterPeriod === 'today') filterDate.setDate(now.getDate());
    else if (filterPeriod === 'week') filterDate.setDate(now.getDate() - 7);
    else if (filterPeriod === 'month') filterDate.setDate(now.getDate() - 30);

    if (filterPeriod !== 'all') {
      filtered = filtered.filter((t) => new Date(t.date) >= filterDate);
    }

    // Ordenação
    if (sortBy === 'pnl') {
      filtered.sort((a, b) => b.pnl - a.pnl);
    } else if (sortBy === 'symbol') {
      filtered.sort((a, b) => a.symbol.localeCompare(b.symbol));
    } else {
      filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }

    return filtered;
  }, [trades, filterType, filterPeriod, sortBy]);

  // Calcular estatísticas
  const stats = useMemo(() => {
    const wins = trades.filter((t) => t.result === 'WIN').length;
    const losses = trades.filter((t) => t.result === 'LOSS').length;
    const total = trades.length;
    const winRate = total > 0 ? (wins / total) * 100 : 0;
    const totalProfit = trades.reduce((sum, t) => sum + t.pnl, 0);
    const avgProfit = total > 0 ? totalProfit / total : 0;
    const bestTrade = trades.length > 0 ? Math.max(...trades.map((t) => t.pnl)) : 0;
    const worstTrade = trades.length > 0 ? Math.min(...trades.map((t) => t.pnl)) : 0;
    const avgDuration = total > 0 ? Math.round(trades.reduce((sum, t) => sum + t.duration, 0) / total) : 0;

    return { wins, losses, total, winRate, totalProfit, avgProfit, bestTrade, worstTrade, avgDuration };
  }, [trades]);

  // Exportar dados
  const exportToCSV = () => {
    const headers = ['Data', 'Símbolo', 'Tipo', 'Entrada', 'Saída', 'Quantidade', 'P&L', 'P&L%', 'Resultado', 'Cidade', 'Comissão', 'Duração(min)'];
    const rows = filteredTrades.map((t) => [
      t.date,
      t.symbol,
      t.type,
      t.entry,
      t.exit,
      t.quantity,
      t.pnl.toFixed(2),
      t.pnlPercent.toFixed(2),
      t.result,
      t.city,
      t.commission.toFixed(2),
      t.duration,
    ]);

    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financeiro-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  // Exportar JSON
  const exportToJSON = () => {
    const data = {
      exportDate: new Date().toISOString(),
      period: filterPeriod,
      stats: stats,
      trades: filteredTrades,
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financeiro-${new Date().toISOString().split('T')[0]}.json`;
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
              <h1 className="text-3xl font-bold text-white">Financeiro</h1>
              <p className="text-sm text-slate-400 mt-1">Análise completa de P&L e histórico de operações</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={exportToCSV} className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 rounded-lg transition flex items-center gap-2">
              <Download className="w-4 h-4" />
              CSV
            </button>
            <button onClick={exportToJSON} className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 rounded-lg transition flex items-center gap-2">
              <Download className="w-4 h-4" />
              JSON
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard label="Total Trades" value={stats.total} icon="📊" color="cyan" />
          <StatCard label="Win Rate" value={`${stats.winRate.toFixed(1)}%`} icon="🎯" color={stats.winRate >= 50 ? 'emerald' : 'red'} />
          <StatCard label="P&L Total" value={`$${stats.totalProfit.toFixed(2)}`} icon="💰" color={stats.totalProfit >= 0 ? 'emerald' : 'red'} />
          <StatCard label="Ticket Médio" value={`$${stats.avgProfit.toFixed(2)}`} icon="📈" color={stats.avgProfit >= 0 ? 'emerald' : 'red'} />
        </div>

        {/* Detalhes */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
          <DetailBox label="Vitórias" value={stats.wins} subtext="operações" icon="🟢" color="emerald" />
          <DetailBox label="Derrotas" value={stats.losses} subtext="operações" icon="🔴" color="red" />
          <DetailBox label="Duração Média" value={`${stats.avgDuration}m`} subtext="por trade" icon="⏱️" color="blue" />
        </div>

        {/* Melhores e Piores Trades */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-8">
          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
            <p className="text-sm text-slate-400 mb-2">Melhor Trade</p>
            <p className="text-2xl font-bold text-emerald-400">${stats.bestTrade.toFixed(2)}</p>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
            <p className="text-sm text-slate-400 mb-2">Pior Trade</p>
            <p className="text-2xl font-bold text-red-400">${stats.worstTrade.toFixed(2)}</p>
          </div>
        </div>

        {/* Filtros */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 mb-8">
          <div className="flex flex-wrap gap-4 items-center">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <span className="text-sm text-slate-400">Resultado:</span>
              <select value={filterType} onChange={(e) => setFilterType(e.target.value as any)} className="px-3 py-1 bg-slate-700 border border-slate-600 rounded text-sm">
                <option value="ALL">Todos</option>
                <option value="WIN">Vitórias</option>
                <option value="LOSS">Derrotas</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400" />
              <span className="text-sm text-slate-400">Período:</span>
              <select value={filterPeriod} onChange={(e) => setFilterPeriod(e.target.value as any)} className="px-3 py-1 bg-slate-700 border border-slate-600 rounded text-sm">
                <option value="today">Hoje</option>
                <option value="week">Última Semana</option>
                <option value="month">Último Mês</option>
                <option value="all">Todos</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-slate-400" />
              <span className="text-sm text-slate-400">Ordenar:</span>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="px-3 py-1 bg-slate-700 border border-slate-600 rounded text-sm">
                <option value="date">Data</option>
                <option value="pnl">P&L</option>
                <option value="symbol">Símbolo</option>
              </select>
            </div>

            <button
              onClick={() => setShowPnl(!showPnl)}
              className="ml-auto px-3 py-1 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded text-sm transition flex items-center gap-2"
            >
              {showPnl ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              {showPnl ? 'Ocultar' : 'Mostrar'} P&L
            </button>
          </div>
        </div>

        {/* Tabela de Trades */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-700 bg-slate-700/50">
                  <th className="px-4 py-3 text-left text-sm font-semibold text-slate-400">Data</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-slate-400">Símbolo</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-slate-400">Tipo</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-slate-400">Entrada</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-slate-400">Saída</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-slate-400">Qtd</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-slate-400">Comissão</th>
                  {showPnl && <th className="px-4 py-3 text-right text-sm font-semibold text-slate-400">P&L</th>}
                  {showPnl && <th className="px-4 py-3 text-right text-sm font-semibold text-slate-400">%</th>}
                  <th className="px-4 py-3 text-left text-sm font-semibold text-slate-400">Cidade</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-slate-400">Status</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={showPnl ? 11 : 9} className="px-4 py-8 text-center text-slate-400">
                      Carregando...
                    </td>
                  </tr>
                ) : filteredTrades.length > 0 ? (
                  filteredTrades.map((trade) => (
                    <tr key={trade.id} className="border-b border-slate-700/50 hover:bg-slate-700/20 transition">
                      <td className="px-4 py-3 text-sm text-slate-300">{new Date(trade.date).toLocaleDateString('pt-BR')}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-white">{trade.symbol}</td>
                      <td className="px-4 py-3 text-sm">
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${trade.type === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                          {trade.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-right text-slate-300">${trade.entry.toFixed(2)}</td>
                      <td className="px-4 py-3 text-sm text-right text-slate-300">${trade.exit.toFixed(2)}</td>
                      <td className="px-4 py-3 text-sm text-right text-slate-300">{trade.quantity}</td>
                      <td className="px-4 py-3 text-sm text-right text-slate-300">${trade.commission.toFixed(2)}</td>
                      {showPnl && (
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${trade.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          ${trade.pnl.toFixed(2)}
                        </td>
                      )}
                      {showPnl && (
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${trade.pnlPercent >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {trade.pnlPercent >= 0 ? '+' : ''}{trade.pnlPercent.toFixed(2)}%
                        </td>
                      )}
                      <td className="px-4 py-3 text-sm text-slate-400">{trade.city}</td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`px-2 py-1 rounded text-xs font-semibold ${
                            trade.result === 'WIN'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : trade.result === 'LOSS'
                                ? 'bg-red-500/20 text-red-400'
                                : 'bg-slate-600/20 text-slate-400'
                          }`}
                        >
                          {trade.result === 'WIN' ? '✓' : trade.result === 'LOSS' ? '✗' : '−'}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={showPnl ? 11 : 9} className="px-4 py-8 text-center text-slate-400">
                      Nenhum trade encontrado
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Resumo */}
        <div className="mt-8 bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-lg font-bold mb-4">Resumo do Período</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-slate-400">Trades no período:</p>
              <p className="text-xl font-bold text-cyan-400">{filteredTrades.length}</p>
            </div>
            <div>
              <p className="text-slate-400">P&L Período:</p>
              <p className={`text-xl font-bold ${filteredTrades.reduce((sum, t) => sum + t.pnl, 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                ${filteredTrades.reduce((sum, t) => sum + t.pnl, 0).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Comissões totais:</p>
              <p className="text-xl font-bold text-slate-300">${filteredTrades.reduce((sum, t) => sum + t.commission, 0).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-slate-400">Win rate período:</p>
              <p className={`text-xl font-bold ${(filteredTrades.filter((t) => t.result === 'WIN').length / (filteredTrades.length || 1)) * 100 >= 50 ? 'text-emerald-400' : 'text-red-400'}`}>
                {filteredTrades.length > 0 ? ((filteredTrades.filter((t) => t.result === 'WIN').length / filteredTrades.length) * 100).toFixed(1) : 0}%
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string | number; icon: string; color: string }) {
  const bgColor = color === 'cyan' ? 'bg-cyan-500/10 border-cyan-500/20' : 
                  color === 'emerald' ? 'bg-emerald-500/10 border-emerald-500/20' :
                  color === 'red' ? 'bg-red-500/10 border-red-500/20' :
                  'bg-slate-800/50 border-slate-700/50';
  
  const textColor = color === 'cyan' ? 'text-cyan-400' : 
                   color === 'emerald' ? 'text-emerald-400' :
                   color === 'red' ? 'text-red-400' :
                   'text-slate-300';

  return (
    <div className={`p-4 rounded-lg border ${bgColor}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-lg">{icon}</span>
        <p className="text-xs text-slate-400">{label}</p>
      </div>
      <p className={`text-lg font-bold ${textColor}`}>{value}</p>
    </div>
  );
}

function DetailBox({ label, value, subtext, icon, color }: { label: string; value: number | string; subtext: string; icon: string; color: string }) {
  const bgColor = color === 'emerald' ? 'bg-emerald-500/10 border-emerald-500/20' :
                  color === 'red' ? 'bg-red-500/10 border-red-500/20' :
                  color === 'blue' ? 'bg-blue-500/10 border-blue-500/20' :
                  'bg-slate-800/50 border-slate-700/50';
  
  const textColor = color === 'emerald' ? 'text-emerald-400' :
                   color === 'red' ? 'text-red-400' :
                   color === 'blue' ? 'text-blue-400' :
                   'text-slate-300';

  return (
    <div className={`p-6 rounded-lg border ${bgColor}`}>
      <p className="text-sm text-slate-400 mb-2">{icon} {label}</p>
      <p className={`text-3xl font-bold ${textColor} mb-1`}>{value}</p>
      <p className="text-xs text-slate-500">{subtext}</p>
    </div>
  );
}
