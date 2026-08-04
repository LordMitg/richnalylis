'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Cloud, CloudRain, Sun, Wind, Droplets, Eye, MapPin, TrendingUp, AlertTriangle } from 'lucide-react';

interface CityWeatherData {
  id: string;
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  temperature: number;
  temperatureMin: number;
  temperatureMax: number;
  humidity: number;
  windSpeed: number;
  windDirection: string;
  precipitation: number;
  condition: 'clear' | 'cloudy' | 'rainy' | 'stormy';
  visibility: number;
  pressure: number;
  feelsLike: number;
  uvIndex: number;
  lastUpdated: string;
  isTradeActive: boolean;
}

export default function RadarClimatico() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);
  const [cities, setCities] = useState<CityWeatherData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterCondition, setFilterCondition] = useState<'all' | 'clear' | 'cloudy' | 'rainy' | 'stormy'>('all');
  const [sortBy, setSortBy] = useState<'temp' | 'humidity' | 'wind' | 'name'>('temp');
  const [selectedCity, setSelectedCity] = useState<CityWeatherData | null>(null);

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

  // Carregar dados de cidades
  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    const loadCities = async () => {
      try {
        setIsLoading(true);
        // Dados mock com cidades brasileiras
        const mockCities: CityWeatherData[] = [
          {
            id: '1',
            name: 'São Paulo',
            region: 'SP',
            country: 'Brasil',
            latitude: -23.5505,
            longitude: -46.6333,
            temperature: 28.5,
            temperatureMin: 22.3,
            temperatureMax: 32.1,
            humidity: 65,
            windSpeed: 12.5,
            windDirection: 'NE',
            precipitation: 0,
            condition: 'clear',
            visibility: 10,
            pressure: 1013,
            feelsLike: 30.2,
            uvIndex: 8,
            lastUpdated: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
            isTradeActive: true,
          },
          {
            id: '2',
            name: 'Rio de Janeiro',
            region: 'RJ',
            country: 'Brasil',
            latitude: -22.9068,
            longitude: -43.1729,
            temperature: 31.2,
            temperatureMin: 24.5,
            temperatureMax: 34.8,
            humidity: 72,
            windSpeed: 18.3,
            windDirection: 'SE',
            precipitation: 2.1,
            condition: 'cloudy',
            visibility: 9,
            pressure: 1011,
            feelsLike: 33.5,
            uvIndex: 9,
            lastUpdated: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
            isTradeActive: true,
          },
          {
            id: '3',
            name: 'Brasília',
            region: 'DF',
            country: 'Brasil',
            latitude: -15.7942,
            longitude: -47.8822,
            temperature: 26.8,
            temperatureMin: 20.2,
            temperatureMax: 31.5,
            humidity: 58,
            windSpeed: 14.2,
            windDirection: 'NW',
            precipitation: 0.3,
            condition: 'cloudy',
            visibility: 10,
            pressure: 1015,
            feelsLike: 27.9,
            uvIndex: 7,
            lastUpdated: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
            isTradeActive: true,
          },
          {
            id: '4',
            name: 'Salvador',
            region: 'BA',
            country: 'Brasil',
            latitude: -12.9714,
            longitude: -38.5014,
            temperature: 29.1,
            temperatureMin: 25.4,
            temperatureMax: 33.2,
            humidity: 78,
            windSpeed: 16.8,
            windDirection: 'E',
            precipitation: 5.2,
            condition: 'rainy',
            visibility: 8,
            pressure: 1010,
            feelsLike: 31.6,
            uvIndex: 8,
            lastUpdated: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
            isTradeActive: true,
          },
          {
            id: '5',
            name: 'Belo Horizonte',
            region: 'MG',
            country: 'Brasil',
            latitude: -19.9191,
            longitude: -43.9386,
            temperature: 25.3,
            temperatureMin: 18.9,
            temperatureMax: 30.1,
            humidity: 62,
            windSpeed: 11.4,
            windDirection: 'S',
            precipitation: 0,
            condition: 'clear',
            visibility: 10,
            pressure: 1014,
            feelsLike: 26.1,
            uvIndex: 7,
            lastUpdated: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
            isTradeActive: false,
          },
          {
            id: '6',
            name: 'Curitiba',
            region: 'PR',
            country: 'Brasil',
            latitude: -25.4284,
            longitude: -49.2733,
            temperature: 22.7,
            temperatureMin: 17.2,
            temperatureMax: 27.8,
            humidity: 55,
            windSpeed: 9.8,
            windDirection: 'SW',
            precipitation: 0,
            condition: 'clear',
            visibility: 10,
            pressure: 1016,
            feelsLike: 23.2,
            uvIndex: 6,
            lastUpdated: new Date(Date.now() - 7 * 60 * 1000).toISOString(),
            isTradeActive: true,
          },
          {
            id: '7',
            name: 'Fortaleza',
            region: 'CE',
            country: 'Brasil',
            latitude: -3.7319,
            longitude: -38.5267,
            temperature: 32.5,
            temperatureMin: 27.1,
            temperatureMax: 36.2,
            humidity: 68,
            windSpeed: 22.1,
            windDirection: 'E',
            precipitation: 0,
            condition: 'clear',
            visibility: 10,
            pressure: 1012,
            feelsLike: 34.8,
            uvIndex: 10,
            lastUpdated: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
            isTradeActive: true,
          },
          {
            id: '8',
            name: 'Manaus',
            region: 'AM',
            country: 'Brasil',
            latitude: -3.1190,
            longitude: -60.0217,
            temperature: 30.8,
            temperatureMin: 26.3,
            temperatureMax: 34.5,
            humidity: 82,
            windSpeed: 8.5,
            windDirection: 'NE',
            precipitation: 12.4,
            condition: 'stormy',
            visibility: 6,
            pressure: 1009,
            feelsLike: 33.2,
            uvIndex: 7,
            lastUpdated: new Date(Date.now() - 1 * 60 * 1000).toISOString(),
            isTradeActive: false,
          },
        ];

        setCities(mockCities);
      } catch (error) {
        console.error('Erro ao carregar cidades:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadCities();
  }, [isAuthenticated]);

  const getFilteredCities = useCallback(() => {
    let filtered = cities;

    if (filterCondition !== 'all') {
      filtered = filtered.filter((city) => city.condition === filterCondition);
    }

    return filtered.sort((a, b) => {
      if (sortBy === 'temp') return b.temperature - a.temperature;
      if (sortBy === 'humidity') return b.humidity - a.humidity;
      if (sortBy === 'wind') return b.windSpeed - a.windSpeed;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return 0;
    });
  }, [cities, filterCondition, sortBy]);

  const displayCities = getFilteredCities();

  const getWeatherIcon = (condition: string) => {
    switch (condition) {
      case 'clear':
        return <Sun className="w-8 h-8 text-yellow-400" />;
      case 'cloudy':
        return <Cloud className="w-8 h-8 text-slate-300" />;
      case 'rainy':
        return <CloudRain className="w-8 h-8 text-blue-400" />;
      case 'stormy':
        return <AlertTriangle className="w-8 h-8 text-red-400" />;
      default:
        return <Sun className="w-8 h-8 text-yellow-400" />;
    }
  };

  const getConditionColor = (condition: string) => {
    switch (condition) {
      case 'clear':
        return 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400';
      case 'cloudy':
        return 'bg-slate-500/10 border-slate-500/20 text-slate-300';
      case 'rainy':
        return 'bg-blue-500/10 border-blue-500/20 text-blue-400';
      case 'stormy':
        return 'bg-red-500/10 border-red-500/20 text-red-400';
      default:
        return 'bg-slate-500/10 border-slate-500/20 text-slate-300';
    }
  };

  const getConditionText = (condition: string) => {
    const texts: Record<string, string> = {
      clear: 'Céu Limpo',
      cloudy: 'Nublado',
      rainy: 'Chuvoso',
      stormy: 'Tempestade',
    };
    return texts[condition] || 'Desconhecido';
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
              <h1 className="text-3xl font-bold text-white">Radar Climático</h1>
              <p className="text-sm text-slate-400 mt-1">Monitoramento de temperatura em tempo real das cidades de operação</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Controls */}
        <div className="flex gap-4 mb-8 flex-wrap items-center">
          <select
            value={filterCondition}
            onChange={(e) => setFilterCondition(e.target.value as any)}
            className="px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="all">Todas as condições</option>
            <option value="clear">Céu Limpo</option>
            <option value="cloudy">Nublado</option>
            <option value="rainy">Chuvoso</option>
            <option value="stormy">Tempestade</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="temp">Ordenar: Temperatura</option>
            <option value="humidity">Ordenar: Umidade</option>
            <option value="wind">Ordenar: Vento</option>
            <option value="name">Ordenar: Nome</option>
          </select>

          <div className="text-sm text-slate-400">
            {displayCities.length} cidade{displayCities.length !== 1 ? 's' : ''} encontrada{displayCities.length !== 1 ? 's' : ''}
          </div>
        </div>

        {/* Cities Grid */}
        {isLoading ? (
          <div className="text-center py-12 text-slate-400">Carregando dados climáticos...</div>
        ) : displayCities.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {displayCities.map((city) => (
              <button
                key={city.id}
                onClick={() => setSelectedCity(city)}
                className="text-left bg-slate-800/50 border border-slate-700 rounded-lg p-4 hover:border-cyan-500/30 hover:bg-slate-800/70 transition-all group"
              >
                {/* Header com ícone e status */}
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h3 className="font-bold text-white group-hover:text-cyan-400 transition">{city.name}</h3>
                    <p className="text-xs text-slate-400">{city.region}, {city.country}</p>
                  </div>
                  <div className={`p-2 rounded-lg border ${getConditionColor(city.condition)}`}>
                    {getWeatherIcon(city.condition)}
                  </div>
                </div>

                {/* Temperatura principal */}
                <div className="mb-3 pb-3 border-b border-slate-700">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-cyan-400">{city.temperature.toFixed(1)}°</span>
                    <span className="text-sm text-slate-400">C</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Sensação: {city.feelsLike.toFixed(1)}° | Mín: {city.temperatureMin.toFixed(1)}° | Máx: {city.temperatureMax.toFixed(1)}°
                  </p>
                </div>

                {/* Condição */}
                <div className="mb-3 pb-3 border-b border-slate-700">
                  <p className={`text-sm font-semibold ${getConditionColor(city.condition).split(' ')[2]}`}>
                    {getConditionText(city.condition)}
                  </p>
                </div>

                {/* Detalhes em grid */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-slate-500 flex items-center gap-1">
                      <Droplets className="w-3 h-3" /> Umidade
                    </p>
                    <p className="text-slate-200 font-semibold">{city.humidity}%</p>
                  </div>
                  <div>
                    <p className="text-slate-500 flex items-center gap-1">
                      <Wind className="w-3 h-3" /> Vento
                    </p>
                    <p className="text-slate-200 font-semibold">{city.windSpeed.toFixed(1)} km/h</p>
                  </div>
                  <div>
                    <p className="text-slate-500 flex items-center gap-1">
                      <Eye className="w-3 h-3" /> Visibilidade
                    </p>
                    <p className="text-slate-200 font-semibold">{city.visibility} km</p>
                  </div>
                  <div>
                    <p className="text-slate-500 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" /> UV
                    </p>
                    <p className="text-slate-200 font-semibold">{city.uvIndex}</p>
                  </div>
                </div>

                {/* Status de trade */}
                <div className="mt-3 pt-3 border-t border-slate-700 flex items-center justify-between">
                  <p className="text-xs text-slate-500">
                    Atualizado há {Math.floor((Date.now() - new Date(city.lastUpdated).getTime()) / 60000)} min
                  </p>
                  <div className={`text-xs px-2 py-1 rounded ${city.isTradeActive ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-700/50 text-slate-400 border border-slate-600/30'}`}>
                    {city.isTradeActive ? '🟢 Ativo' : '⚪ Inativo'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-12 text-slate-400">Nenhuma cidade encontrada com esses filtros</div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedCity && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setSelectedCity(null)}>
          <div className="bg-slate-800 border border-slate-700 rounded-lg max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-2xl font-bold text-white">{selectedCity.name}</h2>
                <p className="text-slate-400 text-sm">{selectedCity.region}, {selectedCity.country}</p>
              </div>
              <button onClick={() => setSelectedCity(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="space-y-4">
              <div className="flex items-end gap-2 pb-4 border-b border-slate-700">
                <span className="text-4xl font-bold text-cyan-400">{selectedCity.temperature.toFixed(1)}°</span>
                <span className="text-slate-400 text-lg">Celsius</span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <DetailItem label="Sensação Térmica" value={`${selectedCity.feelsLike.toFixed(1)}°C`} />
                <DetailItem label="Mínima" value={`${selectedCity.temperatureMin.toFixed(1)}°C`} />
                <DetailItem label="Máxima" value={`${selectedCity.temperatureMax.toFixed(1)}°C`} />
                <DetailItem label="Umidade" value={`${selectedCity.humidity}%`} />
                <DetailItem label="Vento" value={`${selectedCity.windSpeed.toFixed(1)} km/h`} />
                <DetailItem label="Direção" value={selectedCity.windDirection} />
                <DetailItem label="Visibilidade" value={`${selectedCity.visibility} km`} />
                <DetailItem label="Precipitação" value={`${selectedCity.precipitation.toFixed(1)} mm`} />
                <DetailItem label="Pressão" value={`${selectedCity.pressure} mb`} />
                <DetailItem label="UV Index" value={`${selectedCity.uvIndex}`} />
              </div>

              <div className="pt-4 border-t border-slate-700">
                <p className={`text-lg font-semibold ${getConditionColor(selectedCity.condition).split(' ')[2]}`}>
                  Condição: {getConditionText(selectedCity.condition)}
                </p>
              </div>

              <div className="pt-4 text-xs text-slate-500">
                <p>Localização: {selectedCity.latitude.toFixed(4)}, {selectedCity.longitude.toFixed(4)}</p>
                <p>Atualizado: {new Date(selectedCity.lastUpdated).toLocaleString('pt-BR')}</p>
              </div>

              <button
                onClick={() => setSelectedCity(null)}
                className="w-full mt-4 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg transition"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      <p className="text-sm font-semibold text-white">{value}</p>
    </div>
  );
}
