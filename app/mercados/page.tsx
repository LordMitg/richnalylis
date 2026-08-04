'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, RefreshCw, TrendingUp, TrendingDown, Zap, AlertCircle, CheckCircle, Filter, Search, BarChart3, Flame, Cloud } from 'lucide-react';

interface Market {
  id: string;
  title: string;
  description: string;
  type: 'TEMPERATURE' | 'PREDICTION';
  category: string;
  currentPrice: number;
  probability: number;
  volume24h: number;
  liquidity: string;
  yesBid: number;
  yesAsk: number;
  noBid: number;
  noAsk: number;
  spread: number;
  createdAt: string;
  expiresAt: string;
  quality: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR';
  signal: 'BUY' | 'SELL' | 'NEUTRAL';
  confidence: number;
  recommendation: string;
}

export default function MercadosPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);

  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'TEMPERATURE' | 'PREDICTION'>('ALL');
  const [filterQuality, setFilterQuality] = useState<'ALL' | 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'probability' | 'volume' | 'spread' | 'confidence'>('confidence');
  const [selectedMarket, setSelectedMarket] = useState<Market | null>(null);
  const [showOpenPosition, setShowOpenPosition] = useState(false);
  const [positionType, setPositionType] = useState<'YES' | 'NO'>('YES');
  const [positionAmount, setPositionAmount] = useState(100);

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

  // Carregar mercados simulados
  useEffect(() => {
    if (!isAuthenticated) return;

    const loadMarkets = async () => {
      setLoading(true);
      // Simular delay de API
      await new Promise(resolve => setTimeout(resolve, 800));

      const simulatedMarkets: Market[] = [
        {
          id: '1',
          title: 'Temperatura em São Paulo acima de 30°C em Agosto?',
          description: 'Prevê se a temperatura máxima média em São Paulo será acima de 30°C durante agosto',
          type: 'TEMPERATURE',
          category: 'São Paulo',
          currentPrice: 72,
          probability: 72,
          volume24h: 125000,
          liquidity: 'High',
          yesBid: 71.5,
          yesAsk: 72.5,
          noBid: 27.5,
          noAsk: 28.5,
          spread: 1.0,
          createdAt: '2025-07-15',
          expiresAt: '2025-09-01',
          quality: 'EXCELLENT',
          signal: 'BUY',
          confidence: 94,
          recommendation: 'Forte indicação de compra em YES - modelo meteorológico indica 72% de chance',
        },
        {
          id: '2',
          title: 'Temperatura no Rio acima de 35°C em Agosto?',
          description: 'Prevê se haverá dias com temperatura acima de 35°C no Rio de Janeiro',
          type: 'TEMPERATURE',
          category: 'Rio de Janeiro',
          currentPrice: 68,
          probability: 68,
          volume24h: 98000,
          liquidity: 'High',
          yesBid: 67.8,
          yesAsk: 68.2,
          noBid: 31.8,
          noAsk: 32.2,
          spread: 0.4,
          createdAt: '2025-07-16',
          expiresAt: '2025-09-01',
          quality: 'EXCELLENT',
          signal: 'BUY',
          confidence: 91,
          recommendation: 'Excelente spread (0.4%). Probabilidade validada por modelo climático.',
        },
        {
          id: '3',
          title: 'Qual será a temperatura máxima em Fortaleza?',
          description: 'Prediction: Temperatura máxima média em Fortaleza (Ago) será entre 32-34°C',
          type: 'PREDICTION',
          category: 'Fortaleza',
          currentPrice: 45,
          probability: 45,
          volume24h: 67000,
          liquidity: 'Medium',
          yesBid: 44.5,
          yesAsk: 45.5,
          noBid: 54.5,
          noAsk: 55.5,
          spread: 1.0,
          createdAt: '2025-07-18',
          expiresAt: '2025-09-01',
          quality: 'GOOD',
          signal: 'NEUTRAL',
          confidence: 62,
          recommendation: 'Mercado bem distribuído. Observar mais dados antes de posição.',
        },
        {
          id: '4',
          title: 'Temperatura em Brasília acima de 28°C?',
          description: 'Prevê se temperatura máxima em Brasília ultrapassará 28°C em agosto',
          type: 'TEMPERATURE',
          category: 'Brasília',
          currentPrice: 59,
          probability: 59,
          volume24h: 45000,
          liquidity: 'Medium',
          yesBid: 58.5,
          yesAsk: 59.5,
          noBid: 40.5,
          noAsk: 41.5,
          spread: 1.0,
          createdAt: '2025-07-17',
          expiresAt: '2025-09-01',
          quality: 'GOOD',
          signal: 'BUY',
          confidence: 78,
          recommendation: 'Bom potencial. Preço justo baseado em dados climáticos.',
        },
        {
          id: '5',
          title: 'Onda de calor em agosto na região Sudeste?',
          description: 'Prediction: Haverá onda de calor (>32°C por 5+ dias consecutivos) na região',
          type: 'PREDICTION',
          category: 'Sudeste',
          currentPrice: 81,
          probability: 81,
          volume24h: 156000,
          liquidity: 'Very High',
          yesBid: 80.8,
          yesAsk: 81.2,
          noBid: 18.8,
          noAsk: 19.2,
          spread: 0.4,
          createdAt: '2025-07-19',
          expiresAt: '2025-09-01',
          quality: 'EXCELLENT',
          signal: 'BUY',
          confidence: 96,
          recommendation: 'Maior confiança do portfólio. Spread mínimo, volume alto. FORTE COMPRA.',
        },
        {
          id: '6',
          title: 'Temperatura em Salvador > 33°C?',
          description: 'Prevê se a temperatura máxima média será superior a 33°C',
          type: 'TEMPERATURE',
          category: 'Salvador',
          currentPrice: 75,
          probability: 75,
          volume24h: 89000,
          liquidity: 'Medium',
          yesBid: 74.5,
          yesAsk: 75.5,
          noBid: 24.5,
          noAsk: 25.5,
          spread: 1.0,
          createdAt: '2025-07-20',
          expiresAt: '2025-09-01',
          quality: 'EXCELLENT',
          signal: 'BUY',
          confidence: 89,
          recommendation: 'Preço alinhado com expectativa. Bom entry point.',
        },
        {
          id: '7',
          title: 'Temperatura Máxima em Manaus: 34-36°C?',
          description: 'Prediction: Temperatura máxima média em Manaus será entre 34-36°C',
          type: 'PREDICTION',
          category: 'Manaus',
          currentPrice: 38,
          probability: 38,
          volume24h: 52000,
          liquidity: 'Low-Medium',
          yesBid: 37.2,
          yesAsk: 38.8,
          noBid: 61.2,
          noAsk: 62.8,
          spread: 1.6,
          createdAt: '2025-07-21',
          expiresAt: '2025-09-01',
          quality: 'FAIR',
          signal: 'SELL',
          confidence: 41,
          recommendation: 'Spread elevado (1.6%). Liquidez baixa. Evitar ou esperar melhora.',
        },
        {
          id: '8',
          title: 'Recorde de temperatura em Curitiba?',
          description: 'Prevê se haverá novo recorde de temperatura em Curitiba durante agosto',
          type: 'TEMPERATURE',
          category: 'Curitiba',
          currentPrice: 22,
          probability: 22,
          volume24h: 34000,
          liquidity: 'Low',
          yesBid: 21.0,
          yesAsk: 23.0,
          noBid: 77.0,
          noAsk: 79.0,
          spread: 2.0,
          createdAt: '2025-07-22',
          expiresAt: '2025-09-01',
          quality: 'POOR',
          signal: 'NEUTRAL',
          confidence: 28,
          recommendation: 'Liquidez muito baixa. Spread alto (2.0%). Não recomendado.',
        },
      ];

      setMarkets(simulatedMarkets);
      setLoading(false);
    };

    loadMarkets();
  }, [isAuthenticated]);

  // Filtrar mercados
  const filteredMarkets = useMemo(() => {
    let filtered = markets;

    if (filterType !== 'ALL') {
      filtered = filtered.filter((m) => m.type === filterType);
    }

    if (filterQuality !== 'ALL') {
      filtered = filtered.filter((m) => m.quality === filterQuality);
    }

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (m) =>
          m.title.toLowerCase().includes(search) ||
          m.description.toLowerCase().includes(search) ||
          m.category.toLowerCase().includes(search)
      );
    }

    // Filtrar apenas boas oportunidades (signal BUY ou NEUTRAL com boa confiança)
    filtered = filtered.filter((m) => m.signal !== 'SELL' || m.confidence < 40);

    // Ordenar
    return filtered.sort((a, b) => {
      if (sortBy === 'confidence') return b.confidence - a.confidence;
      if (sortBy === 'probability') return Math.abs(b.probability - 50) - Math.abs(a.probability - 50);
      if (sortBy === 'volume') return b.volume24h - a.volume24h;
      if (sortBy === 'spread') return a.spread - b.spread;
      return 0;
    });
  }, [markets, filterType, filterQuality, searchTerm, sortBy]);

  // Abrir posição
  const openPosition = async () => {
    if (!selectedMarket) return;

    console.log(`[Posição aberta] Mercado: ${selectedMarket.id}, Tipo: ${positionType}, Valor: $${positionAmount}`);
    alert(`Posição ${positionType} aberta com sucesso!\nMercado: ${selectedMarket.title}\nValor: $${positionAmount}`);
    setShowOpenPosition(false);
    setSelectedMarket(null);
  };

  const getQualityColor = (quality: string) => {
    switch (quality) {
      case 'EXCELLENT':
        return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
      case 'GOOD':
        return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20';
      case 'FAIR':
        return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
      case 'POOR':
        return 'text-red-400 bg-red-500/10 border-red-500/20';
      default:
        return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
    }
  };

  const getSignalColor = (signal: string) => {
    if (signal === 'BUY') return 'text-emerald-400';
    if (signal === 'SELL') return 'text-red-400';
    return 'text-slate-400';
  };

  const getTypeIcon = (type: string) => {
    return type === 'TEMPERATURE' ? <Flame className="w-4 h-4" /> : <Cloud className="w-4 h-4" />;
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
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="p-2 hover:bg-slate-800 rounded-lg transition">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-3xl font-bold text-white">Mercados do Polymarket</h1>
                <p className="text-sm text-slate-400 mt-1">Temperatura & Prediction Markets - Oportunidades de Trading</p>
              </div>
            </div>
            <button className="px-4 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 border border-cyan-500/30 rounded-lg transition flex items-center gap-2">
              <RefreshCw className="w-4 h-4" />
              Atualizar
            </button>
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="px-3 py-1 bg-slate-700/50 border border-slate-600 rounded-lg text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                <option value="ALL">Todos os Tipos</option>
                <option value="TEMPERATURE">Temperatura</option>
                <option value="PREDICTION">Prediction</option>
              </select>

              <select
                value={filterQuality}
                onChange={(e) => setFilterQuality(e.target.value as any)}
                className="px-3 py-1 bg-slate-700/50 border border-slate-600 rounded-lg text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                <option value="ALL">Todas as Qualidades</option>
                <option value="EXCELLENT">Excelente</option>
                <option value="GOOD">Bom</option>
                <option value="FAIR">Aceitável</option>
                <option value="POOR">Pobre</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-3 py-1 bg-slate-700/50 border border-slate-600 rounded-lg text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                <option value="confidence">Ordenar por Confiança</option>
                <option value="probability">Ordenar por Probabilidade</option>
                <option value="volume">Ordenar por Volume</option>
                <option value="spread">Ordenar por Spread</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Procurar mercados por cidade, tipo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />
          </div>
        </div>

        {/* Estatísticas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatCard label="Mercados Encontrados" value={filteredMarkets.length} color="cyan" />
          <StatCard label="Boas Oportunidades" value={filteredMarkets.filter((m) => m.signal === 'BUY').length} color="emerald" />
          <StatCard label="Temperatura" value={filteredMarkets.filter((m) => m.type === 'TEMPERATURE').length} color="orange" />
          <StatCard label="Prediction" value={filteredMarkets.filter((m) => m.type === 'PREDICTION').length} color="blue" />
        </div>

        {/* Mercados Grid */}
        {loading ? (
          <div className="text-center py-12 text-slate-400">
            <p>Carregando mercados...</p>
          </div>
        ) : filteredMarkets.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredMarkets.map((market) => (
              <div
                key={market.id}
                className="bg-slate-800/50 border border-slate-700 rounded-lg p-5 hover:border-cyan-500/50 transition cursor-pointer"
                onClick={() => {
                  setSelectedMarket(market);
                  setShowOpenPosition(true);
                }}
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2 flex-1">
                    <div className="p-2 bg-slate-700/50 rounded-lg">{getTypeIcon(market.type)}</div>
                    <div className="flex-1">
                      <h3 className="font-bold text-white text-sm">{market.title}</h3>
                      <p className="text-xs text-slate-400">{market.category}</p>
                    </div>
                  </div>
                  <div className={`px-2 py-1 rounded-lg border text-xs font-semibold ${getQualityColor(market.quality)}`}>{market.quality}</div>
                </div>

                {/* Preço e Probabilidade */}
                <div className="grid grid-cols-3 gap-2 mb-3 pb-3 border-b border-slate-700/50">
                  <div>
                    <p className="text-xs text-slate-400">Preço</p>
                    <p className="text-lg font-bold text-cyan-400">${market.currentPrice.toFixed(0)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Probabilidade</p>
                    <p className="text-lg font-bold text-emerald-400">{market.probability}%</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Volume 24h</p>
                    <p className="text-lg font-bold text-blue-400">${(market.volume24h / 1000).toFixed(0)}k</p>
                  </div>
                </div>

                {/* Bid/Ask e Spread */}
                <div className="grid grid-cols-2 gap-2 mb-3 pb-3 border-b border-slate-700/50 text-xs">
                  <div>
                    <p className="text-slate-400">YES</p>
                    <p className="text-slate-300">${market.yesBid.toFixed(1)} / ${market.yesAsk.toFixed(1)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">NO</p>
                    <p className="text-slate-300">${market.noBid.toFixed(1)} / ${market.noAsk.toFixed(1)}</p>
                  </div>
                </div>

                {/* Spread e Confiança */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Spread:</span>
                    <span className={`text-xs font-semibold ${market.spread <= 0.5 ? 'text-emerald-400' : market.spread <= 1.0 ? 'text-amber-400' : 'text-red-400'}`}>
                      {market.spread.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-semibold text-amber-400">{market.confidence}%</span>
                  </div>
                </div>

                {/* Signal e Recomendação */}
                <div className={`p-2 rounded-lg mb-3 ${market.signal === 'BUY' ? 'bg-emerald-500/10 border border-emerald-500/20' : 'bg-slate-700/30 border border-slate-600'}`}>
                  <div className="flex items-center gap-2 mb-1">
                    {market.signal === 'BUY' ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-slate-400" />}
                    <span className={`text-xs font-semibold ${getSignalColor(market.signal)}`}>{market.signal}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-tight">{market.recommendation}</p>
                </div>

                {/* Action Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMarket(market);
                    setShowOpenPosition(true);
                  }}
                  disabled={market.signal === 'SELL'}
                  className={`w-full py-2 rounded-lg font-semibold text-sm transition flex items-center justify-center gap-2 ${
                    market.signal === 'SELL'
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                      : 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 border border-cyan-500/30'
                  }`}
                >
                  <TrendingUp className="w-4 h-4" />
                  Abrir Posição
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <AlertCircle className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400">Nenhum mercado encontrado com os filtros selecionados</p>
          </div>
        )}
      </div>

      {/* Modal de Posição */}
      {showOpenPosition && selectedMarket && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-lg max-w-md w-full p-6">
            <h2 className="text-xl font-bold mb-4">{selectedMarket.title}</h2>
            
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm text-slate-400 mb-2">Tipo de Posição</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPositionType('YES')}
                    className={`flex-1 py-2 rounded-lg font-semibold transition ${
                      positionType === 'YES'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-700/30 text-slate-400 border border-slate-600'
                    }`}
                  >
                    YES (${selectedMarket.yesAsk.toFixed(1)})
                  </button>
                  <button
                    onClick={() => setPositionType('NO')}
                    className={`flex-1 py-2 rounded-lg font-semibold transition ${
                      positionType === 'NO'
                        ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                        : 'bg-slate-700/30 text-slate-400 border border-slate-600'
                    }`}
                  >
                    NO (${selectedMarket.noAsk.toFixed(1)})
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-2">Valor da Posição ($)</label>
                <input
                  type="number"
                  value={positionAmount}
                  onChange={(e) => setPositionAmount(Math.max(10, parseInt(e.target.value) || 10))}
                  min="10"
                  max="10000"
                  className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="bg-slate-700/30 rounded-lg p-3 text-sm text-slate-300">
                <p className="mb-2">
                  <span className="text-slate-400">Custo da Posição:</span> ${(positionAmount * (positionType === 'YES' ? selectedMarket.yesAsk : selectedMarket.noAsk) / 100).toFixed(2)}
                </p>
                <p>
                  <span className="text-slate-400">Lucro Potencial:</span> ${(positionAmount - (positionAmount * (positionType === 'YES' ? selectedMarket.yesAsk : selectedMarket.noAsk) / 100)).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setShowOpenPosition(false)}
                className="flex-1 py-2 bg-slate-700/30 text-slate-400 rounded-lg font-semibold hover:bg-slate-700 transition"
              >
                Cancelar
              </button>
              <button
                onClick={openPosition}
                className="flex-1 py-2 bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 rounded-lg font-semibold hover:bg-cyan-500/30 transition"
              >
                Abrir Posição
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  const bgColor =
    color === 'cyan'
      ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'
      : color === 'emerald'
        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
        : color === 'orange'
          ? 'bg-orange-500/10 border-orange-500/20 text-orange-400'
          : 'bg-blue-500/10 border-blue-500/20 text-blue-400';

  return (
    <div className={`p-3 rounded-lg border ${bgColor}`}>
      <p className="text-xs opacity-75">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}
