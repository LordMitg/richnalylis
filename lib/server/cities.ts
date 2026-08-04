/**
 * ESTAÇÕES DE RESOLUÇÃO DOS MERCADOS DE TEMPERATURA DA POLYMARKET
 *
 * Este arquivo existe por um motivo específico e caro: **o mercado não resolve
 * pela temperatura da cidade, resolve pela temperatura de UMA estação
 * meteorológica nomeada**. Usar o centroide da cidade é o erro silencioso mais
 * fatal desse tipo de bot, porque ele não quebra nada — ele só faz você perder
 * dinheiro devagar, com o sistema aparentando funcionar.
 *
 * Exemplos reais, lidos da descrição dos mercados abertos:
 *  - NYC resolve pela **LaGuardia (KLGA)**, não pelo Central Park.
 *  - Londres resolve pelo **London City Airport (EGLC)**, não por Heathrow.
 *  - Paris resolve por **Le Bourget (LFPB)**, não por CDG nem Orly.
 *  - Dallas resolve por **Love Field (KDAL)**, não por DFW.
 *  - Houston resolve por **Hobby (KHOU)**, não por Intercontinental.
 *  - Denver resolve pela **Buckley Space Force Base (KBKF)**.
 *  - Taipei resolve por **Songshan (RCSS)**, não por Taoyuan.
 *  - Seul resolve por **Incheon (RKSI)** — o próprio título do mercado avisa.
 *
 * Aeroporto vs. centro urbano dá diferença de 1 a 3 °C com frequência. Como as
 * faixas do mercado têm largura de 1 °C (cidades métricas) ou 2 °F (cidades
 * americanas), esse desvio é suficiente para apontar a faixa errada quase
 * sempre. Daí a precisão obsessiva aqui.
 *
 * A unidade também varia por cidade: EUA em °F com faixas de 2 graus,
 * o resto do mundo em °C com faixas de 1 grau. Confundir isso desloca a escada
 * inteira.
 */

import 'server-only'

/** Unidade em que o mercado daquela cidade é cotado. */
export type TemperatureUnit = 'C' | 'F'

export interface ResolutionStation {
  /** Identificador estável interno. */
  id: string
  /** Rótulo da cidade exatamente como aparece no título do mercado. */
  cityLabel: string
  /** Nome da estação como aparece na descrição do mercado. */
  stationName: string
  /** Código ICAO/identificador da estação (quando existe). */
  stationCode: string
  latitude: number
  longitude: number
  /** Fuso da estação — o "dia" do mercado é o dia local dela. */
  timezone: string
  /** Unidade de cotação do mercado dessa cidade. */
  unit: TemperatureUnit
  country: string
}

/**
 * As 38 cidades com mercado de temperatura ativo na Polymarket.
 *
 * Coordenadas são da estação de resolução, não da cidade.
 */
