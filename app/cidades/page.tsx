'use client'

/**
 * GERENCIAMENTO DE CIDADES
 *
 * Tudo nesta tela vem do servidor: a lista acompanhada é persistida, a
 * temperatura é leitura real da Open-Meteo e win rate / trades / lucro são
 * derivados dos trades registrados para cada cidade.
 *
 * Cidade sem operação aparece com zeros e um rótulo explícito, em vez de
 * números sorteados que sugeriam um histórico inexistente.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Award,
  CloudOff,
  MapPin,
  Plus,
  Search,
  Target,
  Thermometer,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react'

import { useAuth } from '@/lib/auth-context'
import { apiFetch } from '@/hooks/useApi'
import { useCities, type CityEntry } from '@/hooks/useApi'

type SortKey = 'name' | 'winRate' | 'trades' | 'profit'

export default function CidadesPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const router = useRouter()
  const authCheckedRef = useRef(false)

  const [searchInput, setSearchInput] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [sortBy, setSortBy] = useState<SortKey>('winRate')
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { data, error, isLoading, refetch } = useCities()

  useEffect(() => {
    if (authLoading) return

    if (!authCheckedRef.current) {
      authCheckedRef.current = true
      if (!isAuthenticated) router.push('/login')
    }
  }, [authLoading, isAuthenticated, router])

  const cities = data?.cities ?? []
  const stats = data?.stats

  const suggestions = useMemo(() => {
    const term = searchInput.trim().toLowerCase()
    if (!term || !data) return []

    const alreadyTracked = new Set(cities.map((city) => city.id))

    return data.catalog
      .filter(
        (city) =>
          !alreadyTracked.has(city.id) &&
          (city.name.toLowerCase().includes(term) || city.region.toLowerCase().includes(term)),
      )
      .slice(0, 5)
  }, [searchInput, data, cities])

  const addCity = useCallback(
    async (cityId: string) => {
      setPendingId(cityId)
      setActionError(null)

      try {
        await apiFetch('/api/v1/cities', {
          method: 'POST',
          body: JSON.stringify({ cityId }),
        })
        setSearchInput('')
        setShowSuggestions(false)
        await refetch()
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Não foi possível adicionar a cidade.')
      } finally {
        setPendingId(null)
      }
    },
    [refetch],
  )

  const removeCity = useCallback(
    async (cityId: string) => {
      setPendingId(cityId)
      setActionError(null)

      try {
        await apiFetch(`/api/v1/cities?cityId=${encodeURIComponent(cityId)}`, { method: 'DELETE' })
        await refetch()
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Não foi possível remover a cidade.')
      } finally {
        setPendingId(null)
      }
    },
    [refetch],
  )

  const sortedCities = useMemo(() => {
    return [...cities].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      if (sortBy === 'winRate') return b.winRate - a.winRate
      if (sortBy === 'trades') return b.totalTrades - a.totalTrades
      return b.profit - a.profit
    })
  }, [cities, sortBy])

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-cyan-400">Carregando...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      <header className="sticky top-0 z-40 bg-gradient-to-b from-slate-950/95 to-slate-900/80 backdrop-blur border-b border-cyan-500/10">
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-slate-800 rounded-lg transition"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-white">Gerenciamento de Cidades</h1>
            <p className="text-sm text-slate-400 mt-1">
              Temperatura em tempo real via Open-Meteo e win rate calculado sobre os trades registrados
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {error && (
          <div className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error.message}
          </div>
        )}

        {actionError && (
          <div className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
            {actionError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 mb-8">
          <StatsCard label="Cidades acompanhadas" value={stats?.totalCities ?? 0} highlight="cyan" />
          <StatsCard label="Com leitura de clima" value={stats?.activeCities ?? 0} highlight="emerald" />
          <StatsCard
            label="Win rate agregado"
            value={stats && stats.totalTrades > 0 ? `${stats.avgWinRate.toFixed(1)}%` : '—'}
            highlight="amber"
          />
          <StatsCard
            label="Resultado total"
            value={stats ? `$${stats.totalProfit.toFixed(2)}` : '—'}
            highlight="emerald"
          />
          <StatsCard label="Trades fechados" value={stats?.totalTrades ?? 0} highlight="purple" />
        </div>

        <div className="mb-8">
          <div className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Buscar e adicionar cidade (ex: São Paulo, Recife)..."
                  value={searchInput}
                  onChange={(event) => {
                    setSearchInput(event.target.value)
                    setShowSuggestions(true)
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-800/50 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortKey)}
                aria-label="Ordenar cidades"
                className="px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-sm text-white focus:border-cyan-500/50 focus:outline-none"
              >
                <option value="winRate">Ordenar: Win Rate</option>
                <option value="name">Ordenar: Nome</option>
                <option value="trades">Ordenar: Trades</option>
                <option value="profit">Ordenar: Resultado</option>
              </select>
            </div>

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-slate-800 border border-slate-700 rounded-lg overflow-hidden shadow-xl z-50">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    onClick={() => addCity(suggestion.id)}
                    disabled={pendingId === suggestion.id}
                    className="w-full px-4 py-3 hover:bg-slate-700/50 transition text-left flex items-center justify-between group border-b border-slate-700/50 last:border-0 disabled:opacity-50"
                  >
                    <div>
                      <p className="font-semibold text-white group-hover:text-cyan-400 transition">
                        {suggestion.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {suggestion.region}, {suggestion.country}
                      </p>
                    </div>
                    <Plus className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 transition" />
                  </button>
                ))}
              </div>
            )}

            {showSuggestions && searchInput.trim() && suggestions.length === 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-slate-800 border border-slate-700 rounded-lg p-4 text-center text-slate-400 text-sm z-50">
                Nenhuma cidade disponível com esse nome
              </div>
            )}
          </div>

          {showSuggestions && (
            <div className="fixed inset-0 z-40" onClick={() => setShowSuggestions(false)} />
          )}
        </div>

        {isLoading && !data ? (
          <p className="text-center py-12 text-slate-400">Carregando cidades...</p>
        ) : sortedCities.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {sortedCities.map((city) => (
              <li key={city.id}>
                <CityRow
                  city={city}
                  isPending={pendingId === city.id}
                  onRemove={() => removeCity(city.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-center py-12">
            <p className="text-slate-400 mb-2">Nenhuma cidade acompanhada ainda</p>
            <p className="text-sm text-slate-500">
              Use a busca acima para adicionar cidades do catálogo
            </p>
          </div>
        )}
      </main>
    </div>
  )
}

function CityRow({
  city,
  isPending,
  onRemove,
}: {
  city: CityEntry
  isPending: boolean
  onRemove: () => void
}) {
  const hasTrades = city.totalTrades > 0

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-5 hover:border-cyan-500/30 transition-all group">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-3">
            <MapPin className="w-5 h-5 text-cyan-400 flex-shrink-0" />
            <div>
              <h3 className="font-bold text-white text-lg">{city.name}</h3>
              <p className="text-xs text-slate-400">
                {city.region}, {city.country}
              </p>
            </div>
            <div className="ml-auto text-right">
              {city.weather ? (
                <>
                  <p className="text-xs text-slate-400 flex items-center gap-1 justify-end">
                    <Thermometer className="w-3 h-3" />
                    Temperatura agora
                  </p>
                  <p className="text-lg font-bold text-cyan-400">
                    {city.weather.temperature.toFixed(1)}°C
                  </p>
                  <p className="text-xs text-slate-500">
                    {city.weather.temperatureMin.toFixed(0)}° / {city.weather.temperatureMax.toFixed(0)}° ·{' '}
                    {city.weather.humidity}% umidade
                  </p>
                </>
              ) : (
                <p className="text-xs text-amber-400 flex items-center gap-1 justify-end">
                  <CloudOff className="w-3.5 h-3.5" />
                  Clima indisponível
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
            <StatBox
              icon={<TrendingUp className="w-4 h-4" />}
              label="Win Rate"
              value={hasTrades ? `${city.winRate.toFixed(1)}%` : '—'}
              color={!hasTrades ? 'slate' : city.winRate >= 60 ? 'emerald' : city.winRate >= 50 ? 'amber' : 'red'}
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
              value={hasTrades ? `${city.wins}/${city.losses}` : '—'}
              color="emerald"
            />
            <StatBox
              icon={<Zap className="w-4 h-4" />}
              label="Resultado"
              value={hasTrades ? `$${city.profit.toFixed(2)}` : '—'}
              color={!hasTrades ? 'slate' : city.profit > 0 ? 'emerald' : 'red'}
            />
            <div className="flex items-center justify-center">
              <span
                className={`text-xs px-2.5 py-1.5 rounded-lg border font-semibold ${
                  city.weather
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : 'bg-slate-700/50 text-slate-400 border-slate-600/30'
                }`}
              >
                {city.weather ? 'Leitura ativa' : 'Sem leitura'}
              </span>
            </div>
          </div>

          {!hasTrades && (
            <p className="text-xs text-slate-500 mt-3">
              Nenhuma operação registrada nesta cidade ainda.
            </p>
          )}
        </div>

        <button
          onClick={onRemove}
          disabled={isPending}
          className="p-2 hover:bg-red-500/20 border border-transparent hover:border-red-500/30 rounded-lg transition opacity-0 group-hover:opacity-100 focus:opacity-100 disabled:opacity-50"
          aria-label={`Remover ${city.name}`}
        >
          <X className="w-5 h-5 text-red-400" />
        </button>
      </div>
    </div>
  )
}

function StatsCard({
  label,
  value,
  highlight,
}: {
  label: string
  value: string | number
  highlight?: 'cyan' | 'emerald' | 'amber' | 'purple'
}) {
  const bgColor =
    highlight === 'cyan'
      ? 'bg-cyan-500/10 border-cyan-500/20'
      : highlight === 'emerald'
        ? 'bg-emerald-500/10 border-emerald-500/20'
        : highlight === 'amber'
          ? 'bg-amber-500/10 border-amber-500/20'
          : highlight === 'purple'
            ? 'bg-purple-500/10 border-purple-500/20'
            : 'bg-slate-800/50 border-slate-700/50'

  const textColor =
    highlight === 'cyan'
      ? 'text-cyan-400'
      : highlight === 'emerald'
        ? 'text-emerald-400'
        : highlight === 'amber'
          ? 'text-amber-400'
          : highlight === 'purple'
            ? 'text-purple-400'
            : 'text-slate-300'

  return (
    <div className={`p-4 rounded-lg border ${bgColor}`}>
      <p className="text-xs text-slate-400 mb-2">{label}</p>
      <p className={`text-lg font-bold ${textColor}`}>{value}</p>
    </div>
  )
}

function StatBox({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode
  label: string
  value: string | number
  color: 'emerald' | 'red' | 'amber' | 'slate'
}) {
  const colorClass =
    color === 'emerald'
      ? 'text-emerald-400'
      : color === 'red'
        ? 'text-red-400'
        : color === 'amber'
          ? 'text-amber-400'
          : 'text-slate-400'

  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`flex items-center gap-1 ${colorClass}`}>
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className="font-bold text-white text-sm">{value}</p>
    </div>
  )
}
