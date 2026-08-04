/**
 * CLIMA REAL — OPEN-METEO
 *
 * A temperatura das cidades é dado de verdade, buscado na Open-Meteo (API
 * pública, sem chave). Isso substitui os números inventados que existiam nas
 * páginas de cidades e de radar climático.
 *
 * Cuidados de implementação:
 *  - Cache em memória por 5 min: a página faz polling e não faz sentido bater
 *    na API externa a cada render de cada aba aberta.
 *  - Timeout curto (6s) e falha silenciosa: se a Open-Meteo estiver fora, a
 *    rota devolve `weather: null` e a UI rotula "indisponível" em vez de
 *    inventar um valor plausível.
 *  - Uma única requisição para todas as cidades (a API aceita listas de
 *    latitude/longitude), então adicionar cidades não multiplica chamadas.
 */

import 'server-only'

import { fetchJson as sharedFetchJson } from '@/lib/server/http'

export interface CityCatalogEntry {
  id: string
  name: string
  region: string
  country: string
  latitude: number
  longitude: number
}

/**
 * Catálogo de cidades disponíveis. Coordenadas reais — são elas que fazem a
 * consulta de clima retornar o lugar certo.
 */
export const CITY_CATALOG: CityCatalogEntry[] = [
  { id: 'sao-paulo', name: 'São Paulo', region: 'SP', country: 'Brasil', latitude: -23.5505, longitude: -46.6333 },
  { id: 'rio-de-janeiro', name: 'Rio de Janeiro', region: 'RJ', country: 'Brasil', latitude: -22.9068, longitude: -43.1729 },
  { id: 'brasilia', name: 'Brasília', region: 'DF', country: 'Brasil', latitude: -15.7939, longitude: -47.8828 },
  { id: 'salvador', name: 'Salvador', region: 'BA', country: 'Brasil', latitude: -12.9777, longitude: -38.5016 },
  { id: 'belo-horizonte', name: 'Belo Horizonte', region: 'MG', country: 'Brasil', latitude: -19.9167, longitude: -43.9345 },
  { id: 'curitiba', name: 'Curitiba', region: 'PR', country: 'Brasil', latitude: -25.4284, longitude: -49.2733 },
  { id: 'fortaleza', name: 'Fortaleza', region: 'CE', country: 'Brasil', latitude: -3.7319, longitude: -38.5267 },
  { id: 'manaus', name: 'Manaus', region: 'AM', country: 'Brasil', latitude: -3.119, longitude: -60.0217 },
  { id: 'recife', name: 'Recife', region: 'PE', country: 'Brasil', latitude: -8.0476, longitude: -34.877 },
  { id: 'goiania', name: 'Goiânia', region: 'GO', country: 'Brasil', latitude: -16.6869, longitude: -49.2648 },
  { id: 'porto-alegre', name: 'Porto Alegre', region: 'RS', country: 'Brasil', latitude: -30.0346, longitude: -51.2177 },
  { id: 'belem', name: 'Belém', region: 'PA', country: 'Brasil', latitude: -1.4558, longitude: -48.5039 },
  { id: 'campinas', name: 'Campinas', region: 'SP', country: 'Brasil', latitude: -22.9056, longitude: -47.0608 },
  { id: 'florianopolis', name: 'Florianópolis', region: 'SC', country: 'Brasil', latitude: -27.5954, longitude: -48.548 },
  { id: 'natal', name: 'Natal', region: 'RN', country: 'Brasil', latitude: -5.7945, longitude: -35.212 },
]

export function findCity(id: string): CityCatalogEntry | undefined {
  return CITY_CATALOG.find((city) => city.id === id)
}

export type WeatherCondition = 'clear' | 'cloudy' | 'rainy' | 'stormy'

export interface CityWeather {
  temperature: number
  temperatureMin: number
  temperatureMax: number
  humidity: number
  windSpeed: number
  windDirection: string
  precipitation: number
  pressure: number
  feelsLike: number
  condition: WeatherCondition
  observedAt: string
}