export const RESOLUTION_STATIONS: ResolutionStation[] = [
  // ---------------------------------------------------------------- Américas
  {
    id: 'nyc',
    cityLabel: 'NYC',
    stationName: 'LaGuardia Airport',
    stationCode: 'KLGA',
    latitude: 40.7769,
    longitude: -73.874,
    timezone: 'America/New_York',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'chicago',
    cityLabel: 'Chicago',
    stationName: "Chicago O'Hare Intl Airport",
    stationCode: 'KORD',
    latitude: 41.9742,
    longitude: -87.9073,
    timezone: 'America/Chicago',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'los-angeles',
    cityLabel: 'Los Angeles',
    stationName: 'Los Angeles International Airport',
    stationCode: 'KLAX',
    latitude: 33.9416,
    longitude: -118.4085,
    timezone: 'America/Los_Angeles',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'san-francisco',
    cityLabel: 'San Francisco',
    stationName: 'San Francisco International Airport',
    stationCode: 'KSFO',
    latitude: 37.6213,
    longitude: -122.379,
    timezone: 'America/Los_Angeles',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'seattle',
    cityLabel: 'Seattle',
    stationName: 'Seattle-Tacoma International Airport',
    stationCode: 'KSEA',
    latitude: 47.4502,
    longitude: -122.3088,
    timezone: 'America/Los_Angeles',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'miami',
    cityLabel: 'Miami',
    stationName: 'Miami Intl Airport',
    stationCode: 'KMIA',
    latitude: 25.7959,
    longitude: -80.287,
    timezone: 'America/New_York',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'atlanta',
    cityLabel: 'Atlanta',
    stationName: 'Hartsfield-Jackson International Airport',
    stationCode: 'KATL',
    latitude: 33.6407,
    longitude: -84.4277,
    timezone: 'America/New_York',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'houston',
    cityLabel: 'Houston',
    stationName: 'William P. Hobby Airport',
    stationCode: 'KHOU',
    latitude: 29.6454,
    longitude: -95.2789,
    timezone: 'America/Chicago',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'dallas',
    cityLabel: 'Dallas',
    stationName: 'Dallas Love Field',
    stationCode: 'KDAL',
    latitude: 32.8471,
    longitude: -96.8518,
    timezone: 'America/Chicago',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'denver',
    cityLabel: 'Denver',
    stationName: 'Buckley Space Force Base',
    stationCode: 'KBKF',
    latitude: 39.7017,
    longitude: -104.7517,
    timezone: 'America/Denver',
    unit: 'F',
    country: 'Estados Unidos',
  },
  {
    id: 'toronto',
    cityLabel: 'Toronto',
    stationName: 'Toronto Pearson Intl Airport',
    stationCode: 'CYYZ',
    latitude: 43.6777,
    longitude: -79.6248,
    timezone: 'America/Toronto',
    unit: 'C',
    country: 'Canadá',
  },
  {
    id: 'buenos-aires',
    cityLabel: 'Buenos Aires',
    stationName: 'Minister Pistarini Intl Airport',
    stationCode: 'SAEZ',
    latitude: -34.8222,
    longitude: -58.5358,
    timezone: 'America/Argentina/Buenos_Aires',
    unit: 'C',
    country: 'Argentina',
  },

  // ------------------------------------------------------------------ Europa
  {
    id: 'london',
    cityLabel: 'London',
    stationName: 'London City Airport',
    stationCode: 'EGLC',
    latitude: 51.5048,
    longitude: 0.0495,
    timezone: 'Europe/London',
    unit: 'C',
    country: 'Reino Unido',
  },
  {
    id: 'paris',
    cityLabel: 'Paris',
    stationName: 'Paris-Le Bourget Airport',
    stationCode: 'LFPB',
    latitude: 48.9694,
    longitude: 2.4414,
    timezone: 'Europe/Paris',
    unit: 'C',
    country: 'França',
  },
  {
    id: 'amsterdam',
    cityLabel: 'Amsterdam',
    stationName: 'Amsterdam Airport Schiphol',
    stationCode: 'EHAM',
    latitude: 52.3105,
    longitude: 4.7683,
    timezone: 'Europe/Amsterdam',
    unit: 'C',
    country: 'Países Baixos',
  },
  {
    id: 'madrid',
    cityLabel: 'Madrid',
    stationName: 'Adolfo Suárez Madrid-Barajas Airport',
    stationCode: 'LEMD',
    latitude: 40.4719,
    longitude: -3.5626,
    timezone: 'Europe/Madrid',
    unit: 'C',
    country: 'Espanha',
  },
  {
    id: 'milan',
    cityLabel: 'Milan',
    stationName: 'Malpensa Intl Airport',
    stationCode: 'LIMC',
    latitude: 45.6306,
    longitude: 8.7281,
    timezone: 'Europe/Rome',
    unit: 'C',
    country: 'Itália',
  },
  {
    id: 'munich',
    cityLabel: 'Munich',
    stationName: 'Munich Airport',
    stationCode: 'EDDM',
    latitude: 48.3538,
    longitude: 11.7861,
    timezone: 'Europe/Berlin',
    unit: 'C',
    country: 'Alemanha',
  },
  {
    id: 'warsaw',
    cityLabel: 'Warsaw',
    stationName: 'Warsaw Chopin Airport',
    stationCode: 'EPWA',
    latitude: 52.1657,
    longitude: 20.9671,
    timezone: 'Europe/Warsaw',
    unit: 'C',
    country: 'Polônia',
  },
  {
    id: 'istanbul',
    cityLabel: 'Istanbul',
    stationName: 'Istanbul Airport',
    stationCode: 'LTFM',
    latitude: 41.2753,
    longitude: 28.7519,
    timezone: 'Europe/Istanbul',
    unit: 'C',
    country: 'Turquia',
  },
  {
    id: 'ankara',
    cityLabel: 'Ankara',
    stationName: 'Esenboğa Intl Airport',
    stationCode: 'LTAC',
    latitude: 40.1281,
    longitude: 32.9951,
    timezone: 'Europe/Istanbul',
    unit: 'C',
    country: 'Turquia',
  },

  // --------------------------------------------------------------------- Ásia
  {
    id: 'tokyo',
    cityLabel: 'Tokyo',
    stationName: 'Tokyo Haneda Airport',
    stationCode: 'RJTT',
    latitude: 35.5494,
    longitude: 139.7798,
    timezone: 'Asia/Tokyo',
    unit: 'C',
    country: 'Japão',
  },
  {
    id: 'seoul',
    cityLabel: 'Seoul (Incheon)',
    stationName: 'Incheon Intl Airport',
    stationCode: 'RKSI',
    latitude: 37.4602,
    longitude: 126.4407,
    timezone: 'Asia/Seoul',
    unit: 'C',
    country: 'Coreia do Sul',
  },
  {
    id: 'busan',
    cityLabel: 'Busan',
    stationName: 'Gimhae Intl Airport',
    stationCode: 'RKPK',
    latitude: 35.1795,
    longitude: 128.9382,
    timezone: 'Asia/Seoul',
    unit: 'C',
    country: 'Coreia do Sul',
  },
  {
    id: 'beijing',
    cityLabel: 'Beijing',
    stationName: 'Beijing Capital International Airport',
    stationCode: 'ZBAA',
    latitude: 40.0799,
    longitude: 116.6031,
    timezone: 'Asia/Shanghai',
    unit: 'C',
    country: 'China',
  },
  {
    id: 'shanghai',
    cityLabel: 'Shanghai',
    stationName: 'Shanghai Pudong International Airport',
    stationCode: 'ZSPD',
    latitude: 31.1443,
    longitude: 121.8083,
    timezone: 'Asia/Shanghai',
    unit: 'C',
    country: 'China',
  },
  {
    id: 'guangzhou',
    cityLabel: 'Guangzhou',
    stationName: 'Guangzhou Baiyun International Airport',
    stationCode: 'ZGGG',
    latitude: 23.3924,
    longitude: 113.2988,
    timezone: 'Asia/Shanghai',
    unit: 'C',
    country: 'China',
  },
  {
    id: 'shenzhen',
    cityLabel: 'Shenzhen',
    stationName: "Shenzhen Bao'an International Airport",
    stationCode: 'ZGSZ',
    latitude: 22.6393,
    longitude: 113.8108,
    timezone: 'Asia/Shanghai',
    unit: 'C',
    country: 'China',
  },
  {
    id: 'chengdu',
    cityLabel: 'Chengdu',
    stationName: 'Chengdu Shuangliu International Airport',
    stationCode: 'ZUUU',
    latitude: 30.5785,
    longitude: 103.9471,
    timezone: 'Asia/Shanghai',
    unit: 'C',
    country: 'China',
  },
  {
    id: 'chongqing',
    cityLabel: 'Chongqing',
    stationName: 'Chongqing Jiangbei International Airport',
    stationCode: 'ZUCK',
    latitude: 29.7192,
    longitude: 106.6417,
    timezone: 'Asia/Shanghai',
    unit: 'C',
    country: 'China',
  },
  {
    // Hong Kong é a exceção: resolve pelo Observatório (estação urbana),
    // não por aeroporto. Usar Chek Lap Kok daria viés frio consistente.
    id: 'hong-kong',
    cityLabel: 'Hong Kong',
    stationName: 'Hong Kong Observatory',
    stationCode: 'HKO',
    latitude: 22.3019,
    longitude: 114.1742,
    timezone: 'Asia/Hong_Kong',
    unit: 'C',
    country: 'Hong Kong',
  },
  {
    id: 'taipei',
    cityLabel: 'Taipei',
    stationName: 'Taipei Songshan Airport',
    stationCode: 'RCSS',
    latitude: 25.0694,
    longitude: 121.5525,
    timezone: 'Asia/Taipei',
    unit: 'C',
    country: 'Taiwan',
  },
  {
    id: 'singapore',
    cityLabel: 'Singapore',
    stationName: 'Singapore Changi Airport',
    stationCode: 'WSSS',
    latitude: 1.3644,
    longitude: 103.9915,
    timezone: 'Asia/Singapore',
    unit: 'C',
    country: 'Singapura',
  },
  {
    id: 'kuala-lumpur',
    cityLabel: 'Kuala Lumpur',
    stationName: 'Kuala Lumpur Intl Airport',
    stationCode: 'WMKK',
    latitude: 2.7456,
    longitude: 101.7099,
    timezone: 'Asia/Kuala_Lumpur',
    unit: 'C',
    country: 'Malásia',
  },
  {
    id: 'manila',
    cityLabel: 'Manila',
    stationName: 'Ninoy Aquino International Airport',
    stationCode: 'RPLL',
    latitude: 14.5086,
    longitude: 121.0194,
    timezone: 'Asia/Manila',
    unit: 'C',
    country: 'Filipinas',
  },
  {
    id: 'lucknow',
    cityLabel: 'Lucknow',
    stationName: 'Chaudhary Charan Singh Intl Airport',
    stationCode: 'VILK',
    latitude: 26.7606,
    longitude: 80.8893,
    timezone: 'Asia/Kolkata',
    unit: 'C',
    country: 'Índia',
  },

  // ------------------------------------------------------- África / Oceania
  {
    id: 'cape-town',
    cityLabel: 'Cape Town',
    stationName: 'Cape Town International Airport',
    stationCode: 'FACT',
    latitude: -33.9715,
    longitude: 18.6021,
    timezone: 'Africa/Johannesburg',
    unit: 'C',
    country: 'África do Sul',
  },
  {
    id: 'wellington',
    cityLabel: 'Wellington',
    stationName: 'Wellington Intl Airport',
    stationCode: 'NZWN',
    latitude: -41.3272,
    longitude: 174.8053,
    timezone: 'Pacific/Auckland',
    unit: 'C',
    country: 'Nova Zelândia',
  },
]

