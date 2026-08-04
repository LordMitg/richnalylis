"""
Backtesting engine for strategy simulation and performance analysis.
Supports multiple strategies with detailed metrics and reporting.
"""

import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from typing import Callable, Dict, List, Optional, Tuple
from decimal import Decimal

from app.monitoring.logger import get_logger
from app.risk.risk_calculator import RiskCalculator

logger = get_logger(__name__)


class BacktestEngine:
    """
    Enterprise backtesting engine with comprehensive performance metrics,
    slippage modeling, and detailed trade logging.
    """

    def __init__(
        self,
        initial_capital: float = 100000,
        commission: float = 0.001,
        slippage: float = 0.002
    ):
        """
        Initialize backtest engine.
        
        Args:
            initial_capital: Starting capital
            commission: Trading commission per trade (0.1%)
            slippage: Price slippage (0.2%)
        """
        self.initial_capital = initial_capital
        self.commission = commission
        self.slippage = slippage
        
        self.trades: List[Dict] = []
        self.equity_curve: List[float] = [initial_capital]
        self.positions: Dict[str, Dict] = {}
        
        logger.info(
            "BacktestEngine initialized",
            extra={
                "capital": initial_capital,
                "commission": f"{commission:.2%}",
                "slippage": f"{slippage:.2%}"
            }
        )

    def run_backtest(
        self,
        historical_data: pd.DataFrame,
        strategy_func: Callable,
        market_id: str
    ) -> Dict:
        """
        Run backtest with strategy function.
        
        Args:
            historical_data: DataFrame with OHLCV data (must have 'close' column)
            strategy_func: Function that returns trade signals (1=BUY, -1=SELL, 0=HOLD)
            market_id: Market identifier
        
        Returns:
            Backtest results and metrics
        """
        
        logger.info(
            "Starting backtest",
            extra={
                "market_id": market_id,
                "periods": len(historical_data),
                "date_range": f"{historical_data.index[0]} to {historical_data.index[-1]}"
            }
        )
        
        current_capital = self.initial_capital
        shares_held = 0
        entry_price = 0
        
        for idx in range(1, len(historical_data)):
            current_date = historical_data.index[idx]
            current_price = historical_data['close'].iloc[idx]
            
            # Get strategy signal
            signal = strategy_func(historical_data.iloc[:idx])
            
            # Execute trades
            if signal == 1 and shares_held == 0:  # BUY signal
                slipped_price = current_price * (1 + self.slippage)
                shares_to_buy = current_capital / slipped_price
                cost = shares_to_buy * slipped_price
                cost_with_commission = cost * (1 + self.commission)
                
                if cost_with_commission <= current_capital:
                    shares_held = shares_to_buy
                    entry_price = slipped_price
                    current_capital -= cost_with_commission
                    
                    self.trades.append({
                        "date": current_date,
                        "type": "BUY",
                        "price": float(slipped_price),
                        "shares": float(shares_held),
                        "cost": float(cost_with_commission)
                    })
            
            elif signal == -1 and shares_held > 0:  # SELL signal
                slipped_price = current_price * (1 - self.slippage)
                proceeds = shares_held * slipped_price
                proceeds_after_commission = proceeds * (1 - self.commission)
                
                pnl = proceeds_after_commission - self.trades[-1]["cost"]
                pnl_pct = (pnl / self.trades[-1]["cost"]) * 100
                
                current_capital += proceeds_after_commission
                
                self.trades.append({
                    "date": current_date,
                    "type": "SELL",
                    "price": float(slipped_price),
                    "shares": float(shares_held),
                    "proceeds": float(proceeds_after_commission),
                    "pnl": float(pnl),
                    "pnl_pct": float(pnl_pct)
                })
                
                shares_held = 0
            
            # Update portfolio value
            portfolio_value = current_capital
            if shares_held > 0:
                portfolio_value += shares_held * current_price
            
            self.equity_curve.append(portfolio_value)
        
        # Close any open positions
        if shares_held > 0:
            final_price = historical_data['close'].iloc[-1]
            proceeds = shares_held * final_price
            portfolio_value = current_capital + proceeds
        else:
            portfolio_value = current_capital
        
        # Calculate metrics
        metrics = self._calculate_metrics(portfolio_value, historical_data)
        
        logger.info(
            "Backtest completed",
            extra={
                "market_id": market_id,
                "total_trades": len([t for t in self.trades if t["type"] == "SELL"]),
                "final_value": portfolio_value,
                "return_pct": metrics["total_return_pct"]
            }
        )
        
        return {
            "market_id": market_id,
            "trades": self.trades,
            "equity_curve": self.equity_curve,
            "metrics": metrics,
            "status": "completed"
        }

    def _calculate_metrics(
        self,
        final_value: float,
        historical_data: pd.DataFrame
    ) -> Dict:
        """Calculate backtest performance metrics."""
        
        equity_array = np.array(self.equity_curve)
        returns = np.diff(equity_array) / equity_array[:-1]
        
        # Basic metrics
        total_return = (final_value - self.initial_capital) / self.initial_capital
        annual_return = total_return * (252 / len(historical_data))
        
        # Risk metrics
        volatility = np.std(returns) * np.sqrt(252)
        
        # Win rate
        closed_trades = [t for t in self.trades if t["type"] == "SELL"]
        winning_trades = sum(1 for t in closed_trades if t.get("pnl", 0) > 0)
        win_rate = winning_trades / len(closed_trades) if closed_trades else 0
        
        # Sharpe ratio
        sharpe = (annual_return - 0.02) / volatility if volatility > 0 else 0
        
        # Max drawdown
        running_max = np.maximum.accumulate(equity_array)
        drawdown = (equity_array - running_max) / running_max
        max_drawdown = np.min(drawdown)
        
        # Calmar ratio
        calmar = annual_return / abs(max_drawdown) if max_drawdown != 0 else 0
        
        # Profit factor
        gross_profit = sum(t.get("pnl", 0) for t in closed_trades if t.get("pnl", 0) > 0)
        gross_loss = abs(sum(t.get("pnl", 0) for t in closed_trades if t.get("pnl", 0) < 0))
        profit_factor = gross_profit / gross_loss if gross_loss > 0 else float('inf')
        
        return {
            "total_return_pct": float(total_return * 100),
            "annual_return_pct": float(annual_return * 100),
            "volatility_pct": float(volatility * 100),
            "sharpe_ratio": float(sharpe),
            "calmar_ratio": float(calmar),
            "max_drawdown_pct": float(max_drawdown * 100),
            "win_rate_pct": float(win_rate * 100),
            "total_trades": len(closed_trades),
            "winning_trades": winning_trades,
            "losing_trades": len(closed_trades) - winning_trades,
            "profit_factor": float(profit_factor),
            "avg_trade_pnl": float(np.mean([t.get("pnl", 0) for t in closed_trades])) if closed_trades else 0
        }


