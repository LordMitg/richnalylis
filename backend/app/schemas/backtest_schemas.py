"""Schemas for backtesting endpoints."""

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class BacktestRequest(BaseModel):
    """Request to run backtest."""
    market_id: str
    strategy_name: str
    initial_capital: float = Field(default=100000, gt=0)
    commission: float = Field(default=0.001, ge=0, le=0.1)
    slippage: float = Field(default=0.002, ge=0, le=0.1)
    lookback_days: int = Field(default=365, ge=30)


class TradeRecord(BaseModel):
    """Individual trade record."""
    date: str
    type: str
    price: float
    shares: float
    cost: Optional[float]
    proceeds: Optional[float]
    pnl: Optional[float]
    pnl_pct: Optional[float]


class BacktestMetrics(BaseModel):
    """Backtest performance metrics."""
    total_return_pct: float
    annual_return_pct: float
    volatility_pct: float
    sharpe_ratio: float
    calmar_ratio: float
    max_drawdown_pct: float
    win_rate_pct: float
    total_trades: int
    winning_trades: int
    losing_trades: int
    profit_factor: float
    avg_trade_pnl: float


class BacktestResponse(BaseModel):
    """Backtest results response."""
    market_id: str
    status: str
    trades: List[TradeRecord]
    equity_curve: List[float]
    metrics: BacktestMetrics
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class OptimizationRequest(BaseModel):
    """Parameter optimization request."""
    market_id: str
    strategy_name: str
    parameters: Dict[str, tuple]  # param_name -> (min, max, step)


class OptimizationResponse(BaseModel):
    """Optimization results."""
    best_parameters: Dict
    best_metrics: BacktestMetrics
    total_combinations: int


class MonteCarloRequest(BaseModel):
    """Monte Carlo simulation request."""
    market_id: str
    num_simulations: int = Field(default=1000, ge=100, le=10000)
    simulation_length: int = Field(default=252, ge=30)


class MonteCarloAnalysis(BaseModel):
    """Monte Carlo analysis results."""
    mean_final_value: float
    std_final_value: float
    min_final_value: float
    max_final_value: float
    percentile_5: float
    percentile_95: float
    mean_return_pct: float
    std_return_pct: float
    probability_profit: float


class MonteCarloResponse(BaseModel):
    """Monte Carlo response."""
    analysis: MonteCarloAnalysis
    simulation_count: int