/** Índice por id, para busca O(1). */
const BY_ID = new Map(RESOLUTION_STATIONS.map((station) => [station.id, station]))

/**
 * Normaliza texto para casamento tolerante: minúsculas, sem acento, sem
 * pontuação. Assim "Esenboğa Intl Airport" casa com "esenboga intl airport".
 */
function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const BY_NORMALIZED_CITY = new Map(
  RESOLUTION_STATIONS.map((station) => [normalize(station.cityLabel), station]),
)

const BY_NORMALIZED_STATION = new Map(
  RESOLUTION_STATIONS.map((station) => [normalize(station.stationName), station]),
)

const BY_CODE = new Map(
  RESOLUTION_STATIONS.map((station) => [station.stationCode.toUpperCase(), station]),
)

export function findStationById(id: string): ResolutionStation | undefined {
  return BY_ID.get(id)
}

/**
 * Resolve a estação a partir dos dados do mercado.
 *
 * A ordem de tentativa é deliberada, da evidência mais forte para a mais fraca:
 *
 *  1. **Código da estação na URL da fonte de resolução** — é literalmente o
 *     identificador da estação. Evidência mais forte possível.
 *  2. **Nome da estação na descrição** — texto explícito do mercado.
 *  3. **Rótulo da cidade no título** — último recurso.
 *
 * Se nada casar devolvemos `undefined`, e o chamador **descarta o mercado** em
 * vez de adivinhar coordenada. Operar com a estação errada é pior que não
 * operar: o sinal parece válido e está sistematicamente deslocado.
 */
