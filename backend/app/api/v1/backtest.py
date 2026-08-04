"""Backtesting API endpoints."""

from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user
from app.backtesting.backtest_engine import BacktestEngine, MonteCarloSimulator, StrategyOptimizer
from app.db import User
from app.dependencies import get_db
from app.monitoring.logger import get_logger
from app.schemas.backtest_schemas import (
    BacktestMetrics,
    BacktestRequest,
    BacktestResponse,
    MonteCarloAnalysis,
    MonteCarloRequest,
    MonteCarloResponse,
    OptimizationRequest,
    OptimizationResponse,
)

logger = get_logger(__name__)
router = APIRouter(prefix="/backtest", tags=["backtesting"])


@router.post("/run", response_model=BacktestResponse)
async def run_backtest(
    request: BacktestRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Run backtest for strategy."""
    
    try:
        engine = BacktestEngine(
            initial_capital=request.initial_capital,
            commission=request.commission,
            slippage=request.slippage
        )
        
        # In real implementation, fetch historical data from DB/API
        import pandas as pd
        import numpy as np
        
        dates = pd.date_range(end=datetime.utcnow(), periods=request.lookback_days)
        prices = pd.Series(
            np.cumsum(np.random.normal(0.001, 0.02, request.lookback_days)) + 50,
            index=dates
        )
        volume = pd.Series(np.random.randint(1000000, 5000000, request.lookback_days), index=dates)
        
        historical_data = pd.DataFrame({
            "close": prices,
            "volume": volume,
            "open": prices * 0.99,
            "high": prices * 1.01,
            "low": prices * 0.98
        })
        
        # Simple mock strategy
        def simple_strategy(data):
            if len(data) < 20:
                return 0
            sma20 = data["close"].rolling(20).mean().iloc[-1]
            current = data["close"].iloc[-1]
            if current > sma20:
                return 1
            elif current < sma20:
                return -1
            return 0
        
        result = engine.run_backtest(historical_data, simple_strategy, request.market_id)
        
        trades = [
            {
                **trade,
                "date": trade["date"].isoformat() if isinstance(trade["date"], datetime) else trade["date"]
            }
            for trade in result["trades"]
        ]
        
        return BacktestResponse(
            market_id=request.market_id,
            status=result["status"],
            trades=trades,
            equity_curve=result["equity_curve"],
            metrics=BacktestMetrics(**result["metrics"])
        )
    
    except Exception as e:
        logger.error(f"Backtest failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to run backtest"
        )


@router.post("/optimize", response_model=OptimizationResponse)
async def optimize_parameters(
    request: OptimizationRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Optimize strategy parameters."""
    
    try:
        engine = BacktestEngine()
        optimizer = StrategyOptimizer(engine)
        
        # Mock data
        import pandas as pd
        import numpy as np
        
        dates = pd.date_range(end=datetime.utcnow(), periods=365)
        prices = pd.Series(
            np.cumsum(np.random.normal(0.001, 0.02, 365)) + 50,
            index=dates
        )
        
        historical_data = pd.DataFrame({"close": prices})
        
        # Mock strategy function
        def parameterized_strategy(data, window=20):
            if len(data) < window:
                return 0
            sma = data["close"].rolling(window).mean().iloc[-1]
            return 1 if data["close"].iloc[-1] > sma else -1
        
        # Mock parameter ranges
        param_ranges = {"window": (5, 50, 5)}
        
        result = optimizer.optimize_parameters(
            historical_data,
            parameterized_strategy,
            param_ranges,
            request.market_id
        )
        
        return OptimizationResponse(
            best_parameters=result["best_parameters"],
            best_metrics=BacktestMetrics(**result["best_metrics"]),
            total_combinations=result["total_combinations"]
        )
    
    except Exception as e:
        logger.error(f"Optimization failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to optimize parameters"
        )


@router.post("/monte-carlo", response_model=MonteCarloResponse)
async def run_monte_carlo(
    request: MonteCarloRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Run Monte Carlo simulation."""
    
    try:
        engine = BacktestEngine()
        simulator = MonteCarloSimulator(engine)
        
        # Mock returns
        import numpy as np
        historical_returns = np.random.normal(0.001, 0.02, 252)
        
        result = simulator.run_simulation(
            historical_returns,
            num_simulations=request.num_simulations,
            simulation_length=request.simulation_length
        )
        
        return MonteCarloResponse(
            analysis=MonteCarloAnalysis(**result["analysis"]),
            simulation_count=request.num_simulations
        )
    
    except Exception as e:
        logger.error(f"Monte Carlo failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to run simulation"
        )
