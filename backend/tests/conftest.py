"""
Pytest configuration and shared fixtures for all tests.
Includes database setup, FastAPI test client, and common test data.
"""

import os
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.db import DatabaseConnection
from app.main import create_app

# Override settings for testing
@pytest.fixture(scope="session")
def test_settings():
    """Get test settings."""
    return Settings(
        app_env="testing",
        database_url="sqlite:///:memory:",  # In-memory SQLite for tests
        testing=True,
    )


@pytest.fixture(scope="session")
def test_engine(test_settings):
    """Create test database engine."""
    engine = create_engine(
        test_settings.database_url,
        connect_args={"check_same_thread": False},
        poolclass=None,
    )
    return engine


@pytest.fixture(scope="session")
def test_session_factory(test_engine):
    """Create test session factory."""
    return sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture
def test_db(test_session_factory) -> Generator[Session, None, None]:
    """Get test database session."""
    session = test_session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def app():
    """Create FastAPI test app."""
    app = create_app()
    return app


@pytest.fixture
def client(app) -> TestClient:
    """Get FastAPI test client."""
    return TestClient(app)


@pytest.fixture
def db_session(test_db) -> Generator[Session, None, None]:
    """Provide database session for tests."""
    yield test_db


# Test data fixtures
@pytest.fixture
def sample_user_data():
    """Sample user data for testing."""
    return {
        "email": "test@auraquant.io",
        "username": "test_user",
        "password": "SecurePassword123!",
        "full_name": "Test User",
    }


@pytest.fixture
def sample_order_data():
    """Sample order data for testing."""
    return {
        "market_id": "test_market_123",
        "order_type": "buy",
        "amount": 100.0,
        "price": 0.5,
        "expiration": "2024-12-31T23:59:59Z",
    }


@pytest.fixture
def sample_portfolio_data():
    """Sample portfolio data for testing."""
    return {
        "name": "Test Portfolio",
        "description": "Portfolio for testing",
        "initial_balance": 10000.0,
        "strategy": "ml_ensemble",
    }
