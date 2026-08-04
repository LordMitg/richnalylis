"""
Risk management module with VaR, CVaR, Greeks, and stress testing.
Comprehensive risk metrics for trading portfolios.
"""

import numpy as np
import pandas as pd
from typing import Dict, List, Tuple
from scipy import stats
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class RiskCalculator:
    """
    Enterprise risk calculator with multiple risk metrics and stress testing.
    """

    def __init__(self, confidence_level: float = 0.95, lookback_period: int = 252):
        """
        Initialize risk calculator.
        
        Args:
            confidence_level: Confidence level for VaR/CVaR (default 95%)
            lookback_period: Trading days for historical analysis
        """
        self.confidence_level = confidence_level
        self.lookback_period = lookback_period
        self.alpha = 1 - confidence_level
        
        logger.info(
            "RiskCalculator initialized",
            extra={
                "confidence": confidence_level,
                "lookback": lookback_period
            }
        )

    def calculate_var(
        self,
        returns: np.ndarray,
        portfolio_value: float,
        method: str = "historical"
    ) -> Tuple[float, float]:
        """
        Calculate Value at Risk (VaR).
        
        Args:
            returns: Array of returns
            portfolio_value: Total portfolio value
            method: "historical", "parametric", or "monte_carlo"
        
        Returns:
            Tuple of (VaR amount, VaR percentage)
        """
        
        if method == "historical":
            var_pct = np.percentile(returns, (1 - self.confidence_level) * 100)
        
        elif method == "parametric":
            # Assume normal distribution
            mean = np.mean(returns)
            std = np.std(returns)
            var_pct = mean - std * stats.norm.ppf(self.confidence_level)
        
        elif method == "monte_carlo":
            # Monte Carlo simulation
            mean = np.mean(returns)
            std = np.std(returns)
            simulations = np.random.normal(mean, std, 10000)
            var_pct = np.percentile(simulations, (1 - self.confidence_level) * 100)
        
        else:
            raise ValueError(f"Unknown VaR method: {method}")
        
        var_amount = abs(var_pct) * portfolio_value
        
        logger.debug(
            "VaR calculated",
            extra={
                "method": method,
                "var_pct": float(var_pct),
                "var_amount": float(var_amount)
            }
        )
        
        return var_amount, abs(var_pct)

    def calculate_cvar(
        self,
        returns: np.ndarray,
        portfolio_value: float
    ) -> Tuple[float, float]:
        """
        Calculate Conditional Value at Risk (CVaR) / Expected Shortfall.
        Average loss in the worst cases beyond VaR.
        
        Args:
            returns: Array of returns
            portfolio_value: Total portfolio value
        
        Returns:
            Tuple of (CVaR amount, CVaR percentage)
        """
        
        var_pct = np.percentile(returns, (1 - self.confidence_level) * 100)
        cvar_pct = np.mean(returns[returns <= var_pct])
        cvar_amount = abs(cvar_pct) * portfolio_value
        
        logger.debug(
            "CVaR calculated",
            extra={
                "cvar_pct": float(cvar_pct),
                "cvar_amount": float(cvar_amount)
            }
        )
        
        return cvar_amount, abs(cvar_pct)

    def calculate_sharpe_ratio(
        self,
        returns: np.ndarray,
        risk_free_rate: float = 0.02
    ) -> float:
        """
        Calculate Sharpe Ratio (risk-adjusted return).
        Higher is better. >1 is good, >2 is excellent.
        
        Args:
            returns: Array of returns
            risk_free_rate: Annual risk-free rate (default 2%)
        
        Returns:
            Sharpe ratio value
        """
        
        annual_return = np.mean(returns) * 252  # Annualize
        annual_volatility = np.std(returns) * np.sqrt(252)
        
        sharpe = (annual_return - risk_free_rate) / annual_volatility
        
        logger.debug("Sharpe ratio calculated", extra={"sharpe": float(sharpe)})
        
        return float(sharpe)

    def calculate_sortino_ratio(
        self,
        returns: np.ndarray,
        risk_free_rate: float = 0.02,
        target_return: float = 0.0
    ) -> float:
        """
        Calculate Sortino Ratio (downside risk-adjusted return).
        Only penalizes downside volatility.
        
        Args:
            returns: Array of returns
            risk_free_rate: Annual risk-free rate
            target_return: Target/minimum acceptable return
        
        Returns:
            Sortino ratio value
        """
        
        annual_return = np.mean(returns) * 252
        excess_return = annual_return - risk_free_rate
        
        # Downside deviation
        downside_returns = returns[returns < target_return]
        downside_deviation = np.std(downside_returns) * np.sqrt(252)
        
        sortino = excess_return / downside_deviation if downside_deviation > 0 else 0
        
        logger.debug("Sortino ratio calculated", extra={"sortino": float(sortino)})
        
        return float(sortino)

    def calculate_max_drawdown(self, returns: np.ndarray) -> float:
        """
        Calculate Maximum Drawdown.
        Worst peak-to-trough decline from any point.
        
        Args:
            returns: Array of returns
        
        Returns:
            Maximum drawdown (negative value)
        """
        
        cumulative = np.cumprod(1 + returns)
        running_max = np.maximum.accumulate(cumulative)
        drawdown = (cumulative - running_max) / running_max
        max_drawdown = np.min(drawdown)
        
        logger.debug("Max drawdown calculated", extra={"max_dd": float(max_drawdown)})
        
        return float(max_drawdown)

    def calculate_calmar_ratio(
        self,
        returns: np.ndarray,
        periods_per_year: int = 252
    ) -> float:
        """
        Calculate Calmar Ratio (annual return / max drawdown).
        Higher is better.
        
        Args:
            returns: Array of returns
            periods_per_year: Trading periods per year (default 252)
        
        Returns:
            Calmar ratio value
        """
        
        annual_return = np.mean(returns) * periods_per_year
        max_dd = abs(self.calculate_max_drawdown(returns))
        
        calmar = annual_return / max_dd if max_dd > 0 else 0
        
        logger.debug("Calmar ratio calculated", extra={"calmar": float(calmar)})
        
        return float(calmar)

    def calculate_beta(
        self,
        portfolio_returns: np.ndarray,
        market_returns: np.ndarray
    ) -> float:
        """
        Calculate Beta (market sensitivity).
        >1 means more volatile than market, <1 less volatile.
        
        Args:
            portfolio_returns: Portfolio returns
            market_returns: Market benchmark returns
        
        Returns:
            Beta value
        """
        
        covariance = np.cov(portfolio_returns, market_returns)[0][1]
        market_variance = np.var(market_returns)
        beta = covariance / market_variance if market_variance > 0 else 0
        
        logger.debug("Beta calculated", extra={"beta": float(beta)})
        
        return float(beta)

    def stress_test(
        self,
        returns: np.ndarray,
        scenarios: Dict[str, float],
        portfolio_value: float
    ) -> Dict[str, float]:
        """
        Stress test portfolio against scenarios.
        
        Args:
            returns: Portfolio returns
            scenarios: Dict of scenario names to shock percentages
            portfolio_value: Portfolio value
        
        Returns:
            Dict of scenario losses
        """
        
        results = {}
        
        for scenario_name, shock in scenarios.items():
            shocked_returns = returns * (1 + shock)
            var_amount, _ = self.calculate_var(shocked_returns, portfolio_value)
            results[scenario_name] = -var_amount
        
        logger.info(
            "Stress test completed",
            extra={
                "scenarios": len(scenarios),
                "results": results
            }
        )
        
        return results

    def calculate_risk_metrics(
        self,
        returns: np.ndarray,
        portfolio_value: float
    ) -> Dict[str, float]:
        """
        Calculate comprehensive risk metrics.
        
        Args:
            returns: Portfolio returns
            portfolio_value: Portfolio value
        
        Returns:
            Dict with all risk metrics
        """
        
        metrics = {
            "value_at_risk": self.calculate_var(returns, portfolio_value)[1],
            "conditional_var": self.calculate_cvar(returns, portfolio_value)[1],
            "sharpe_ratio": self.calculate_sharpe_ratio(returns),
            "sortino_ratio": self.calculate_sortino_ratio(returns),
            "max_drawdown": self.calculate_max_drawdown(returns),
            "calmar_ratio": self.calculate_calmar_ratio(returns),
            "volatility": float(np.std(returns) * np.sqrt(252))
        }
        
        logger.info("Risk metrics calculated", extra=metrics)
        
        return metrics


