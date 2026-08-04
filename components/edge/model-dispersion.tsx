'use client'

/**
 * DISPERSÃO DOS MODELOS
 *
 * Mostra a matéria-prima da probabilidade: onde cada centro meteorológico coloca
 * a máxima do dia, e quanto eles discordam entre si.
 *
 * ── Por que a discordância merece destaque próprio ─────────────────────────
 *
 * O edge nasce da diferença entre a minha probabilidade e o preço. Mas a minha
 * probabilidade é uma MÉDIA de três centros, e uma média esconde a informação mais
 * importante quando eles divergem: se o GFS diz 31 °C e o ECMWF diz 27 °C, a
 * "média de 29 °C" não é uma previsão — é o ponto médio entre duas previsões
 * incompatíveis, e nenhum dos dois modelos aponta para lá.
 *
 * É por isso que o motor encolhe o Kelly quando a discordância cresce e recusa
 * acima do limite. Esta tela existe para o operador ver esse mecanismo agindo, em
 * vez de receber uma recusa inexplicada.
 *
 * ── Por que a máxima observada aparece ao lado da previsão ─────────────────
 *
 * A máxima **já registrada** no termômetro não é estimativa, é fato consumado, e
 * funciona como piso: nenhuma faixa abaixo dela pode pagar. Ver o fato ao lado da
 * previsão é o que permite julgar se ainda há dia suficiente para o resto da
 * previsão se realizar — às 15h com 80% do dia decorrido, a previsão praticamente
 * já aconteceu; às 8h, quase nada dela.
 */

import { Thermometer, Users } from 'lucide-react'

import { formatTemperature } from '@/lib/edge-format'
import type { EdgeSignalForecast, EdgeSignalObservation } from '@/lib/types'

interface ModelDispersionProps {
  /**
   * Anulável de propósito.
   *
   * Uma escada pode ser montada sem previsão utilizável — é o que acontece quando
   * o mercado existe mas nenhum dos três centros publicou membros para a data
   * alvo. Antes o tipo aqui exigia não-nulo, e a página passava o valor da escada
   * (`EdgeSignalForecast | null`) direto: só não estourava porque o build está com
   * `ignoreBuildErrors`. Em produção o componente leria `forecast.p10` de `null` e
   * derrubaria a tela inteira de sinais, no exato caso em que a informação mais
   * importante é justamente "não há previsão".
   */
  forecast: EdgeSignalForecast | null
  observation: EdgeSignalObservation | null
  unit: string
  /** Limite de discordância do motor, para mostrar o quão perto do corte está. */
  maxDisagreement?: number
}

