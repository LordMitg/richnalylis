/**
 * ANÁLISE AVANÇADA DE RISCO
 *
 * Tudo nesta tela vem de `/api/v1/risk`, que calcula VaR, CVaR, concentração,
 * correlação e cenários de estresse sobre as posições abertas de verdade.
 *
 * Duas decisões de UI importantes:
 *  - Sem posição aberta a página diz isso explicitamente, em vez de mostrar
 *    caixas com zero — zero de VaR e "sem exposição a medir" são coisas
 *    diferentes para quem está avaliando risco.
 *  - Cada métrica traz a leitura em uma linha, porque VaR e curtose só ajudam
 *    quem sabe interpretá-los.
 */

'use client'

import { useState } from 'react'
import { AlertCircle, Activity, TrendingDown, TrendingUp } from 'lucide-react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isUnauthorized, useRisk, type RiskPayload } from '@/hooks/useApi'

const currency = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })

const percent = (value: number, decimals = 1) => `${value.toFixed(decimals)}%`

export default function AdvancedRiskPage() {
  const { data, error, isLoading } = useRisk()
  const [activeTab, setActiveTab] = useState('overview')

  if (isUnauthorized(error)) {
    return (
      <div className="flex items-center justify-center min-h-screen p-6">
        <Alert className="max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Sessão expirada. Destrave o cofre novamente para ver a análise de risco.
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  if (error) {
    return (
      <Alert variant="destructive" className="m-6">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    )
  }

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Activity className="h-8 w-8 animate-spin text-muted-foreground" />
        <span className="sr-only">Calculando métricas de risco</span>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold text-balance">Análise Avançada de Risco</h1>
        <p className="text-muted-foreground text-pretty">
          VaR, concentração, correlação e estresse calculados sobre as suas posições abertas
        </p>
        <p className="text-sm text-muted-foreground">
          Medido em {new Date(data.measuredAt).toLocaleTimeString('pt-BR')} ·{' '}
          {data.positionCount} posição(ões) aberta(s)
        </p>
      </header>

      {!data.hasPositions ? (
        <Card>
          <CardHeader>
            <CardTitle>Sem exposição para medir</CardTitle>
            <CardDescription>
              As métricas de risco descrevem posições reais. Nenhuma está aberta agora.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground text-pretty">
              {data.observations[0]}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="concentration">Concentração</TabsTrigger>
            <TabsTrigger value="tail-risk">Cauda</TabsTrigger>
            <TabsTrigger value="stress">Estresse</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <OverviewTab data={data} />
          </TabsContent>

          <TabsContent value="concentration" className="space-y-4">
            <ConcentrationTab data={data} />
          </TabsContent>

          <TabsContent value="tail-risk" className="space-y-4">
            <TailRiskTab data={data} />
          </TabsContent>

          <TabsContent value="stress" className="space-y-4">
            <StressTab data={data} />
          </TabsContent>
        </Tabs>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Leitura do risco</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {data.observations.map((observation) => (
              <li key={observation} className="text-sm text-muted-foreground text-pretty">
                {observation}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}

function Metric({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string
  value: string
  hint?: string
  tone?: 'default' | 'negative' | 'positive'
}) {
  const toneClass =
    tone === 'negative' ? 'text-red-400' : tone === 'positive' ? 'text-emerald-400' : ''

  return (
    <div>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className={`text-2xl font-bold ${toneClass}`}>{value}</p>
      {hint && <p className="text-xs text-muted-foreground text-pretty">{hint}</p>}
    </div>
  )
}

function OverviewTab({ data }: { data: RiskPayload }) {
  const { concentration, volatility, correlation, tailRisk } = data

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <Metric
              label="Exposição bruta"
              value={currency(data.grossExposure)}
              hint="Soma do valor de mercado de todas as posições"
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <Metric
              label="Exposição líquida"
              value={currency(data.netExposure)}
              hint="LONG menos SHORT: o que sobra direcionado"
              tone={data.netExposure < 0 ? 'negative' : 'default'}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <Metric
              label="Volatilidade diária"
              value={volatility ? percent(volatility.dailyPercentage, 2) : '—'}
              hint={
                volatility
                  ? `${percent(volatility.annualizedPercentage, 0)} anualizada · ${volatility.observations} observações`
                  : undefined
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <p className="text-sm font-medium text-muted-foreground">Concentração</p>
            <div className="flex items-center gap-2 mt-1">
              <Badge
                variant={
                  concentration?.level === 'alta'
                    ? 'destructive'
                    : concentration?.level === 'moderada'
                      ? 'secondary'
                      : 'default'
                }
              >
                {concentration?.level ?? '—'}
              </Badge>
              {concentration && (
                <span className="text-sm text-muted-foreground">
                  HHI {concentration.herfindahlIndex.toFixed(3)}
                </span>
              )}
            </div>
            {concentration && (
              <p className="text-xs text-muted-foreground mt-1 text-pretty">
                Equivale a {concentration.equivalentPositions.toFixed(1)} posições independentes
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Decomposição de risco</CardTitle>
          <CardDescription>
            Quanto cada posição contribui para a variância total — as contribuições somam 100%
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Ativo</th>
                  <th className="py-2 pr-4 font-medium">Lado</th>
                  <th className="py-2 pr-4 font-medium text-right">Exposição</th>
                  <th className="py-2 pr-4 font-medium text-right">Peso</th>
                  <th className="py-2 pr-4 font-medium text-right">Vol. diária</th>
                  <th className="py-2 pr-4 font-medium text-right">Contrib. risco</th>
                  <th className="py-2 font-medium text-right">P&amp;L por 1%</th>
                </tr>
              </thead>
              <tbody>
                {data.exposures.map((exposure) => (
                  <tr key={exposure.positionId} className="border-b last:border-0">
                    <td className="py-2 pr-4 font-medium">{exposure.symbol}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          exposure.type === 'SHORT' ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {exposure.type === 'SHORT' ? (
                          <TrendingDown className="h-4 w-4" />
                        ) : (
                          <TrendingUp className="h-4 w-4" />
                        )}
                        {exposure.type}
                      </span>
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {currency(exposure.grossExposure)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {percent(exposure.weight * 100)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {percent(exposure.volatilityDaily, 2)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {percent(exposure.riskContribution * 100)}
                    </td>
                    <td className="py-2 text-right font-mono">
                      {currency(exposure.deltaPerPercent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {correlation && correlation.symbols.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Matriz de correlação</CardTitle>
            <CardDescription>
              Correlação dos retornos de 15 min · média de{' '}
              {percent(correlation.averagePairwise * 100)} entre pares
              {correlation.highestPair
                ? ` · maior entre ${correlation.highestPair.a} e ${correlation.highestPair.b}`
                : ''}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="p-2" />
                    {correlation.symbols.map((symbol) => (
                      <th key={symbol} className="p-2 text-xs font-medium text-muted-foreground">
                        {symbol}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {correlation.matrix.map((row, i) => (
                    <tr key={correlation.symbols[i]} className="border-t">
                      <th className="p-2 text-xs font-medium text-muted-foreground text-left">
                        {correlation.symbols[i]}
                      </th>
                      {row.map((value, j) => (
                        <td
                          key={`${correlation.symbols[i]}-${correlation.symbols[j]}`}
                          className={`p-2 text-center font-mono ${
                            i === j
                              ? 'bg-muted'
                              : value > 0.7
                                ? 'bg-red-500/15 text-red-400'
                                : value < -0.3
                                  ? 'bg-blue-500/15 text-blue-300'
                                  : ''
                          }`}
                        >
                          {value.toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {tailRisk && (
              <p className="text-xs text-muted-foreground mt-3 text-pretty">
                Correlação alta reduz o benefício da diversificação: no estresse as posições caem
                juntas, e é isso que o CVaR de {currency(tailRisk.conditionalVar95)} já reflete.
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </>
  )
}

function ConcentrationTab({ data }: { data: RiskPayload }) {
  const { concentration } = data

  if (!concentration) return null

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Análise de concentração</CardTitle>
          <CardDescription>Herfindahl e pesos calculados sobre a exposição bruta</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Metric
            label="Peso máximo"
            value={percent(concentration.maxWeight * 100)}
            hint={concentration.maxSymbol ? `Ativo: ${concentration.maxSymbol}` : undefined}
          />
          <Metric
            label="Concentração top 3"
            value={percent(concentration.top3Concentration * 100)}
            hint="Fatia da exposição nas três maiores posições"
          />
          <Metric
            label="Posições equivalentes"
            value={concentration.equivalentPositions.toFixed(2)}
            hint={`1/HHI: ${data.positionCount} posições diversificam como ${concentration.equivalentPositions.toFixed(1)}`}
          />

          {concentration.isConcentrated && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                {'Concentração acima de 30% da exposição bruta em um único ativo.'}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Como ler estes números</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div>
            <p className="font-medium">Índice de Herfindahl</p>
            <p className="text-muted-foreground text-xs text-pretty">
              Soma dos quadrados dos pesos. Vai de 1/n (tudo igual) a 1 (uma única posição). O seu
              está em {concentration.herfindahlIndex.toFixed(3)}.
            </p>
          </div>
          <div>
            <p className="font-medium">Posições equivalentes</p>
            <p className="text-muted-foreground text-xs text-pretty">
              É o número de posições de mesmo tamanho que geraria a mesma concentração. Serve para
              ver quando muitas posições pequenas escondem uma dominante.
            </p>
          </div>
          <div>
            <p className="font-medium">Contribuição de risco</p>
            <p className="text-muted-foreground text-xs text-pretty">
              Na aba Visão Geral, a contribuição usa a covariância com o portfólio — por isso uma
              posição pequena mas muito correlacionada pode pesar mais que o seu peso nominal.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function TailRiskTab({ data }: { data: RiskPayload }) {
  const { tailRisk } = data

  if (!tailRisk) return null

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Risco de cauda</CardTitle>
          <CardDescription>
            Perda potencial em 1 dia, estimada por três métodos independentes
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Metric
              label="VaR 95% histórico"
              value={currency(tailRisk.historicalVar95)}
              hint="Perda excedida em 1 de cada 20 dias"
              tone="negative"
            />
            <Metric
              label="VaR 99% histórico"
              value={currency(tailRisk.historicalVar99)}
              hint="Perda excedida em 1 de cada 100 dias"
              tone="negative"
            />
            <Metric
              label="CVaR 95%"
              value={currency(tailRisk.conditionalVar95)}
              hint="Perda média nos 5% piores dias"
              tone="negative"
            />
            <Metric
              label="VaR 99% Cornish-Fisher"
              value={currency(tailRisk.cornishFisherVar99)}
              hint="Ajusta o quantil normal por assimetria e curtose"
              tone="negative"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t pt-4">
            <Metric
              label="Assimetria"
              value={tailRisk.skewness.toFixed(2)}
              hint={
                tailRisk.skewness < 0
                  ? 'Negativa: as perdas extremas são maiores que os ganhos extremos'
                  : 'Positiva: os ganhos extremos superam as perdas extremas'
              }
            />
            <Metric
              label="Curtose em excesso"
              value={tailRisk.excessKurtosis.toFixed(2)}
              hint={
                tailRisk.excessKurtosis > 1
                  ? 'Acima de 0: cauda mais gorda que a normal'
                  : 'Próxima de 0: cauda parecida com a normal'
              }
            />
            <Metric
              label="Índice de cauda (Hill)"
              value={tailRisk.tailIndex === null ? 'insuficiente' : tailRisk.tailIndex.toFixed(2)}
              hint={
                tailRisk.tailIndex === null
                  ? 'Poucas observações na cauda para uma estimativa confiável'
                  : 'Valores menores indicam eventos extremos mais prováveis'
              }
            />
          </div>

          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-pretty">
              A pior perda diária já observada nesta janela foi de{' '}
              {currency(tailRisk.worstObserved)}. Quando o VaR Cornish-Fisher supera o histórico, a
              cauda observada é mais pesada do que a amostra sozinha sugere.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </>
  )
}

function StressTab({ data }: { data: RiskPayload }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cenários de estresse</CardTitle>
        <CardDescription>
          Impacto aplicado às posições atuais, em dólar e em percentual do patrimônio
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3">
          {data.stressScenarios.map((scenario) => (
            <div key={scenario.id} className="border rounded-lg p-4 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-pretty">{scenario.description}</h3>
                  <p className="text-sm text-muted-foreground">
                    {scenario.affectedPositions} posição(ões) afetada(s)
                    {scenario.criticalSymbol ? ` · maior peso em ${scenario.criticalSymbol}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <Badge
                    variant={
                      scenario.impactPercentage < -3
                        ? 'destructive'
                        : scenario.impactPercentage < 0
                          ? 'secondary'
                          : 'default'
                    }
                  >
                    {scenario.impactPercentage > 0 ? '+' : ''}
                    {percent(scenario.impactPercentage, 2)}
                  </Badge>
                  <p className="text-sm font-mono mt-1">{currency(scenario.impactValue)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
