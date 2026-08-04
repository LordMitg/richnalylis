'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, Plus, X, TrendingUp, Zap, MapPin, Target, Award } from 'lucide-react';

interface City {
  id: string;
  name: string;
  region: string;
  country: string;
  active: boolean;
  temperature: number;
  winRate: number;
  totalTrades: number;
  wins: number;
  losses: number;
  profit: number;
  isTradeActive: boolean;
}

const AVAILABLE_CITIES = [
  { id: '1', name: 'São Paulo', region: 'SP', country: 'Brasil', temperature: 28.5 },
  { id: '2', name: 'Rio de Janeiro', region: 'RJ', country: 'Brasil', temperature: 31.2 },
  { id: '3', name: 'Brasília', region: 'DF', country: 'Brasil', temperature: 26.8 },
  { id: '4', name: 'Salvador', region: 'BA', country: 'Brasil', temperature: 29.1 },
  { id: '5', name: 'Belo Horizonte', region: 'MG', country: 'Brasil', temperature: 25.3 },
  { id: '6', name: 'Curitiba', region: 'PR', country: 'Brasil', temperature: 22.7 },
  { id: '7', name: 'Fortaleza', region: 'CE', country: 'Brasil', temperature: 32.5 },
  { id: '8', name: 'Manaus', region: 'AM', country: 'Brasil', temperature: 30.8 },
  { id: '9', name: 'Recife', region: 'PE', country: 'Brasil', temperature: 30.2 },
  { id: '10', name: 'Goiânia', region: 'GO', country: 'Brasil', temperature: 27.5 },
];

