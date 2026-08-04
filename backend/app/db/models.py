"""SQLAlchemy ORM models for all database entities."""

from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, Boolean, Enum, Float, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.constants import (
    MarketRegime,
    ModelType,
    OrderStatus,
    OrderType,
    PortfolioActionType,
    PredictionConfidence,
    RiskLevel,
    UserRole,
)
from app.db.base import Base


# ==================== User & Authentication ====================
class User(Base):
    """User model for authentication and authorization."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    username: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    roles: Mapped[str] = mapped_column(String(500), default="viewer")  # JSON array as string
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    last_login: Mapped[Optional[datetime]] = mapped_column(nullable=True)

    # Relationships
    portfolios: Mapped[list["Portfolio"]] = relationship(
        "Portfolio",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    orders: Mapped[list["Order"]] = relationship(
        "Order",
        back_populates="user",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_users_email_active", "email", "is_active"),
        Index("ix_users_created_at", "created_at"),
    )


# ==================== Trading & Orders ====================
class Market(Base):
    """Market model for Polymarket markets."""

    __tablename__ = "markets"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    title: Mapped[str] = mapped_column(String(500), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    polymarket_id: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    volume_24h: Mapped[float] = mapped_column(Float, default=0.0)
    best_bid: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    best_ask: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    last_price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    resolution_date: Mapped[Optional[datetime]] = mapped_column(nullable=True)
    tags: Mapped[str] = mapped_column(String(1000), default="")  # Comma-separated

    # Relationships
    orders: Mapped[list["Order"]] = relationship(
        "Order",
        back_populates="market",
        cascade="all, delete-orphan",
    )
    predictions: Mapped[list["Prediction"]] = relationship(
        "Prediction",
        back_populates="market",
        cascade="all, delete-orphan",
    )
    market_data: Mapped[list["MarketData"]] = relationship(
        "MarketData",
        back_populates="market",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_markets_polymarket_id", "polymarket_id"),
        Index("ix_markets_created_at", "created_at"),
    )


class Order(Base):
    """Order model for trading orders."""

    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(50), ForeignKey("users.id"), nullable=False, index=True)
    market_id: Mapped[str] = mapped_column(String(100), ForeignKey("markets.id"), nullable=False, index=True)
    order_type: Mapped[str] = mapped_column(Enum(OrderType), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    price: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(Enum(OrderStatus), default=OrderStatus.PENDING, index=True)
    filled_amount: Mapped[float] = mapped_column(Float, default=0.0)
    fee: Mapped[float] = mapped_column(Float, default=0.0)
    polymarket_order_id: Mapped[Optional[str]] = mapped_column(String(100), unique=True, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    user: Mapped["User"] = relationship("User", back_populates="orders")
    market: Mapped["Market"] = relationship("Market", back_populates="orders")

    __table_args__ = (
        Index("ix_orders_user_id_created_at", "user_id", "created_at"),
        Index("ix_orders_market_id_created_at", "market_id", "created_at"),
        Index("ix_orders_status", "status"),
    )


class Position(Base):
    """Position model for current open positions."""

    __tablename__ = "positions"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(50), ForeignKey("users.id"), nullable=False, index=True)
    market_id: Mapped[str] = mapped_column(String(100), ForeignKey("markets.id"), nullable=False, index=True)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    entry_price: Mapped[float] = mapped_column(Float, nullable=False)
    current_price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    unrealized_pnl: Mapped[float] = mapped_column(Float, default=0.0)

    __table_args__ = (
        UniqueConstraint("user_id", "market_id", name="uq_positions_user_market"),
        Index("ix_positions_user_id", "user_id"),
    )


# ==================== Portfolio ====================
class Portfolio(Base):
    """Portfolio model for user portfolios."""

    __tablename__ = "portfolios"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(50), ForeignKey("users.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    initial_balance: Mapped[float] = mapped_column(Float, nullable=False)
    current_balance: Mapped[float] = mapped_column(Float, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    strategy: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)  # ml_ensemble, etc
    rebalance_frequency_hours: Mapped[int] = mapped_column(default=24)

    # Relationships
    user: Mapped["User"] = relationship("User", back_populates="portfolios")
    actions: Mapped[list["PortfolioAction"]] = relationship(
        "PortfolioAction",
        back_populates="portfolio",
        cascade="all, delete-orphan",
    )
    metrics: Mapped[list["PortfolioMetrics"]] = relationship(
        "PortfolioMetrics",
        back_populates="portfolio",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_portfolios_user_id_active", "user_id", "is_active"),
        Index("ix_portfolios_created_at", "created_at"),
    )


class PortfolioAction(Base):
    """Portfolio action model for tracking trades and rebalancing."""

    __tablename__ = "portfolio_actions"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    portfolio_id: Mapped[str] = mapped_column(String(100), ForeignKey("portfolios.id"), nullable=False, index=True)
    action_type: Mapped[str] = mapped_column(Enum(PortfolioActionType), nullable=False)
    market_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    details: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON

    # Relationships
    portfolio: Mapped["Portfolio"] = relationship("Portfolio", back_populates="actions")

    __table_args__ = (
        Index("ix_portfolio_actions_portfolio_id_type", "portfolio_id", "action_type"),
        Index("ix_portfolio_actions_created_at", "created_at"),
    )


class PortfolioMetrics(Base):
    """Portfolio daily metrics model."""

    __tablename__ = "portfolio_metrics"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    portfolio_id: Mapped[str] = mapped_column(String(100), ForeignKey("portfolios.id"), nullable=False, index=True)
    date: Mapped[datetime] = mapped_column(nullable=False, index=True)
    balance: Mapped[float] = mapped_column(Float, nullable=False)
    daily_return: Mapped[float] = mapped_column(Float, default=0.0)
    cumulative_return: Mapped[float] = mapped_column(Float, default=0.0)
    drawdown: Mapped[float] = mapped_column(Float, default=0.0)
    sharpe_ratio: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sortino_ratio: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    # Relationships
    portfolio: Mapped["Portfolio"] = relationship("Portfolio", back_populates="metrics")

    __table_args__ = (
        UniqueConstraint("portfolio_id", "date", name="uq_portfolio_metrics_portfolio_date"),
        Index("ix_portfolio_metrics_date", "date"),
    )


# ==================== ML & Predictions ====================
class Prediction(Base):
    """Prediction model for ML model predictions."""

    __tablename__ = "predictions"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    market_id: Mapped[str] = mapped_column(String(100), ForeignKey("markets.id"), nullable=False, index=True)
    model_id: Mapped[str] = mapped_column(String(100), ForeignKey("models.id"), nullable=False)
    predicted_price: Mapped[float] = mapped_column(Float, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)  # 0.0 to 1.0
    confidence_level: Mapped[str] = mapped_column(Enum(PredictionConfidence), nullable=False)
    forecast_horizon_hours: Mapped[int] = mapped_column(default=24)
    actual_price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    accuracy: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # Calculated after resolution

    # Relationships
    market: Mapped["Market"] = relationship("Market", back_populates="predictions")
    model: Mapped["Model"] = relationship("Model", back_populates="predictions")

    __table_args__ = (
        Index("ix_predictions_market_id_created_at", "market_id", "created_at"),
        Index("ix_predictions_model_id", "model_id"),
    )


class Model(Base):
    """ML Model model for tracking model versions."""

    __tablename__ = "models"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    model_type: Mapped[str] = mapped_column(Enum(ModelType), nullable=False, index=True)
    version: Mapped[str] = mapped_column(String(50), nullable=False)
    training_date: Mapped[datetime] = mapped_column(nullable=False)
    accuracy: Mapped[float] = mapped_column(Float, default=0.0)
    parameters: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    predictions: Mapped[list["Prediction"]] = relationship(
        "Prediction",
        back_populates="model",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        UniqueConstraint("model_type", "version", name="uq_models_type_version"),
        Index("ix_models_created_at", "created_at"),
    )


# ==================== Risk & Market Data ====================
class RiskMetrics(Base):
    """Risk metrics model for portfolio risk tracking."""

    __tablename__ = "risk_metrics"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    portfolio_id: Mapped[str] = mapped_column(String(100), ForeignKey("portfolios.id"), nullable=False, index=True)
    calculated_at: Mapped[datetime] = mapped_column(nullable=False, index=True)
    var_95: Mapped[float] = mapped_column(Float, nullable=False)  # Value at Risk 95%
    cvar_95: Mapped[float] = mapped_column(Float, nullable=False)  # Conditional VaR 95%
    max_drawdown: Mapped[float] = mapped_column(Float, default=0.0)
    volatility: Mapped[float] = mapped_column(Float, default=0.0)
    risk_level: Mapped[str] = mapped_column(Enum(RiskLevel), default=RiskLevel.MEDIUM)
    correlation_matrix: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON

    __table_args__ = (
        Index("ix_risk_metrics_portfolio_id", "portfolio_id"),
        Index("ix_risk_metrics_calculated_at", "calculated_at"),
    )


class MarketData(Base):
    """Market data model for OHLCV historical data."""

    __tablename__ = "market_data"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    market_id: Mapped[str] = mapped_column(String(100), ForeignKey("markets.id"), nullable=False, index=True)
    timestamp: Mapped[datetime] = mapped_column(nullable=False, index=True)
    open_price: Mapped[float] = mapped_column(Float, nullable=False)
    high_price: Mapped[float] = mapped_column(Float, nullable=False)
    low_price: Mapped[float] = mapped_column(Float, nullable=False)
    close_price: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[float] = mapped_column(Float, default=0.0)

    # Relationships
    market: Mapped["Market"] = relationship("Market", back_populates="market_data")

    __table_args__ = (
        UniqueConstraint("market_id", "timestamp", name="uq_market_data_market_timestamp"),
        Index("ix_market_data_timestamp", "timestamp"),
    )


class MarketRegimeDetection(Base):
    """Market regime detection model."""

    __tablename__ = "market_regime_detection"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    market_id: Mapped[str] = mapped_column(String(100), ForeignKey("markets.id"), nullable=False, index=True)
    regime: Mapped[str] = mapped_column(Enum(MarketRegime), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)  # 0.0 to 1.0
    detected_at: Mapped[datetime] = mapped_column(nullable=False, index=True)

    __table_args__ = (
        Index("ix_market_regime_detection_market_id", "market_id"),
        Index("ix_market_regime_detection_detected_at", "detected_at"),
    )


# ==================== Backtesting ====================
class Backtest(Base):
    """Backtest results model."""

    __tablename__ = "backtests"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(50), ForeignKey("users.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    strategy: Mapped[str] = mapped_column(String(100), nullable=False)
    start_date: Mapped[datetime] = mapped_column(nullable=False)
    end_date: Mapped[datetime] = mapped_column(nullable=False)
    initial_balance: Mapped[float] = mapped_column(Float, nullable=False)
    final_balance: Mapped[float] = mapped_column(Float, nullable=False)
    total_return: Mapped[float] = mapped_column(Float, default=0.0)
    sharpe_ratio: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    max_drawdown: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    win_rate: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    parameters: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON
    results: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON

    __table_args__ = (
        Index("ix_backtests_user_id", "user_id"),
        Index("ix_backtests_created_at", "created_at"),
    )


# ==================== Monitoring & Logging ====================
class AuditLog(Base):
    """Audit log model for tracking all significant actions."""

    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(50), ForeignKey("users.id"), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(50), nullable=False)
    resource_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    details: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON
    ip_address: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="success", index=True)

    __table_args__ = (
        Index("ix_audit_logs_user_id_action", "user_id", "action"),
        Index("ix_audit_logs_created_at", "created_at"),
    )


class HealthCheckLog(Base):
    """Health check log model for monitoring."""

    __tablename__ = "health_check_logs"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    service_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False)  # healthy, degraded, unhealthy
    details: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON

    __table_args__ = (
        Index("ix_health_check_logs_service_name", "service_name"),
        Index("ix_health_check_logs_created_at", "created_at"),
    )