class PortfolioRiskAnalyzer:
    """Analyze risk across portfolio positions."""

    def __init__(self):
        """Initialize portfolio risk analyzer."""
        self.logger = logger

    def analyze_correlation(
        self,
        positions: Dict[str, float],
        returns_data: pd.DataFrame
    ) -> np.ndarray:
        """
        Calculate correlation matrix between positions.
        
        Args:
            positions: Dict of position IDs to quantities
            returns_data: DataFrame with returns for each position
        
        Returns:
            Correlation matrix
        """
        
        correlation = returns_data.corr()
        self.logger.debug("Correlation matrix calculated", extra={"shape": correlation.shape})
        
        return correlation.values

    def calculate_portfolio_var(
        self,
        positions: Dict[str, float],
        returns_data: pd.DataFrame,
        total_value: float,
        confidence: float = 0.95
    ) -> float:
        """
        Calculate portfolio VaR considering correlations.
        
        Args:
            positions: Position values
            returns_data: Historical returns
            total_value: Total portfolio value
            confidence: Confidence level
        
        Returns:
            Portfolio VaR
        """
        
        correlation = self.analyze_correlation(positions, returns_data)
        
        # Calculate weighted VaR
        weights = np.array([positions[col] / total_value for col in returns_data.columns])
        portfolio_returns = (returns_data * weights).sum(axis=1)
        
        calculator = RiskCalculator(confidence_level=confidence)
        var_amount, var_pct = calculator.calculate_var(portfolio_returns.values, total_value)
        
        return var_pct
