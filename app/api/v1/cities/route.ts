/**
 * CIDADES ACOMPANHADAS
 *
 * A lista de cidades é persistida no estado do servidor (não no navegador),
 * a temperatura vem da Open-Meteo (dado real) e as estatísticas de operação
 * são derivadas dos trades de verdade, filtrados pela tag `city:<id>`.
 *
 * Uma cidade recém-adicionada aparece com zero trades e zero lucro — é o que
 * de fato aconteceu. Antes esses números eram sorteados, o que fazia a tela
 * parecer um histórico que nunca existiu.
 */

import { fail, ok, parseJsonBody, withSession } from '@/lib/server/api-route'
import { computeTradeStats, mutateState, readState } from '@/lib/server/store'
import { CITY_CATALOG, findCity, getWeatherFor, type CityWeather } from '@/lib/server/weather'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface CityPayload {
  id: string
  name: string
  region: string
  country: string
  latitude: number
  longitude: number
  /** `null` quando a consulta de clima falhou — a UI rotula como indisponível. */
  weather: CityWeather | null
  totalTrades: number
  wins: number
  losses: number
  winRate: number
  profit: number
}

async function buildResponse() {
  const state = await readState()

  const selected = state.cities
    .map((id) => findCity(id))
    .filter((city): city is NonNullable<typeof city> => Boolean(city))

  const weather = await getWeatherFor(selected)

  const cities: CityPayload[] = selected.map((city) => {
    const trades = state.trades.filter((trade) => trade.tags?.includes(`city:${city.id}`))
    const stats = computeTradeStats(trades)

    return {
      id: city.id,
      name: city.name,
      region: city.region,
      country: city.country,
      latitude: city.latitude,
      longitude: city.longitude,
      weather: weather[city.id] ?? null,
      totalTrades: stats.closedTrades,
      wins: stats.wins,
      losses: stats.losses,
      winRate: stats.winRate,
      profit: stats.totalPnL,
    }
  })

  const withWeather = cities.filter((city) => city.weather !== null)
  const closed = cities.reduce((sum, city) => sum + city.totalTrades, 0)
  const wins = cities.reduce((sum, city) => sum + city.wins, 0)

  return ok({
    cities,
    // Catálogo completo para a busca: o cliente não precisa manter a lista.
    catalog: CITY_CATALOG,
    stats: {
      totalCities: cities.length,
      // "Operando" significa clima disponível: sem leitura não há sinal.
      activeCities: withWeather.length,
      totalTrades: closed,
      // Win rate agregado calculado sobre o total, não pela média das médias.
      avgWinRate: closed === 0 ? 0 : Math.round((wins / closed) * 1000) / 10,
      totalProfit: Math.round(cities.reduce((sum, city) => sum + city.profit, 0) * 100) / 100,
      weatherAvailable: withWeather.length === cities.length,
    },
  })
}

export const GET = withSession(async () => buildResponse())

/** Adiciona uma cidade do catálogo à lista acompanhada. */
export const POST = withSession(async (request) => {
  const body = await parseJsonBody<{ cityId?: string }>(request)
  const cityId = body?.cityId

  if (!cityId || !findCity(cityId)) {
    return fail('VALIDATION_ERROR', 'Cidade não encontrada no catálogo.', 422)
  }

  await mutateState((state) => {
    if (!state.cities.includes(cityId)) state.cities.push(cityId)
  })

  return buildResponse()
})

/** Remove uma cidade. O histórico de trades dela permanece intacto. */
export const DELETE = withSession(async (request) => {
  const cityId = new URL(request.url).searchParams.get('cityId')

  if (!cityId) return fail('VALIDATION_ERROR', 'Informe a cidade a remover.', 422)

  await mutateState((state) => {
    state.cities = state.cities.filter((id) => id !== cityId)
  })

  return buildResponse()
})
