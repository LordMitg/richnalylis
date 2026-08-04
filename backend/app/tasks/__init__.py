"""Background tasks module."""

from app.tasks.celery_tasks import (
    TaskScheduler,
    app,
    calculate_risk_metrics,
    daily_risk_assessment,
    execute_orders,
    hourly_market_scan,
    rebalance_portfolio,
    run_backtest,
    scan_markets,
    sync_polymarket_data,
    train_ml_model,
    weekly_model_retraining,
)

__all__ = [
    "app",
    "TaskScheduler",
    "train_ml_model",
    "run_backtest",
    "scan_markets",
    "sync_polymarket_data",
    "execute_orders",
    "rebalance_portfolio",
    "calculate_risk_metrics",
    "hourly_market_scan",
    "daily_risk_assessment",
    "weekly_model_retraining",
]