export function resolveStation(input: {
  cityLabel?: string | null
  description?: string | null
}): ResolutionStation | undefined {
  const description = input.description ?? ''

  // 1. Código na URL da fonte (wunderground .../KLGA, weather.gov ...?site=LTFM)
  const codeMatches = [
    ...description.matchAll(/wunderground\.com\/history\/daily\/[^\s]*?\/([A-Z]{4})\b/g),
    ...description.matchAll(/[?&]site=([A-Z]{4})\b/g),
  ]

  for (const match of codeMatches) {
    const station = BY_CODE.get(match[1].toUpperCase())
    if (station) return station
  }

  // 2. Nome da estação declarado na descrição.
  const stationName = description.match(
    /recorded (?:at the|by the) (.+?)(?: Station| in degrees)/i,
  )

  if (stationName) {
    const normalized = normalize(stationName[1])
    const exact = BY_NORMALIZED_STATION.get(normalized)
    if (exact) return exact

    // Casamento parcial cobre variações de grafia entre mercados do mesmo local.
    for (const [key, station] of BY_NORMALIZED_STATION) {
      if (key.includes(normalized) || normalized.includes(key)) return station
    }
  }

  // 3. Rótulo da cidade.
  if (input.cityLabel) {
    const normalized = normalize(input.cityLabel)
    const exact = BY_NORMALIZED_CITY.get(normalized)
    if (exact) return exact

    for (const [key, station] of BY_NORMALIZED_CITY) {
      if (key.includes(normalized) || normalized.includes(key)) return station
    }
  }

  return undefined
}

/** Converte Fahrenheit para Celsius. */
export function fahrenheitToCelsius(value: number): number {
  return ((value - 32) * 5) / 9
}

/** Converte Celsius para Fahrenheit. */
export function celsiusToFahrenheit(value: number): number {
  return (value * 9) / 5 + 32
}

/**
 * Converte um valor em Celsius (unidade nativa da Open-Meteo que usamos) para a
 * unidade de cotação do mercado.
 */
export function toMarketUnit(celsius: number, unit: TemperatureUnit): number {
  return unit === 'F' ? celsiusToFahrenheit(celsius) : celsius
}

/**
 * Data "de hoje" na estação, em `YYYY-MM-DD`.
 *
 * Precisa ser o dia local da estação, não o do servidor: às 22h de Nova York
 * já é o dia seguinte em UTC, e o mercado ainda é o de hoje em NY.
 */
export function localDateAt(timezone: string, reference: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })

  return formatter.format(reference)
}
