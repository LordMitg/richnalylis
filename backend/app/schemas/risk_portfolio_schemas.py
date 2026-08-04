"""Schemas for risk and portfolio management endpoints."""

from datetime import datetime
from decimal import Decimal
from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, RootModel, field_validator


class RiskMetricsResponse(BaseModel):
    """Risk metrics response."""
    value_at_risk: float = Field(..., description="VaR at 95% confidence")
    conditional_var: float = Field(..., description="Expected shortfall")
    sharpe_ratio: float = Field(..., description="Risk-adjusted return")
    sortino_ratio: float = Field(..., description="Downside risk-adjusted return")
    max_drawdown: float = Field(..., description="Worst peak-to-trough decline")
    calmar_ratio: float = Field(..., description="Annual return / max drawdown")
    volatility: float = Field(..., description="Annual volatility")


class StressTestResponse(BaseModel):
    """Stress test results."""
    scenario_name: str
    shock_percentage: float
    estimated_loss: float


class PortfolioCreateRequest(BaseModel):
    """Request to create portfolio."""
    name: str = Field(..., min_length=1, max_length=100)
    initial_capital: float = Field(..., gt=0)
    target_allocation: Optional[Dict[str, float]] = None


class PortfolioResponse(BaseModel):
    """Portfolio response."""
    id: int
    user_id: int
    name: str
    initial_capital: Decimal
    current_value: Decimal
    target_allocation: Dict[str, float]
    status: str
    created_at: datetime
    last_rebalanced_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class PortfolioListResponse(BaseModel):
    """List of portfolios."""
    portfolios: List[PortfolioResponse]
    total: int


class RebalanceRequest(BaseModel):
    """Request to rebalance portfolio."""
    new_allocation: Dict[str, float] = Field(..., description="Target allocation")

    # `@validator` esta deprecado no Pydantic v2 -> usar `@field_validator`
    @field_validator("new_allocation")
    @classmethod
    def validate_allocation(cls, v: Dict[str, float]) -> Dict[str, float]:
        if abs(sum(v.values()) - 1.0) > 0.01:
            raise ValueError("Allocation must sum to 100%")
        return v


class RebalanceResponse(BaseModel):
    """Rebalancing response."""
    action_id: Optional[int]
    trades: Dict[str, Dict]
    completed: bool
    timestamp: datetime


class PortfolioMetricsResponse(BaseModel):
    """Portfolio metrics."""
    period_days: int
    start_value: float
    end_value: float
    return_pct: float
    avg_daily_return: float
    volatility: float
    sharpe_ratio: float
    max_drawdown: float
    total_pnl: float


class PortfolioAllocationResponse(BaseModel):
    """Current portfolio allocation."""
    side: str
    allocated_pct: float
    target_pct: float
    current_value: float
    quantity: float


class PortfolioAllocationListResponse(BaseModel):
    """List of allocations."""
    allocations: List[PortfolioAllocationResponse]
    total_value: float
    cash_available: float
    last_updated: datetime


# Análise Avançada de Risco

class ConcentrationRiskResponse(BaseModel):
    """Métricas de risco de concentração."""
    herfindahl_index: float = Field(..., description="Índice HHI de concentração")
    max_weight: float = Field(..., description="Peso máximo de um ativo")
    max_asset_id: str = Field(..., description="ID do ativo com maior peso")
    top_3_concentration: float = Field(..., description="Concentração dos top 3 ativos")
    equivalent_positions: float = Field(..., description="Número equivalente de posições")
    is_concentrated: bool = Field(..., description="Alerta se concentração > 30%")
    concentration_level: str = Field(..., description="Nível: baixa, moderada ou alta")


class TailRiskResponse(BaseModel):
    """Métricas de tail risk (risco de eventos extremos)."""
    cornish_fisher_var: float = Field(..., description="VaR usando Cornish-Fisher")
    extreme_value_var: float = Field(..., description="VaR usando teoria de valores extremos")
    copula_var: float = Field(..., description="VaR usando cópula Gaussiana")
    tail_index: float = Field(..., description="Índice de cauda (shape parameter)")
    tail_scale: float = Field(..., description="Escala da cauda")


