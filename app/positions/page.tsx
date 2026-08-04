'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, TrendingUp, TrendingDown, Eye, EyeOff } from 'lucide-react';

interface PositionData {
  id: string;
  symbol: string;
  type: 'LONG' | 'SHORT' | 'FUTURES';
  entryPrice: number;
  currentPrice: number;
  quantity: number;
  leverage?: number;
  riskPercentage: number;
  targetPrice?: number;
  stopLoss?: number;
  createdAt: string;
  closedAt?: string;
  pnl: number;
  pnlPercentage: number;
  status: 'OPEN' | 'CLOSED' | 'PENDING';
  commission?: number;
  entryTime?: string;
  exitTime?: string;
  holdingTime?: string;
}

interface PositionStats {
  totalPositions: number;
  openPositions: number;
  closedPositions: number;
  totalPnL: number;
  totalPnLPercentage: number;
  wins: number;
  losses: number;
  winRate: number;
  averageWin: number;
  averageLoss: number;
  profitFactor: number;
  largestWin: number;
  largestLoss: number;
}

export default function PositionsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);
  const [activeTab, setActiveTab] = useState<'open' | 'closed'>('open');
  const [positions, setPositions] = useState<PositionData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'date' | 'pnl' | 'symbol'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [filterSymbol, setFilterSymbol] = useState('');
  const [showDetails, setShowDetails] = useState<Record<string, boolean>>({});

  // Verificar autenticação - APENAS na primeira vez
  useEffect(() => {
    if (authLoading) return; // Aguarda auth terminar de carregar
    
    if (!authCheckedRef.current) {
      authCheckedRef.current = true;
      if (!isAuthenticated) {
        router.push('/login');
      }
    }
  }, [authLoading, isAuthenticated, router]);

  // Carregar posições
  useEffect(() => {
    // Só carrega se estiver autenticado
    if (!isAuthenticated) {
      return;
    }

    const loadPositions = async () => {
      try {
        setIsLoading(true);
        // Simular dados para demo
        const mockPositions: PositionData[] = [
          {
            id: '1',
            symbol: 'SENSOR_01',
            type: 'LONG',
            entryPrice: 45.50,
            currentPrice: 47.80,
            quantity: 100,
            riskPercentage: 2.0,
            targetPrice: 50.00,
            stopLoss: 43.00,
            createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
            pnl: 230,
            pnlPercentage: 5.06,
            status: 'OPEN',
            commission: 20,
          },
          {
            id: '2',
            symbol: 'SENSOR_02',
            type: 'SHORT',
            entryPrice: 52.30,
            currentPrice: 50.20,
            quantity: 50,
            leverage: 2,
            riskPercentage: 3.5,
            stopLoss: 54.50,
            createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
            pnl: 105,
            pnlPercentage: 4.02,
            status: 'OPEN',
            commission: 15,
          },
          {
            id: '3',
            symbol: 'SENSOR_03',
            type: 'LONG',
            entryPrice: 38.70,
            currentPrice: 39.20,
            quantity: 200,
            riskPercentage: 1.5,
            targetPrice: 42.00,
            stopLoss: 37.50,
            createdAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
            pnl: 100,
            pnlPercentage: 1.29,
            status: 'OPEN',
            commission: 25,
          },
          // Posições Fechadas
          {
            id: '4',
            symbol: 'SENSOR_04',
            type: 'LONG',
            entryPrice: 41.00,
            currentPrice: 42.50,
            quantity: 150,
            riskPercentage: 2.0,
            closedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
            createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
            pnl: 225,
            pnlPercentage: 3.66,
            status: 'CLOSED',
            commission: 30,
            holdingTime: '3 dias',
          },
          {
            id: '5',
            symbol: 'SENSOR_05',
            type: 'SHORT',
            entryPrice: 55.80,
            currentPrice: 54.20,
            quantity: 80,
            riskPercentage: 2.5,
            closedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
            createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
            pnl: 128,
            pnlPercentage: 2.87,
            status: 'CLOSED',
            commission: 22,
            holdingTime: '3 dias',
          },
          {
            id: '6',
            symbol: 'SENSOR_01',
            type: 'LONG',
            entryPrice: 44.50,
            currentPrice: 43.80,
            quantity: 120,
            riskPercentage: 1.8,
            closedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
            createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(),
            pnl: -84,
            pnlPercentage: -1.58,
            status: 'CLOSED',
            commission: 28,
            holdingTime: '2 dias',
          },
        ];

        setPositions(mockPositions);
      } catch (error) {
        console.error('Erro ao carregar posições:', error);
      } finally {
        setIsLoading(false);
      }
    };

    if (isAuthenticated) {
      loadPositions();
    }
  }, [isAuthenticated]);

  // Calcular estatísticas
  const calculateStats = useCallback((positionsList: PositionData[]): PositionStats => {
    const closed = positionsList.filter((p) => p.status === 'CLOSED');
    const open = positionsList.filter((p) => p.status === 'OPEN');

    const wins = closed.filter((p) => p.pnl > 0);
    const losses = closed.filter((p) => p.pnl < 0);

    const totalWins = wins.reduce((sum, p) => sum + p.pnl, 0);
    const totalLosses = Math.abs(losses.reduce((sum, p) => sum + p.pnl, 0));

    return {
      totalPositions: positionsList.length,
      openPositions: open.length,
      closedPositions: closed.length,
      totalPnL: positionsList.reduce((sum, p) => sum + p.pnl, 0),
      totalPnLPercentage: positionsList.length > 0 ? (positionsList.reduce((sum, p) => sum + p.pnlPercentage, 0) / positionsList.length) : 0,
      wins: wins.length,
      losses: losses.length,
      winRate: closed.length > 0 ? (wins.length / closed.length) * 100 : 0,
      averageWin: wins.length > 0 ? totalWins / wins.length : 0,
      averageLoss: losses.length > 0 ? totalLosses / losses.length : 0,
      profitFactor: totalLosses > 0 ? totalWins / totalLosses : 0,
      largestWin: wins.length > 0 ? Math.max(...wins.map((p) => p.pnl)) : 0,
      largestLoss: losses.length > 0 ? Math.min(...losses.map((p) => p.pnl)) : 0,
    };
  }, []);

  // Filtrar e ordenar posições
  const getDisplayPositions = useCallback(() => {
    const filtered = positions
      .filter((p) => (activeTab === 'open' ? p.status === 'OPEN' : p.status === 'CLOSED'))
      .filter((p) => (filterSymbol ? p.symbol.includes(filterSymbol.toUpperCase()) : true));

    return filtered.sort((a, b) => {
      let compareValue = 0;
      if (sortBy === 'date') {
        compareValue = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      } else if (sortBy === 'pnl') {
        compareValue = b.pnl - a.pnl;
      } else if (sortBy === 'symbol') {
        compareValue = a.symbol.localeCompare(b.symbol);
      }

      return sortOrder === 'desc' ? compareValue : -compareValue;
    });
  }, [positions, activeTab, filterSymbol, sortBy, sortOrder]);

  const displayPositions = getDisplayPositions();
  const stats = calculateStats(activeTab === 'open' ? positions.filter((p) => p.status === 'OPEN') : positions.filter((p) => p.status === 'CLOSED'));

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
              <h1 className="text-3xl font-bold text-white">Posições de Trading</h1>
              <p className="text-sm text-slate-400 mt-1">Gerencie suas posições abertas e histórico de trades fechados</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3 mb-8">
          <StatsCard label="Total" value={stats.totalPositions} icon="📊" />
          <StatsCard label="Abertas" value={stats.openPositions} icon="📈" highlight="cyan" />
          <StatsCard label="Fechadas" value={stats.closedPositions} icon="✓" highlight="emerald" />
          <StatsCard 
            label="P&L Total" 
            value={`$${Math.abs(stats.totalPnL).toFixed(2)}`}
            icon={stats.totalPnL >= 0 ? '↑' : '↓'}
            highlight={stats.totalPnL >= 0 ? 'emerald' : 'red'}
          />
          <StatsCard 
            label="Win Rate" 
            value={`${stats.winRate.toFixed(1)}%`}
            icon="🎯"
            highlight="amber"
          />
          <StatsCard 
            label="Profit Factor" 
            value={stats.profitFactor.toFixed(2)}
            icon="⚡"
            highlight="purple"
          />
        </div>

        {/* Detailed Stats */}
        {activeTab === 'closed' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
            <DetailedStatsCard 
              label="Maior Ganho"
              value={`+$${stats.largestWin.toFixed(2)}`}
              color="emerald"
            />
            <DetailedStatsCard 
              label="Maior Perda"
              value={`-$${Math.abs(stats.largestLoss).toFixed(2)}`}
              color="red"
            />
            <DetailedStatsCard 
              label="Ticket Médio (Ganho)"
              value={`$${stats.averageWin.toFixed(2)}`}
              color="amber"
            />
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 mb-6 border-b border-slate-800">
          <TabButton active={activeTab === 'open'} onClick={() => setActiveTab('open')}>
            <TrendingUp className="w-4 h-4" />
            Posições Abertas ({stats.openPositions})
          </TabButton>
          <TabButton active={activeTab === 'closed'} onClick={() => setActiveTab('closed')}>
            ✓ Posições Fechadas ({stats.closedPositions})
          </TabButton>
        </div>

        {/* Controls */}
        <div className="flex gap-4 mb-6 flex-wrap">
          <input
            type="text"
            placeholder="Buscar por símbolo..."
            value={filterSymbol}
            onChange={(e) => setFilterSymbol(e.target.value)}
            className="px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="date">Ordenar: Data</option>
            <option value="pnl">Ordenar: P&L</option>
            <option value="symbol">Ordenar: Símbolo</option>
          </select>
          <button
            onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            className="px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white hover:border-cyan-500/50 transition"
          >
            {sortOrder === 'asc' ? '↑' : '↓'}
          </button>
        </div>

        {/* Positions Table */}
        {displayPositions.length > 0 ? (
          <div className="space-y-3">
            {displayPositions.map((position) => (
              <PositionRow
                key={position.id}
                position={position}
                isOpen={showDetails[position.id] || false}
                onToggle={() => setShowDetails((prev) => ({ ...prev, [position.id]: !prev[position.id] }))}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-12 text-slate-400">
            <p>Nenhuma posição {activeTab === 'open' ? 'aberta' : 'fechada'} encontrada</p>
          </div>
        )}
      </div>
    </div>
  );
}

// Componentes auxiliares
function StatsCard({
  label,
  value,
  icon,
  highlight,
}: {
  label: string;
  value: string | number;
  icon: string;
  highlight?: string;
}) {
  const bgColor = highlight === 'cyan' ? 'bg-cyan-500/10 border-cyan-500/20' : 
                  highlight === 'emerald' ? 'bg-emerald-500/10 border-emerald-500/20' :
                  highlight === 'red' ? 'bg-red-500/10 border-red-500/20' :
                  highlight === 'amber' ? 'bg-amber-500/10 border-amber-500/20' :
                  highlight === 'purple' ? 'bg-purple-500/10 border-purple-500/20' :
                  'bg-slate-800/50 border-slate-700/50';
  
  const textColor = highlight === 'cyan' ? 'text-cyan-400' : 
                   highlight === 'emerald' ? 'text-emerald-400' :
                   highlight === 'red' ? 'text-red-400' :
                   highlight === 'amber' ? 'text-amber-400' :
                   highlight === 'purple' ? 'text-purple-400' :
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

function DetailedStatsCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color: string;
}) {
  const colorClass = color === 'emerald' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                     color === 'red' ? 'bg-red-500/10 border-red-500/20 text-red-400' :
                     'bg-amber-500/10 border-amber-500/20 text-amber-400';

  return (
    <div className={`p-4 rounded-lg border ${colorClass}`}>
      <p className="text-xs text-slate-400 mb-1">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition border-b-2 ${
        active
          ? 'border-cyan-500 text-cyan-400'
          : 'border-transparent text-slate-400 hover:text-slate-300'
      }`}
    >
      {children}
    </button>
  );
}

function PositionRow({
  position,
  isOpen,
  onToggle,
}: {
  position: PositionData;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const isPositive = position.pnl >= 0;
  const typeColor = position.type === 'SHORT' ? 'text-red-400' : 'text-emerald-400';

  return (
    <div className="border border-slate-800 rounded-lg overflow-hidden bg-slate-800/30 hover:bg-slate-800/50 transition">
      <button onClick={onToggle} className="w-full p-4 text-left flex items-center justify-between">
        <div className="flex items-center gap-4 flex-1">
          <div className="w-10 h-10 rounded-lg bg-slate-700 flex items-center justify-center text-sm font-bold">
            {position.symbol.slice(-2)}
          </div>
          <div className="flex-1">
            <p className="font-semibold text-white">{position.symbol}</p>
            <p className={`text-xs ${typeColor}`}>{position.type} • {position.quantity} unidades</p>
          </div>
          <div className="text-right">
            <p className="font-semibold text-white">${position.entryPrice.toFixed(2)}</p>
            <p className="text-xs text-slate-400">Entrada</p>
          </div>
          <div className="text-right">
            <p className="font-semibold text-white">${position.currentPrice.toFixed(2)}</p>
            <p className="text-xs text-slate-400">Atual</p>
          </div>
          <div className={`text-right min-w-24 ${isPositive ? 'text-emerald-400' : 'text-red-400'}`}>
            <p className="font-bold text-lg">{isPositive ? '+' : ''}${position.pnl.toFixed(2)}</p>
            <p className="text-xs">{isPositive ? '+' : ''}{position.pnlPercentage.toFixed(2)}%</p>
          </div>
        </div>
        <div className="ml-4">{isOpen ? <EyeOff className="w-4 h-4 text-slate-400" /> : <Eye className="w-4 h-4 text-slate-400" />}</div>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-0 border-t border-slate-700 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          {position.stopLoss && (
            <div>
              <p className="text-xs text-slate-400 mb-1">Stop Loss</p>
              <p className="text-red-400 font-semibold">${position.stopLoss.toFixed(2)}</p>
            </div>
          )}
          {position.targetPrice && (
            <div>
              <p className="text-xs text-slate-400 mb-1">Target</p>
              <p className="text-emerald-400 font-semibold">${position.targetPrice.toFixed(2)}</p>
            </div>
          )}
          {position.commission && (
            <div>
              <p className="text-xs text-slate-400 mb-1">Comissão</p>
              <p className="text-slate-300 font-semibold">${position.commission.toFixed(2)}</p>
            </div>
          )}
          {position.holdingTime && (
            <div>
              <p className="text-xs text-slate-400 mb-1">Tempo</p>
              <p className="text-slate-300 font-semibold">{position.holdingTime}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