class StrategyOptimizer:
    """Optimize strategy parameters using walk-forward analysis."""

    def __init__(self, engine: BacktestEngine):
        """Initialize optimizer."""
        self.engine = engine
        logger.info("StrategyOptimizer initialized")

    def optimize_parameters(
        self,
        historical_data: pd.DataFrame,
        strategy_func: Callable,
        param_ranges: Dict[str, Tuple[int, int, int]],  # param_name -> (min, max, step)
        market_id: str
    ) -> Dict:
        """
        Grid search optimization of strategy parameters.
        
        Args:
            historical_data: Historical OHLCV data
            strategy_func: Strategy function that accepts parameters
            param_ranges: Parameter ranges for optimization
            market_id: Market identifier
        
        Returns:
            Best parameters and performance
        """
        
        logger.info(
            "Starting parameter optimization",
            extra={
                "market_id": market_id,
                "parameters": list(param_ranges.keys())
            }
        )
        
        best_metrics = None
        best_params = None
        
        # Generate parameter combinations
        param_names = list(param_ranges.keys())
        param_lists = []
        
        for param_name in param_names:
            min_val, max_val, step = param_ranges[param_name]
            param_lists.append(list(range(min_val, max_val + 1, step)))
        
        # Grid search
        import itertools
        combinations = list(itertools.product(*param_lists))
        
        for combo in combinations:
            params = dict(zip(param_names, combo))
            
            # Create strategy with these parameters
            def parameterized_strategy(data, p=params):
                return strategy_func(data, **p)
            
            # Run backtest
            result = self.engine.run_backtest(
                historical_data,
                parameterized_strategy,
                market_id
            )
            
            metrics = result["metrics"]
            
            # Track best
            if best_metrics is None or metrics["sharpe_ratio"] > best_metrics["sharpe_ratio"]:
                best_metrics = metrics
                best_params = params
        
        logger.info(
            "Optimization completed",
            extra={
                "best_params": best_params,
                "best_sharpe": best_metrics["sharpe_ratio"]
            }
        )
        
        return {
            "best_parameters": best_params,
            "best_metrics": best_metrics,
            "total_combinations": len(combinations)
        }


class MonteCarloSimulator:
    """Monte Carlo simulation for strategy robustness testing."""

    def __init__(self, engine: BacktestEngine):
        """Initialize simulator."""
        self.engine = engine
        logger.info("MonteCarloSimulator initialized")

    def run_simulation(
        self,
        historical_returns: np.ndarray,
        num_simulations: int = 1000,
        simulation_length: int = 252
    ) -> Dict:
        """
        Run Monte Carlo simulation.
        
        Args:
            historical_returns: Historical return series
            num_simulations: Number of simulations
            simulation_length: Length of each simulation
        
        Returns:
            Simulation results and statistics
        """
        
        logger.info(
            "Running Monte Carlo simulation",
            extra={
                "simulations": num_simulations,
                "length": simulation_length
            }
        )
        
        results = []
        
        for _ in range(num_simulations):
            # Resample returns with replacement
            simulated_returns = np.random.choice(
                historical_returns,
                size=simulation_length,
                replace=True
            )
            
            # Calculate equity curve
            equity = self.engine.initial_capital * np.cumprod(1 + simulated_returns)
            final_value = equity[-1]
            
            # Calculate metrics for this simulation
            total_return = (final_value - self.engine.initial_capital) / self.engine.initial_capital
            max_dd = np.min((equity - np.maximum.accumulate(equity)) / np.maximum.accumulate(equity))
            
            results.append({
                "final_value": float(final_value),
                "total_return": float(total_return),
                "max_drawdown": float(max_dd),
                "equity_curve": equity.tolist()
            })
        
        # Analyze results
        final_values = np.array([r["final_value"] for r in results])
        returns = (final_values - self.engine.initial_capital) / self.engine.initial_capital
        
        analysis = {
            "mean_final_value": float(np.mean(final_values)),
            "std_final_value": float(np.std(final_values)),
            "min_final_value": float(np.min(final_values)),
            "max_final_value": float(np.max(final_values)),
            "percentile_5": float(np.percentile(final_values, 5)),
            "percentile_95": float(np.percentile(final_values, 95)),
            "mean_return_pct": float(np.mean(returns) * 100),
            "std_return_pct": float(np.std(returns) * 100),
            "probability_profit": float(np.sum(returns > 0) / num_simulations * 100)
        }
        
        logger.info("Monte Carlo simulation completed", extra=analysis)
        
        return {
            "simulation_results": results,
            "analysis": analysis
        }
