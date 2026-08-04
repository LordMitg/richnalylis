"""
Global constants for AuraQuant backend.
"""

from enum import Enum
from typing import Final

# User Roles
class UserRole(str, Enum):
    """User role enumeration for RBAC."""
    ADMIN = "admin"
    TRADER = "trader"
    ANALYST = "analyst"
    VIEWER = "viewer"


# Order Status
class OrderStatus(str, Enum):
    """Order status enumeration."""
    PENDING = "pending"
    OPEN = "open"
    PARTIALLY_FILLED = "partially_filled"
    FILLED = "filled"
    CANCELLED = "cancelled"
    REJECTED = "rejected"
    EXPIRED = "expired"


# Order Type
class OrderType(str, Enum):
    """Order type enumeration."""
    BUY = "buy"
    SELL = "sell"


# Portfolio Action Type
class PortfolioActionType(str, Enum):
    """Portfolio action type for tracking."""
    BUY = "buy"
    SELL = "sell"
    REBALANCE = "rebalance"
    DEPOSIT = "deposit"
    WITHDRAWAL = "withdrawal"


# Risk Level
class RiskLevel(str, Enum):
    """Risk level classification."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


# Market Regime
class MarketRegime(str, Enum):
    """Market regime classification."""
    BULL = "bull"
    BEAR = "bear"
    SIDEWAYS = "sideways"


# Model Type
class ModelType(str, Enum):
    """ML model type enumeration."""
    XGBOOST = "xgboost"
    PROPHET = "prophet"
    SKLEARN = "sklearn"
    PYTORCH = "pytorch"


# Prediction Confidence
class PredictionConfidence(str, Enum):
    """Prediction confidence level."""
    VERY_LOW = "very_low"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    VERY_HIGH = "very_high"


# HTTP Status Codes
HTTP_200_OK: Final[int] = 200
HTTP_201_CREATED: Final[int] = 201
HTTP_204_NO_CONTENT: Final[int] = 204
HTTP_400_BAD_REQUEST: Final[int] = 400
HTTP_401_UNAUTHORIZED: Final[int] = 401
HTTP_403_FORBIDDEN: Final[int] = 403
HTTP_404_NOT_FOUND: Final[int] = 404
HTTP_409_CONFLICT: Final[int] = 409
HTTP_422_UNPROCESSABLE_ENTITY: Final[int] = 422
HTTP_500_INTERNAL_SERVER_ERROR: Final[int] = 500
HTTP_503_SERVICE_UNAVAILABLE: Final[int] = 503

# Time Constants
SECONDS_PER_MINUTE: Final[int] = 60
SECONDS_PER_HOUR: Final[int] = 3600
SECONDS_PER_DAY: Final[int] = 86400
SECONDS_PER_WEEK: Final[int] = 604800

# Trading Constants
MIN_ORDER_SIZE: Final[float] = 0.001
MAX_ORDER_SIZE: Final[float] = 1000000.0
MIN_PRICE: Final[float] = 0.0001
MAX_PRICE: Final[float] = 0.9999

# ML Constants
MIN_ENSEMBLE_CONFIDENCE: Final[float] = 0.5
MODEL_PREDICTION_TIMEOUT_SECONDS: Final[int] = 5
MODEL_CACHE_EXPIRY_SECONDS: Final[int] = 3600

# Risk Constants
MAX_POSITION_SIZE_PCT: Final[float] = 0.20  # 20% of portfolio
MAX_LEVERAGE: Final[float] = 2.0
MIN_VAR_CONFIDENCE: Final[float] = 0.95

# Cache Keys
CACHE_MARKET_DATA: Final[str] = "market:data:{}"
CACHE_USER_POSITIONS: Final[str] = "user:positions:{}"
CACHE_PORTFOLIO_METRICS: Final[str] = "portfolio:metrics:{}"
CACHE_PREDICTIONS: Final[str] = "predictions:{}:{}"
CACHE_MODEL_STATE: Final[str] = "model:state:{}"

# Error Messages
MSG_UNAUTHORIZED = "Unauthorized access"
MSG_FORBIDDEN = "Forbidden"
MSG_NOT_FOUND = "Resource not found"
MSG_INTERNAL_ERROR = "Internal server error"
MSG_RATE_LIMITED = "Rate limit exceeded"
MSG_INVALID_INPUT = "Invalid input data"
MSG_INSUFFICIENT_BALANCE = "Insufficient balance"
MSG_MARKET_CLOSED = "Market is closed"
MSG_ORDER_REJECTED = "Order rejected"
MSG_INVALID_ORDER = "Invalid order parameters"

# Polymarket Constants
POLYMARKET_MARKET_CLOSED_TIME = 23  # Markets typically close at 11 PM UTC
POLYMARKET_MARKET_OPEN_TIME = 0

# Feature Engineering
N_FEATURES: Final[int] = 80  # Total features for ML
LOOKBACK_PERIOD_DAYS: Final[int] = 365
PREDICTION_HORIZON_HOURS: Final[int] = 24

# Backtesting
BACKTEST_MIN_PERIODS: Final[int] = 252  # 1 year of trading days
BACKTEST_MAX_DRAWDOWN_PCT: Final[float] = 0.40  # 40%
BACKTEST_MIN_SHARPE_RATIO: Final[float] = 1.0

# WebSocket
WS_MAX_CONCURRENT_CONNECTIONS: Final[int] = 10000
WS_MESSAGE_QUEUE_SIZE: Final[int] = 1000
WS_HEARTBEAT_INTERVAL_SECONDS: Final[int] = 30
WS_CONNECTION_TIMEOUT_SECONDS: Final[int] = 300

# Audit & Logging
AUDIT_LOG_RETENTION_DAYS: Final[int] = 365
ERROR_LOG_RETENTION_DAYS: Final[int] = 90
