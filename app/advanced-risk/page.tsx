/**
 * Página de Análise Avançada de Risco.
 * Dashboard com métricas de risco, correlação, tail risk, stress scenarios e mais.
 */

"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { getLogger } from "@/lib/logger";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, TrendingUp, TrendingDown, Activity } from "lucide-react";

const logger = getLogger("AdvancedRiskPage");

interface RiskMetrics {
  concentration?: any;
  tail_risk?: any;
  risk_decomposition?: any;
  temperature_greeks?: any;
  stress_scenarios?: any;
  correlation_matrix?: number[][];
  sensor_count?: number;
  timestamp?: string;
}

export default function AdvancedRiskPage() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<RiskMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("overview");

  // Carregar métricas de risco avançadas
  useEffect(() => {
    const loadMetrics = async () => {
      try {
        setLoading(true);
        setError(null);

        const response = await apiClient.get("/api/v1/risk/advanced/comprehensive-dashboard");
        
        logger.info("Métricas de risco carregadas", { 
          sensor_count: response.data.sensor_count 
        });
        
        setMetrics(response.data);
      } catch (err) {
        logger.error("Erro ao carregar métricas", { error: err });
        setError("Falha ao carregar métricas de risco");
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      loadMetrics();
      
      // Recarrega a cada 30 segundos
      const interval = setInterval(loadMetrics, 30000);
      return () => clearInterval(interval);
    }
  }, [user]);

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Alert className="max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Você precisa estar autenticado para acessar esta página.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (loading && !metrics) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Activity className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive" className="m-4">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">Análise Avançada de Risco</h1>
        <p className="text-muted-foreground">
          Monitoramento em tempo real de correlação, concentração, tail risk e stress testing
        </p>
      </div>

      {/* Timestamp */}
      {metrics?.timestamp && (
        <div className="text-sm text-muted-foreground">
          Atualizado em: {new Date(metrics.timestamp).toLocaleTimeString("pt-BR")}
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Visão Geral</TabsTrigger>
          <TabsTrigger value="concentration">Concentração</TabsTrigger>
          <TabsTrigger value="tail-risk">Tail Risk</TabsTrigger>
          <TabsTrigger value="greeks">Greeks</TabsTrigger>
          <TabsTrigger value="stress">Stress</TabsTrigger>
        </TabsList>

        {/* Tab: Visão Geral */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Sensores monitorados */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Sensores Monitorados</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{metrics?.sensor_count || 0}</div>
                <p className="text-xs text-muted-foreground">Dispositivos ativos</p>
              </CardContent>
            </Card>

            {/* Nível de concentração */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Concentração</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <div className="text-2xl font-bold">
                    {metrics?.concentration?.concentration_level === "baixa" && "🟢"}
                    {metrics?.concentration?.concentration_level === "moderada" && "🟡"}
                    {metrics?.concentration?.concentration_level === "alta" && "🔴"}
                  </div>
                  <div>
                    <Badge variant={
                      metrics?.concentration?.concentration_level === "alta" ? "destructive" :
                      metrics?.concentration?.concentration_level === "moderada" ? "secondary" :
                      "default"
                    }>
                      {metrics?.concentration?.concentration_level || "N/A"}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* HHI Index */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">HHI Index</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {metrics?.concentration?.herfindahl_index?.toFixed(3) || "N/A"}
                </div>
                <p className="text-xs text-muted-foreground">Índice de Herfindahl</p>
              </CardContent>
            </Card>

            {/* Equivalente de Posições */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">ENP</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {metrics?.concentration?.equivalent_positions?.toFixed(1) || "N/A"}
                </div>
                <p className="text-xs text-muted-foreground">Posições equivalentes</p>
              </CardContent>
            </Card>
          </div>

          {/* Matriz de Correlação */}
          <Card>
            <CardHeader>
              <CardTitle>Matriz de Correlação</CardTitle>
              <CardDescription>
                Correlação entre sensores de temperatura
              </CardDescription>
            </CardHeader>
            <CardContent>
              {metrics?.correlation_matrix ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody>
                      {metrics.correlation_matrix.map((row, i) => (
                        <tr key={i} className="border-t">
                          {row.map((value, j) => (
                            <td
                              key={j}
                              className={`p-2 text-center ${
                                i === j ? "bg-muted" :
                                value > 0.7 ? "bg-red-50" :
                                value < -0.3 ? "bg-blue-50" :
                                ""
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
              ) : (
                <p className="text-muted-foreground">Dados indisponíveis</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Concentração */}
        <TabsContent value="concentration" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Análise de Concentração</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Peso Máximo</label>
                  <div className="text-2xl font-bold">
                    {(metrics?.concentration?.max_weight * 100)?.toFixed(1)}%
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Ativo: {metrics?.concentration?.max_asset_id}
                  </p>
                </div>

                <div>
                  <label className="text-sm font-medium">Top 3 Concentração</label>
                  <div className="text-2xl font-bold">
                    {(metrics?.concentration?.top_3_concentration * 100)?.toFixed(1)}%
                  </div>
                </div>

                {metrics?.concentration?.is_concentrated && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      {"Portfólio com concentração elevada (>30%)"}
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recomendações</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {metrics?.concentration?.is_concentrated && (
                  <div className="text-sm space-y-2">
                    <p className="font-medium">⚠️ Diversificar portfólio</p>
                    <p className="text-muted-foreground text-xs">
                      A concentração em {metrics.concentration.max_asset_id} está acima do limite recomendado.
                    </p>
                  </div>
                )}
                <div className="text-sm space-y-2">
                  <p className="font-medium">💡 Equivalente de Posições</p>
                  <p className="text-muted-foreground text-xs">
                    Seu portfólio tem efetivamente {metrics?.concentration?.equivalent_positions?.toFixed(1)} posições
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab: Tail Risk */}
        <TabsContent value="tail-risk" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Métricas de Tail Risk</CardTitle>
              <CardDescription>
                Risco de eventos extremos calculado por múltiplos métodos
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">Cornish-Fisher VaR</label>
                  <div className="text-2xl font-bold text-red-600">
                    R$ {metrics?.tail_risk?.cornish_fisher_var?.toFixed(2) || "N/A"}
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium">Extreme Value VaR</label>
                  <div className="text-2xl font-bold text-orange-600">
                    R$ {metrics?.tail_risk?.extreme_value_var?.toFixed(2) || "N/A"}
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium">Copula VaR</label>
                  <div className="text-2xl font-bold text-yellow-600">
                    R$ {metrics?.tail_risk?.copula_var?.toFixed(2) || "N/A"}
                  </div>
                </div>
              </div>

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Tail Index: {metrics?.tail_risk?.tail_index?.toFixed(3)} | 
                  Tail Scale: {metrics?.tail_risk?.tail_scale?.toFixed(3)}
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Greeks */}
        <TabsContent value="greeks" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Temperature Greeks</CardTitle>
              <CardDescription>
                Sensibilidades de cada sensor similar a Greeks de opções
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {metrics?.temperature_greeks &&
                  Object.entries(metrics.temperature_greeks).map(([sensorId, greeks]: any) => (
                    <div key={sensorId} className="border rounded-lg p-4 space-y-3">
                      <h4 className="font-semibold">{sensorId}</h4>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                        <div>
                          <label className="text-muted-foreground">Delta</label>
                          <div className="font-mono">{greeks.delta?.toFixed(2)}</div>
                        </div>
                        <div>
                          <label className="text-muted-foreground">Gamma</label>
                          <div className="font-mono">{greeks.gamma?.toFixed(4)}</div>
                        </div>
                        <div>
                          <label className="text-muted-foreground">Theta</label>
                          <div className="font-mono">{greeks.theta?.toFixed(4)}</div>
                        </div>
                        <div>
                          <label className="text-muted-foreground">Vega</label>
                          <div className="font-mono">{greeks.vega?.toFixed(2)}</div>
                        </div>
                        <div>
                          <label className="text-muted-foreground">Temp</label>
                          <div className="font-mono">{greeks.current_temp?.toFixed(1)}°C</div>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Stress */}
        <TabsContent value="stress" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Cenários de Estresse</CardTitle>
              <CardDescription>
                Impacto estimado de diferentes cenários
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {metrics?.stress_scenarios &&
                  Object.entries(metrics.stress_scenarios).map(([scenarioName, scenario]: any) => (
                    <div key={scenarioName} className="border rounded-lg p-4 space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-semibold">{scenario.description}</h4>
                          <p className="text-sm text-muted-foreground">
                            {scenario.affected_sensors} sensor(es) afetado(s)
                          </p>
                        </div>
                        <Badge variant={
                          scenario.impact_percent < -3 ? "destructive" :
                          scenario.impact_percent < -1 ? "secondary" :
                          "default"
                        }>
                          {scenario.impact_percent > 0 ? "+" : ""}{scenario.impact_percent}%
                        </Badge>
                      </div>
                      {scenario.critical_asset && (
                        <p className="text-xs text-orange-600">
                          Ativo crítico: {scenario.critical_asset}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Footer Info */}
      <Card className="bg-muted">
        <CardContent className="pt-6">
          <p className="text-xs text-muted-foreground">
            💡 Advanced Risk Analytics fornece análise profissional de risco para otimizar seu portfólio de sensores.
            Atualizado em tempo real via WebSocket. Recarrega a cada 30 segundos quando inativo.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