export function ModelDispersion({
  forecast,
  observation,
  unit,
  maxDisagreement = 2.2,
}: ModelDispersionProps) {
  /**
   * Sem previsão não há dispersão para mostrar, e dizer isso é informação: se o
   * ensemble não cobre a data, nenhuma faixa daquele evento pode ser aprovada, e
   * o operador precisa saber que o silêncio vem da falta de dados — não de o
   * motor ter achado o mercado justo.
   */
  if (!forecast) {
    return (
      <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <header className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <h3 className="font-semibold text-white">Dispersão dos modelos</h3>
        </header>

        <p className="text-sm text-slate-400 text-pretty">
          Nenhum centro meteorológico publicou membros para esta data. Sem
          distribuição não existe probabilidade do modelo, então o motor não avalia
          as faixas deste evento — as recusas aqui são por ausência de dados, não
          por preço justo.
        </p>
      </section>
    )
  }

  /**
   * Escala do eixo: p10–p90 estendido para caber as médias de cada modelo.
   *
   * Um modelo pode perfeitamente cair fora do intervalo central de 80% do
   * ensemble combinado — e quando cai, é exatamente o caso que precisa ser visto.
   * Ancorar o eixo apenas em p10/p90 empurraria esse ponto para fora do gráfico.
   */
  const values = [
    forecast.p10,
    forecast.p90,
    forecast.mean,
    ...forecast.models.map((model) => model.mean),
    ...(observation?.maxSoFar !== null && observation?.maxSoFar !== undefined
      ? [observation.maxSoFar]
      : []),
  ]

  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)

  // Folga de 8% em cada lado para nada colar na borda.
  const padding = Math.max((rawMax - rawMin) * 0.08, 0.4)
  const min = rawMin - padding
  const max = rawMax + padding
  const span = max - min || 1

  const position = (value: number) => `${((value - min) / span) * 100}%`

  const disagreementRatio = Math.min(1, forecast.interModelDisagreement / maxDisagreement)

  const disagreementTone =
    disagreementRatio > 0.8
      ? 'text-red-400'
      : disagreementRatio > 0.5
        ? 'text-amber-400'
        : 'text-emerald-400'

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-white">
          <Users className="h-4 w-4 text-cyan-400" />
          Dispersão dos modelos
        </h3>
        <span className="text-xs text-slate-400">
          {forecast.memberCount} membros · {forecast.horizonDays === 0
            ? 'hoje'
            : `D+${forecast.horizonDays}`}
        </span>
      </header>

      {/* Eixo com o intervalo p10–p90, a média e cada modelo */}
      <div className="mb-2 mt-6 flex items-center gap-2">
        <div className="relative h-12 flex-1">
          {/* Trilha de fundo */}
          <div className="absolute top-5 h-2 w-full rounded-full bg-slate-950/80" />

          {/* Intervalo central de 80% do ensemble */}
          <div
            className="absolute top-5 h-2 rounded-full bg-cyan-500/30"
            style={{
              left: position(forecast.p10),
              width: `${((forecast.p90 - forecast.p10) / span) * 100}%`,
            }}
          />

          {/* Média combinada, corrigida de viés */}
          <div
            className="absolute top-3.5 w-0.5 -translate-x-1/2 bg-cyan-300"
            style={{ left: position(forecast.mean), height: '1.25rem' }}
            aria-hidden="true"
          />

          {/* Média de cada centro: onde a discordância fica visível */}
          {forecast.models.map((model) => (
            <div
              key={model.model}
              className="absolute top-4 h-4 w-1.5 -translate-x-1/2 rounded-sm border border-slate-900 bg-amber-400"
              style={{ left: position(model.mean) }}
              title={`${model.model}: ${formatTemperature(model.mean, unit)}`}
            />
          ))}

          {/* Máxima já observada: fato, não previsão. Por isso é sólida. */}
          {observation?.maxSoFar !== null && observation?.maxSoFar !== undefined && (
            <div
              className="absolute top-2 w-1 -translate-x-1/2 bg-emerald-400"
              style={{ left: position(observation.maxSoFar), height: '2rem' }}
              title={`Máxima observada: ${formatTemperature(observation.maxSoFar, unit)}`}
            />
          )}
        </div>
      </div>

      <div className="mb-4 flex justify-between text-xs text-slate-500">
        <span>{formatTemperature(min, unit)}</span>
        <span>{formatTemperature(max, unit)}</span>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-slate-500">Média corrigida</dt>
          <dd className="text-sm font-medium text-cyan-300">
            {formatTemperature(forecast.mean, unit)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Faixa p10–p90</dt>
          <dd className="text-sm font-medium text-slate-300">
            {formatTemperature(forecast.p10, unit)} – {formatTemperature(forecast.p90, unit)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Discordância</dt>
          <dd className={`text-sm font-medium ${disagreementTone}`}>
            {forecast.interModelDisagreement.toFixed(2).replace('.', ',')} °{unit}
            <span className="ml-1 text-xs text-slate-500">
              / {maxDisagreement.toFixed(1).replace('.', ',')}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Correção de viés</dt>
          <dd
            className={`text-sm font-medium ${
              forecast.biasCorrection === 0 ? 'text-slate-500' : 'text-amber-300'
            }`}
          >
            {forecast.biasCorrection >= 0 ? '+' : ''}
            {forecast.biasCorrection.toFixed(2).replace('.', ',')} °{unit}
          </dd>
        </div>
      </dl>

      {/* Cada centro, com quantos membros contribuiu */}
      <ul className="mt-4 flex flex-wrap gap-2">
        {forecast.models.map((model) => (
          <li
            key={model.model}
            className="rounded-lg border border-slate-700/60 bg-slate-950/50 px-2.5 py-1.5"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              {model.model}
            </p>
            <p className="text-sm text-slate-200">
              {formatTemperature(model.mean, unit)}
              <span className="ml-1 text-xs text-slate-500">({model.memberCount})</span>
            </p>
          </li>
        ))}
      </ul>

      {/* Observação: o que o termômetro já registrou */}
      {observation?.available ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <Thermometer className="h-3.5 w-3.5" />
            Termômetro
          </span>
          <span className="text-sm text-slate-300">
            Máxima até agora{' '}
            <strong className="text-emerald-300">
              {formatTemperature(observation.maxSoFar, unit)}
            </strong>
          </span>
          <span className="text-sm text-slate-400">
            Agora {formatTemperature(observation.latest, unit)}
          </span>
          {observation.dayProgress !== null && (
            <span className="text-sm text-slate-400">
              {Math.round(observation.dayProgress * 100)}% do dia decorrido
            </span>
          )}
          {observation.deadBucketsExcluded > 0 && (
            <span className="text-xs text-amber-300">
              {observation.deadBucketsExcluded}{' '}
              {observation.deadBucketsExcluded === 1
                ? 'faixa já impossível'
                : 'faixas já impossíveis'}
            </span>
          )}
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-slate-700/50 bg-slate-950/40 px-3 py-2.5 text-xs text-slate-400">
          Sem leitura do termômetro para esta estação. A previsão não tem piso
          observado, então nenhuma faixa pôde ser eliminada por impossibilidade.
        </p>
      )}
    </section>
  )
}