/** Códigos WMO da Open-Meteo agrupados nas quatro condições que a UI usa. */
function mapWeatherCode(code: number): WeatherCondition {
  if (code >= 95) return 'stormy'
  if (code >= 51) return 'rainy'
  if (code >= 2) return 'cloudy'
  return 'clear'
}

function cardinal(degrees: number): string {
  const points = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO']
  return points[Math.round(degrees / 45) % 8]
}

interface OpenMeteoResponse {
  latitude?: number | number[]
  current?: {
    time: string
    temperature_2m: number
    relative_humidity_2m: number
    apparent_temperature: number
    precipitation: number
    weather_code: number
    surface_pressure: number
    wind_speed_10m: number
    wind_direction_10m: number
  }
  daily?: {
    temperature_2m_max: number[]
    temperature_2m_min: number[]
  }
}

const CACHE_TTL_MS = 5 * 60 * 1000

let cache: { key: string; at: number; data: Record<string, CityWeather> } | null = null

/**
 * Busca o clima atual de várias cidades numa só chamada.
 * Devolve um mapa `cityId -> CityWeather`; cidades que a API não cobriu
 * simplesmente não aparecem no mapa.
 */
export async function getWeatherFor(
  cities: CityCatalogEntry[],
): Promise<Record<string, CityWeather>> {
  if (cities.length === 0) return {}

  const key = cities.map((city) => city.id).sort().join(',')

  if (cache && cache.key === key && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.data
  }

  const params = new URLSearchParams({
    latitude: cities.map((city) => city.latitude).join(','),
    longitude: cities.map((city) => city.longitude).join(','),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m',
    daily: 'temperature_2m_max,temperature_2m_min',
    forecast_days: '1',
    timezone: 'America/Sao_Paulo',
  })

  try {
    /**
     * Passa pela camada compartilhada mesmo sendo uma única requisição: ela
     * disputa a MESMA cota da Open-Meteo que o ensemble do motor de decisão.
     * Sem entrar na fila global, um refresh de tela poderia ser a requisição que
     * empurra a varredura para o HTTP 429.
     */
    const payload = await sharedFetchJson<OpenMeteoResponse | OpenMeteoResponse[]>(
      `https://api.open-meteo.com/v1/forecast?${params}`,
      { label: 'Open-Meteo painel', ttlMs: CACHE_TTL_MS, timeoutMs: 8000 },
    )

    if (!payload) {
      return cache?.key === key ? cache.data : {}
    }

    // Com uma coordenada só a API devolve objeto; com várias, um array.
    const entries = Array.isArray(payload) ? payload : [payload]

    const data: Record<string, CityWeather> = {}

    cities.forEach((city, index) => {
      const item = entries[index]
      const current = item?.current

      if (!current) return

      data[city.id] = {
        temperature: Math.round(current.temperature_2m * 10) / 10,
        temperatureMin: Math.round((item.daily?.temperature_2m_min?.[0] ?? current.temperature_2m) * 10) / 10,
        temperatureMax: Math.round((item.daily?.temperature_2m_max?.[0] ?? current.temperature_2m) * 10) / 10,
        humidity: Math.round(current.relative_humidity_2m),
        windSpeed: Math.round(current.wind_speed_10m * 10) / 10,
        windDirection: cardinal(current.wind_direction_10m),
        precipitation: Math.round(current.precipitation * 10) / 10,
        pressure: Math.round(current.surface_pressure),
        feelsLike: Math.round(current.apparent_temperature * 10) / 10,
        condition: mapWeatherCode(current.weather_code),
        observedAt: current.time,
      }
    })

    cache = { key, at: Date.now(), data }

    return data
  } catch (error) {
    console.log('[v0] Falha ao consultar a Open-Meteo:', (error as Error).message)
    // Devolve o último valor conhecido, se houver — melhor um dado com poucos
    // minutos de atraso do que um número inventado.
    return cache?.key === key ? cache.data : {}
  }
}