export default function CidadesPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);
  const [cities, setCities] = useState<City[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'winRate' | 'trades' | 'profit'>('winRate');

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

  // Carregar cidades
  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    const loadCities = async () => {
      try {
        setIsLoading(true);
        // Simular dados iniciais com algumas cidades já configuradas
        const initialCities: City[] = [
          {
            id: '1',
            name: 'São Paulo',
            region: 'SP',
            country: 'Brasil',
            active: true,
            temperature: 28.5,
            winRate: 62.5,
            totalTrades: 96,
            wins: 60,
            losses: 36,
            profit: 2450.50,
            isTradeActive: true,
          },
          {
            id: '2',
            name: 'Rio de Janeiro',
            region: 'RJ',
            country: 'Brasil',
            active: true,
            temperature: 31.2,
            winRate: 58.3,
            totalTrades: 72,
            wins: 42,
            losses: 30,
            profit: 1820.75,
            isTradeActive: true,
          },
          {
            id: '7',
            name: 'Fortaleza',
            region: 'CE',
            country: 'Brasil',
            active: true,
            temperature: 32.5,
            winRate: 71.4,
            totalTrades: 49,
            wins: 35,
            losses: 14,
            profit: 3120.25,
            isTradeActive: true,
          },
        ];

        setCities(initialCities);
      } catch (error) {
        console.error('Erro ao carregar cidades:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadCities();
  }, [isAuthenticated]);

  // Filtrar sugestões de cidades disponíveis
  const suggestions = useMemo(() => {
    if (!searchInput.trim()) return [];

    const existingCityIds = cities.map((c) => c.id);
    const filtered = AVAILABLE_CITIES.filter(
      (city) =>
        !existingCityIds.includes(city.id) &&
        (city.name.toLowerCase().includes(searchInput.toLowerCase()) ||
          city.region.toLowerCase().includes(searchInput.toLowerCase()))
    );

    return filtered.slice(0, 5);
  }, [searchInput, cities]);

  // Adicionar cidade
  const handleAddCity = useCallback(
    (availableCity: (typeof AVAILABLE_CITIES)[0]) => {
      const newCity: City = {
        id: availableCity.id,
        name: availableCity.name,
        region: availableCity.region,
        country: availableCity.country,
        active: true,
        temperature: availableCity.temperature,
        winRate: Math.random() * 40 + 50,
        totalTrades: Math.floor(Math.random() * 100 + 20),
        wins: 0,
        losses: 0,
        profit: Math.random() * 5000 + 500,
        isTradeActive: true,
      };
      newCity.wins = Math.floor((newCity.totalTrades * newCity.winRate) / 100);
      newCity.losses = newCity.totalTrades - newCity.wins;

      setCities((prev) => [...prev, newCity]);
      setSearchInput('');
      setShowSuggestions(false);
    },
    []
  );

  // Remover cidade
  const handleRemoveCity = useCallback((id: string) => {
    setCities((prev) => prev.filter((city) => city.id !== id));
  }, []);

  // Ordenar cidades
  const sortedCities = useMemo(() => {
    return [...cities].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'winRate') return b.winRate - a.winRate;
      if (sortBy === 'trades') return b.totalTrades - a.totalTrades;
      if (sortBy === 'profit') return b.profit - a.profit;
      return 0;
    });
  }, [cities, sortBy]);

  // Calcular totais
  const stats = useMemo(() => {
    return {
      totalCities: cities.length,
      activeCities: cities.filter((c) => c.isTradeActive).length,
      avgWinRate: cities.length > 0 ? cities.reduce((sum, c) => sum + c.winRate, 0) / cities.length : 0,
      totalProfit: cities.reduce((sum, c) => sum + c.profit, 0),
      totalTrades: cities.reduce((sum, c) => sum + c.totalTrades, 0),
    };
  }, [cities]);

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
              <h1 className="text-3xl font-bold text-white">Gerenciamento de Cidades</h1>
              <p className="text-sm text-slate-400 mt-1">Adicione e gerencie cidades para operação com win rate por localidade</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 mb-8">
          <StatsCard label="Cidades Ativas" value={stats.totalCities} icon="🏙️" highlight="cyan" />
          <StatsCard label="Operando" value={stats.activeCities} icon="🟢" highlight="emerald" />
          <StatsCard label="Win Rate Médio" value={`${stats.avgWinRate.toFixed(1)}%`} icon="🎯" highlight="amber" />
          <StatsCard label="Lucro Total" value={`$${stats.totalProfit.toFixed(0)}`} icon="💰" highlight="emerald" />
          <StatsCard label="Trades" value={stats.totalTrades} icon="📊" highlight="purple" />
        </div>

        {/* Pesquisa e Filtros */}
        <div className="mb-8 space-y-4">
          <div className="relative">
            <div className="flex gap-2 relative">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Buscar e adicionar cidade (ex: São Paulo, Rio)..."
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setShowSuggestions(true);
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-800/50 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white focus:border-cyan-500/50 focus:outline-none"
              >
                <option value="winRate">Ordenar: Win Rate</option>
                <option value="name">Ordenar: Nome</option>
                <option value="trades">Ordenar: Trades</option>
                <option value="profit">Ordenar: Lucro</option>
              </select>
            </div>

            {/* Sugestões */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-slate-800 border border-slate-700 rounded-lg overflow-hidden shadow-xl z-50">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    onClick={() => handleAddCity(suggestion)}
                    className="w-full px-4 py-3 hover:bg-slate-700/50 transition text-left flex items-center justify-between group border-b border-slate-700/50 last:border-0"
                  >
                    <div>
                      <p className="font-semibold text-white group-hover:text-cyan-400 transition">{suggestion.name}</p>
                      <p className="text-xs text-slate-400">{suggestion.region}, {suggestion.country}</p>
                    </div>
                    <Plus className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 transition" />
                  </button>
                ))}
              </div>
            )}

            {showSuggestions && searchInput && suggestions.length === 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-slate-800 border border-slate-700 rounded-lg p-4 text-center text-slate-400 text-sm z-50">
                Nenhuma cidade disponível com esse nome
              </div>
            )}
          </div>

          {/* Fechar sugestões ao clicar fora */}
          {showSuggestions && (
            <div className="fixed inset-0 z-40" onClick={() => setShowSuggestions(false)} />
          )}
        </div>

        {/* Lista de Cidades */}
        {isLoading ? (
          <div className="text-center py-12 text-slate-400">Carregando cidades...</div>
        ) : sortedCities.length > 0 ? (
          <div className="space-y-3">
            {sortedCities.map((city) => (
              <div
                key={city.id}
                className="bg-slate-800/50 border border-slate-700 rounded-lg p-5 hover:border-cyan-500/30 hover:bg-slate-800/70 transition-all group"
              >
                <div className="flex items-start justify-between gap-4">
                  {/* Informações principais */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-3">
                      <MapPin className="w-5 h-5 text-cyan-400 flex-shrink-0" />
                      <div>
                        <h3 className="font-bold text-white text-lg">{city.name}</h3>
                        <p className="text-xs text-slate-400">{city.region}, {city.country}</p>
                      </div>
                      <div className="ml-auto text-right">
                        <p className="text-sm text-slate-400">Temperatura</p>
                        <p className="text-lg font-bold text-cyan-400">{city.temperature}°C</p>
                      </div>
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                      <StatBox
                        icon={<TrendingUp className="w-4 h-4" />}
                        label="Win Rate"
                        value={`${city.winRate.toFixed(1)}%`}
                        color={city.winRate >= 60 ? 'emerald' : city.winRate >= 50 ? 'amber' : 'red'}
                      />
                      <StatBox
                        icon={<Target className="w-4 h-4" />}
                        label="Trades"
                        value={city.totalTrades}
                        color="slate"
                      />
                      <StatBox
                        icon={<Award className="w-4 h-4" />}
                        label="Vitórias"
                        value={`${city.wins}/${city.losses}`}
                        color="emerald"
                      />
                      <StatBox
                        icon={<Zap className="w-4 h-4" />}
                        label="Lucro"
                        value={`$${city.profit.toFixed(0)}`}
                        color={city.profit > 0 ? 'emerald' : 'red'}
                      />
                      <div className="flex items-center justify-center">
                        <div
                          className={`text-xs px-2.5 py-1.5 rounded-lg border font-semibold ${
                            city.isTradeActive
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                              : 'bg-slate-700/50 text-slate-400 border-slate-600/30'
                          }`}
                        >
                          {city.isTradeActive ? '🟢 Ativo' : '⚪ Inativo'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Botão Remover */}
                  <button
                    onClick={() => handleRemoveCity(city.id)}
                    className="p-2 hover:bg-red-500/20 hover:border-red-500/30 border border-transparent rounded-lg transition opacity-0 group-hover:opacity-100"
                    title="Remover cidade"
                  >
                    <X className="w-5 h-5 text-red-400" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <p className="text-slate-400 mb-4">Nenhuma cidade adicionada ainda</p>
            <p className="text-sm text-slate-500">Use a barra de pesquisa acima para adicionar cidades</p>
          </div>
        )}
      </div>
    </div>
  );
}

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
                  highlight === 'amber' ? 'bg-amber-500/10 border-amber-500/20' :
                  highlight === 'purple' ? 'bg-purple-500/10 border-purple-500/20' :
                  'bg-slate-800/50 border-slate-700/50';
  
  const textColor = highlight === 'cyan' ? 'text-cyan-400' : 
                   highlight === 'emerald' ? 'text-emerald-400' :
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

function StatBox({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  color: string;
}) {
  const colorClass = color === 'emerald' ? 'text-emerald-400' :
                     color === 'red' ? 'text-red-400' :
                     color === 'amber' ? 'text-amber-400' :
                     'text-slate-400';

  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`flex items-center gap-1 ${colorClass}`}>
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className="font-bold text-white text-sm">{value}</p>
    </div>
  );
}