class RiskDecompositionResponse(BaseModel):
    """Decomposição de fontes de risco."""
    volatilities: Dict[str, float] = Field(..., description="Volatilidade por sensor")
    marginal_contributions: Dict[str, float] = Field(..., description="Contribuição marginal")
    incremental_contributions: Dict[str, float] = Field(..., description="Contribuição incremental")
    portfolio_volatility: float = Field(..., description="Volatilidade total do portfólio")
    risk_decomposition_timestamp: str = Field(..., description="Timestamp da análise")


class TemperatureGreeksResponse(BaseModel):
    """Greeks para sensores de temperatura."""
    delta: float = Field(..., description="Sensibilidade à temperatura (delta)")
    gamma: float = Field(..., description="Mudança no delta (gamma)")
    theta: float = Field(..., description="Decaimento no tempo (theta)")
    vega: float = Field(..., description="Sensibilidade à volatilidade (vega)")
    current_temp: float = Field(..., description="Temperatura atual")


class TemperatureGreeksDashboardResponse(RootModel[Dict[str, TemperatureGreeksResponse]]):
    """
    Dashboard de Greeks para todos os sensores.

    No Pydantic v2 modelos "root" usam `RootModel[...]`; o campo `__root__`
    do Pydantic v1 levanta TypeError no import e derrubava a aplicacao.
    Acesse os dados via `.root`.
    """


class StressScenarioResponse(BaseModel):
    """Cenário de estresse de temperatura."""
    description: str = Field(..., description="Descrição do cenário")
    impact_percent: float = Field(..., description="Impacto percentual estimado")
    affected_sensors: int = Field(..., description="Número de sensores afetados")
    critical_asset: Optional[str] = Field(None, description="Ativo crítico afetado")
    correlation_shock: Optional[float] = Field(None, description="Choque de correlação")


class FactorAnalysisResponse(BaseModel):
    """Análise fatorial de drivers de risco."""
    n_factors: int = Field(..., description="Número de fatores analisados")
    eigenvalues: List[float] = Field(..., description="Autovalores dos fatores")
    explained_variance: List[float] = Field(..., description="Variância explicada por fator")
    cumulative_variance: List[float] = Field(..., description="Variância acumulada")
    loadings: Dict[str, Dict[str, float]] = Field(..., description="Factor loadings")
    analysis_timestamp: str = Field(..., description="Timestamp da análise")


class AdvancedRiskDashboardResponse(BaseModel):
    """Dashboard completo de análise avançada de risco."""
    timestamp: str = Field(..., description="Timestamp da análise")
    concentration: ConcentrationRiskResponse
    tail_risk: TailRiskResponse
    risk_decomposition: RiskDecompositionResponse
    temperature_greeks: Dict[str, TemperatureGreeksResponse]
    stress_scenarios: Dict[str, StressScenarioResponse]
    correlation_matrix: List[List[float]] = Field(..., description="Matriz de correlação")
    sensor_count: int = Field(..., description="Número de sensores monitorados")


class ConcentrationAnalysisRequest(BaseModel):
    """Request para análise de concentração."""
    portfolio_id: int = Field(..., description="ID do portfólio")


class TailRiskAnalysisRequest(BaseModel):
    """Request para análise de tail risk."""
    portfolio_id: int = Field(..., description="ID do portfólio")
    methods: Optional[List[str]] = Field(
        ["cornish_fisher", "extreme_value", "copula"],
        description="Métodos para calcular tail risk"
    )


class StressTestRequest(BaseModel):
    """Request para teste de estresse."""
    portfolio_id: int = Field(..., description="ID do portfólio")
    scenarios: Optional[Dict[str, float]] = Field(
        None,
        description="Cenários customizados (nome -> shock %)"
    )


class RiskDecompositionRequest(BaseModel):
    """Request para decomposição de risco."""
    portfolio_id: int = Field(..., description="ID do portfólio")
