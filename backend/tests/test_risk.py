"""Tests for risk module."""

import pytest
import numpy as np


class TestRiskCalculator:
    """Test risk calculations."""

    def test_var_calculation(self):
        """Test VaR calculation."""
        from app.risk.risk_calculator import RiskCalculator
        
        calc = RiskCalculator()
        
        returns = np.random.normal(0.001, 0.02, 252)
        
        var_amount, var_pct = calc.calculate_var(returns, 100000)
        
        assert var_amount > 0
        assert 0 < var_pct < 0.5

    def test_sharpe_ratio(self):
        """Test Sharpe ratio calculation."""
        from app.risk.risk_calculator import RiskCalculator
        
        calc = RiskCalculator()
        
        returns = np.random.normal(0.001, 0.02, 252)
        sharpe = calc.calculate_sharpe_ratio(returns)
        
        assert isinstance(sharpe, float)

    def test_max_drawdown(self):
        """Test max drawdown calculation."""
        from app.risk.risk_calculator import RiskCalculator
        
        calc = RiskCalculator()
        
        returns = np.random.normal(-0.001, 0.03, 252)
        max_dd = calc.calculate_max_drawdown(returns)
        
        assert max_dd < 0
        assert max_dd > -1

    def test_comprehensive_metrics(self):
        """Test comprehensive risk metrics."""
        from app.risk.risk_calculator import RiskCalculator
        
        calc = RiskCalculator()
        
        returns = np.random.normal(0.001, 0.02, 252)
        metrics = calc.calculate_risk_metrics(returns, 100000)
        
        assert "value_at_risk" in metrics
        assert "sharpe_ratio" in metrics
        assert "max_drawdown" in metrics


class TestPortfolioRiskAnalyzer:
    """Test portfolio risk analysis."""

    def test_correlation_matrix(self):
        """Test correlation calculation."""
        from app.risk.risk_calculator import PortfolioRiskAnalyzer
        
        analyzer = PortfolioRiskAnalyzer()
        
        # Mock returns data
        import pandas as pd
        returns = pd.DataFrame({
            'asset1': np.random.normal(0.001, 0.02, 100),
            'asset2': np.random.normal(0.001, 0.02, 100)
        })
        
        positions = {'asset1': 50000, 'asset2': 50000}
        
        corr = analyzer.analyze_correlation(positions, returns)
        
        assert corr is not None
        assert corr.shape == (2, 2)
