"""Tests for backtesting module."""

import pytest
import numpy as np
import pandas as pd


class TestBacktestEngine:
    """Test backtesting engine."""

    def test_backtest_run(self):
        """Test backtest execution."""
        from app.backtesting.backtest_engine import BacktestEngine
        
        engine = BacktestEngine(initial_capital=100000)
        
        # Create mock data
        dates = pd.date_range(end='2023-01-01', periods=100)
        data = pd.DataFrame({
            'close': np.cumsum(np.random.normal(0.001, 0.02, 100)) + 50,
            'open': np.cumsum(np.random.normal(0.001, 0.02, 100)) + 50,
            'high': np.cumsum(np.random.normal(0.001, 0.02, 100)) + 51,
            'low': np.cumsum(np.random.normal(0.001, 0.02, 100)) + 49,
            'volume': np.random.randint(1000000, 5000000, 100)
        }, index=dates)
        
        # Simple strategy
        def strategy(data):
            if len(data) < 20:
                return 0
            sma = data['close'].rolling(20).mean().iloc[-1]
            if data['close'].iloc[-1] > sma:
                return 1
            return -1
        
        result = engine.run_backtest(data, strategy, "TEST")
        
        assert result["status"] == "completed"
        assert len(result["trades"]) > 0
        assert "metrics" in result
        assert result["metrics"]["total_return_pct"] is not None


class TestStrategyOptimizer:
    """Test strategy optimization."""

    def test_parameter_optimization(self):
        """Test parameter grid search."""
        from app.backtesting.backtest_engine import BacktestEngine, StrategyOptimizer
        
        engine = BacktestEngine()
        optimizer = StrategyOptimizer(engine)
        
        # Mock data
        dates = pd.date_range(end='2023-01-01', periods=100)
        data = pd.DataFrame({
            'close': np.cumsum(np.random.normal(0.001, 0.02, 100)) + 50
        }, index=dates)
        
        def strategy(data, window=20):
            if len(data) < window:
                return 0
            sma = data['close'].rolling(window).mean().iloc[-1]
            return 1 if data['close'].iloc[-1] > sma else -1
        
        param_ranges = {"window": (5, 20, 5)}
        
        result = optimizer.optimize_parameters(data, strategy, param_ranges, "TEST")
        
        assert result["best_parameters"] is not None
        assert "best_metrics" in result


class TestMonteCarloSimulator:
    """Test Monte Carlo simulation."""

    def test_monte_carlo_simulation(self):
        """Test MC simulation."""
        from app.backtesting.backtest_engine import BacktestEngine, MonteCarloSimulator
        
        engine = BacktestEngine()
        simulator = MonteCarloSimulator(engine)
        
        returns = np.random.normal(0.001, 0.02, 252)
        
        result = simulator.run_simulation(returns, num_simulations=100, simulation_length=50)
        
        assert "analysis" in result
        assert result["analysis"]["probability_profit"] > 0
