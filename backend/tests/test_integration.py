"""
Integration tests for complete workflows.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.main import create_app


@pytest.mark.asyncio
class TestAuthenticationFlow:
    """Test complete authentication flow."""

    async def test_register_login_refresh_flow(self, async_client):
        """Test user registration, login, and token refresh."""
        # Register new user
        register_data = {
            "email": "integration@auraquant.io",
            "username": "integration_user",
            "password": "SecurePass123!",
            "full_name": "Integration User",
        }
        response = await async_client.post("/api/v1/auth/register", json=register_data)
        assert response.status_code == 201
        assert response.json()["email"] == register_data["email"]

        # Login
        login_data = {
            "username": register_data["email"],
            "password": register_data["password"],
        }
        response = await async_client.post("/api/v1/auth/login", json=login_data)
        assert response.status_code == 200
        tokens = response.json()
        assert "access_token" in tokens
        assert "refresh_token" in tokens

        # Use access token
        headers = {"Authorization": f"Bearer {tokens['access_token']}"}
        response = await async_client.get("/api/v1/auth/me", headers=headers)
        assert response.status_code == 200
        assert response.json()["email"] == register_data["email"]

        # Refresh token
        response = await async_client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": tokens["refresh_token"]},
        )
        assert response.status_code == 200
        new_tokens = response.json()
        assert "access_token" in new_tokens


@pytest.mark.asyncio
class TestTradingFlow:
    """Test trading operations."""

    async def test_create_and_manage_order(self, async_client, auth_headers):
        """Test order creation and management."""
        # Create order
        order_data = {
            "market_id": "TRUMP-2024",
            "outcome": "YES",
            "quantity": 100,
            "price": 0.55,
            "order_type": "LIMIT",
        }
        response = await async_client.post(
            "/api/v1/trading/orders", json=order_data, headers=auth_headers
        )
        assert response.status_code == 201
        order = response.json()
        order_id = order["id"]

        # Get order
        response = await async_client.get(
            f"/api/v1/trading/orders/{order_id}", headers=auth_headers
        )
        assert response.status_code == 200
        assert response.json()["quantity"] == 100

        # Get all orders
        response = await async_client.get("/api/v1/trading/orders", headers=auth_headers)
        assert response.status_code == 200
        assert len(response.json()["orders"]) > 0


@pytest.mark.asyncio
class TestPortfolioFlow:
    """Test portfolio operations."""

    async def test_portfolio_creation_and_metrics(self, async_client, auth_headers):
        """Test portfolio creation and metrics calculation."""
        # Create portfolio
        portfolio_data = {
            "name": "Integration Portfolio",
            "description": "Test portfolio",
            "initial_balance": 100000.0,
            "target_allocation": {
                "BTC": 0.4,
                "ETH": 0.3,
                "STABLE": 0.3,
            },
        }
        response = await async_client.post(
            "/api/v1/portfolio",
            json=portfolio_data,
            headers=auth_headers,
        )
        assert response.status_code == 201
        portfolio = response.json()
        portfolio_id = portfolio["id"]

        # Get portfolio
        response = await async_client.get(
            f"/api/v1/portfolio/{portfolio_id}", headers=auth_headers
        )
        assert response.status_code == 200
        assert response.json()["name"] == portfolio_data["name"]

        # Get portfolio metrics
        response = await async_client.get(
            f"/api/v1/portfolio/{portfolio_id}/metrics", headers=auth_headers
        )
        assert response.status_code == 200
        metrics = response.json()
        assert "sharpe_ratio" in metrics
        assert "max_drawdown" in metrics
        assert "total_return" in metrics


@pytest.mark.asyncio
class TestBacktestFlow:
    """Test backtesting operations."""

    async def test_backtest_creation_and_results(self, async_client, auth_headers):
        """Test backtest creation and result retrieval."""
        backtest_data = {
            "name": "Integration Backtest",
            "strategy": "mean_reversion",
            "start_date": "2023-01-01",
            "end_date": "2023-12-31",
            "initial_capital": 100000.0,
            "parameters": {
                "lookback_period": 20,
                "entry_threshold": 2.0,
                "exit_threshold": 1.0,
            },
        }
        response = await async_client.post(
            "/api/v1/backtest/run",
            json=backtest_data,
            headers=auth_headers,
        )
        assert response.status_code == 202  # Async operation
        backtest_id = response.json()["id"]

        # Poll for results
        import time

        for _ in range(10):
            response = await async_client.get(
                f"/api/v1/backtest/{backtest_id}",
                headers=auth_headers,
            )
            if response.status_code == 200:
                backtest = response.json()
                if backtest.get("status") == "completed":
                    break
            time.sleep(1)

        assert response.json()["status"] == "completed"


@pytest.mark.asyncio
class TestHealthAndMonitoring:
    """Test health checks and monitoring."""

    async def test_health_endpoint(self, async_client):
        """Test health check endpoint."""
        response = await async_client.get("/api/health")
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "version" in data
        assert "database" in data

    async def test_metrics_endpoint(self, async_client, auth_headers):
        """Test metrics endpoint."""
        response = await async_client.get("/api/metrics", headers=auth_headers)
        assert response.status_code == 200
        metrics = response.json()
        assert "requests_total" in metrics or "timestamp" in metrics
