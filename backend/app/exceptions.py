"""
Custom exceptions for AuraQuant backend.
Organized by domain for better error handling and debugging.
"""

from typing import Any, Optional


class AuraQuantException(Exception):
    """Base exception for all AuraQuant errors."""

    def __init__(
        self,
        message: str,
        error_code: Optional[str] = None,
        status_code: int = 500,
        details: Optional[dict[str, Any]] = None,
    ):
        self.message = message
        self.error_code = error_code or self.__class__.__name__
        self.status_code = status_code
        self.details = details or {}
        super().__init__(self.message)


# Authentication & Authorization Errors
class AuthenticationError(AuraQuantException):
    """Raised when authentication fails."""

    def __init__(self, message: str = "Authentication failed", details: Optional[dict] = None):
        super().__init__(message, "AUTHENTICATION_ERROR", 401, details)


class InvalidTokenError(AuthenticationError):
    """Raised when JWT token is invalid."""

    def __init__(self, message: str = "Invalid token", details: Optional[dict] = None):
        super().__init__(message, "INVALID_TOKEN", 401, details)


class TokenExpiredError(AuthenticationError):
    """Raised when JWT token has expired."""

    def __init__(self, message: str = "Token expired", details: Optional[dict] = None):
        super().__init__(message, "TOKEN_EXPIRED", 401, details)


class AuthorizationError(AuraQuantException):
    """Raised when user lacks required permissions."""

    def __init__(
        self,
        message: str = "Insufficient permissions",
        details: Optional[dict] = None,
    ):
        super().__init__(message, "AUTHORIZATION_ERROR", 403, details)


class RateLimitExceededError(AuraQuantException):
    """Raised when rate limit is exceeded."""

    def __init__(
        self,
        message: str = "Rate limit exceeded",
        retry_after: Optional[int] = None,
    ):
        details = {"retry_after": retry_after} if retry_after else {}
        super().__init__(message, "RATE_LIMIT_EXCEEDED", 429, details)


# User & Account Errors
class UserNotFoundError(AuraQuantException):
    """Raised when user is not found."""

    def __init__(self, user_id: Optional[str] = None, details: Optional[dict] = None):
        msg = f"User not found: {user_id}" if user_id else "User not found"
        details = details or {}
        if user_id:
            details["user_id"] = user_id
        super().__init__(msg, "USER_NOT_FOUND", 404, details)


class UserAlreadyExistsError(AuraQuantException):
    """Raised when trying to create duplicate user."""

    def __init__(self, email: str, details: Optional[dict] = None):
        details = details or {}
        details["email"] = email
        super().__init__(
            f"User already exists: {email}",
            "USER_ALREADY_EXISTS",
            409,
            details,
        )


class InvalidCredentialsError(AuthenticationError):
    """Raised when credentials are invalid."""

    def __init__(self, message: str = "Invalid credentials"):
        super().__init__(message, "INVALID_CREDENTIALS", 401)


# Validation Errors
class ValidationError(AuraQuantException):
    """Raised when input validation fails."""

    def __init__(self, message: str, field: Optional[str] = None, details: Optional[dict] = None):
        details = details or {}
        if field:
            details["field"] = field
        super().__init__(message, "VALIDATION_ERROR", 422, details)


class InvalidOrderError(ValidationError):
    """Raised when order parameters are invalid."""

    def __init__(self, message: str, details: Optional[dict] = None):
        super().__init__(message, "invalid_order", details)


class InsufficientBalanceError(ValidationError):
    """Raised when insufficient balance for order."""

    def __init__(self, available: float, required: float, details: Optional[dict] = None):
        details = details or {}
        details["available"] = available
        details["required"] = required
        msg = f"Insufficient balance: {available} < {required}"
        super().__init__(msg, "insufficient_balance", details)


# Trading Errors
class TradingError(AuraQuantException):
    """Base exception for trading-related errors."""

    def __init__(
        self,
        message: str,
        error_code: str = "TRADING_ERROR",
        details: Optional[dict] = None,
    ):
        super().__init__(message, error_code, 400, details)


class OrderExecutionError(TradingError):
    """Raised when order execution fails."""

    def __init__(self, message: str, order_id: Optional[str] = None, details: Optional[dict] = None):
        details = details or {}
        if order_id:
            details["order_id"] = order_id
        super().__init__(message, "ORDER_EXECUTION_ERROR", details)


class TradeExecutionError(TradingError):
    """
    Raised when a trade/order could not be executed.

    Usada por app/trading/order_manager.py e app/trading/polymarket_client.py.
    Aceita apenas a mensagem como argumento posicional.
    """

    def __init__(self, message: str, details: Optional[dict] = None):
        super().__init__(message, "TRADE_EXECUTION_ERROR", details)


class OrderNotFoundError(TradingError):
    """
    Raised when an order cannot be located.

    Usada por app/trading/order_manager.py. Retorna 404 em vez do 400 padrao
    de TradingError, pois trata-se de um recurso inexistente.
    """

    def __init__(self, message: str = "Order not found", details: Optional[dict] = None):
        super().__init__(message, "ORDER_NOT_FOUND", details)
        self.status_code = 404


class PositionError(TradingError):
    """
    Raised for invalid position state or lifecycle operations.

    Usada por app/trading/position_manager.py e app/api/v1/trading.py.
    """

    def __init__(self, message: str, details: Optional[dict] = None):
        super().__init__(message, "POSITION_ERROR", details)


class APIException(AuraQuantException):
    """
    Raised when an outbound HTTP API call fails.

    Usada por app/trading/polymarket_client.py, que a instancia apenas com a
    mensagem. Mantida separada de ExternalServiceError porque esta ultima
    exige `service_name` como primeiro argumento.
    """

    def __init__(
        self,
        message: str,
        status_code: int = 502,
        details: Optional[dict] = None,
    ):
        super().__init__(message, "API_EXCEPTION", status_code, details)


class MarketClosedError(TradingError):
    """Raised when market is closed."""

    def __init__(self, market_id: Optional[str] = None, details: Optional[dict] = None):
        details = details or {}
        if market_id:
            details["market_id"] = market_id
        super().__init__("Market is currently closed", "MARKET_CLOSED", details)


class PolymarketAPIError(TradingError):
    """Raised when Polymarket API call fails."""

    def __init__(
        self,
        message: str,
        status_code: Optional[int] = None,
        details: Optional[dict] = None,
    ):
        details = details or {}
        if status_code:
            details["status_code"] = status_code
        super().__init__(message, "POLYMARKET_API_ERROR", details)


# Portfolio Errors
class PortfolioError(AuraQuantException):
    """Base exception for portfolio-related errors."""

    def __init__(
        self,
        message: str,
        error_code: str = "PORTFOLIO_ERROR",
        details: Optional[dict] = None,
    ):
        super().__init__(message, error_code, 400, details)


class PortfolioNotFoundError(PortfolioError):
    """Raised when portfolio is not found."""

    def __init__(self, portfolio_id: str, details: Optional[dict] = None):
        details = details or {}
        details["portfolio_id"] = portfolio_id
        super().__init__(
            f"Portfolio not found: {portfolio_id}",
            "PORTFOLIO_NOT_FOUND",
            details,
        )


class RebalancingError(PortfolioError):
    """Raised when rebalancing fails."""

    def __init__(self, message: str, details: Optional[dict] = None):
        super().__init__(message, "REBALANCING_ERROR", details)


# ML & Prediction Errors
class MLError(AuraQuantException):
    """Base exception for ML-related errors."""

    def __init__(
        self,
        message: str,
        error_code: str = "ML_ERROR",
        details: Optional[dict] = None,
    ):
        super().__init__(message, error_code, 500, details)


class ModelNotFoundError(MLError):
    """Raised when model is not found."""

    def __init__(self, model_name: str, details: Optional[dict] = None):
        details = details or {}
        details["model_name"] = model_name
        super().__init__(
            f"Model not found: {model_name}",
            "MODEL_NOT_FOUND",
            details,
        )


class PredictionError(MLError):
    """Raised when prediction fails."""

    def __init__(self, message: str, model_name: Optional[str] = None, details: Optional[dict] = None):
        details = details or {}
        if model_name:
            details["model_name"] = model_name
        super().__init__(message, "PREDICTION_ERROR", details)


class ModelTrainingError(MLError):
    """Raised when model training fails."""

    def __init__(self, model_name: str, message: str, details: Optional[dict] = None):
        details = details or {}
        details["model_name"] = model_name
        super().__init__(
            f"Training failed for {model_name}: {message}",
            "MODEL_TRAINING_ERROR",
            details,
        )


# Risk Errors
class RiskError(AuraQuantException):
    """Base exception for risk-related errors."""

    def __init__(
        self,
        message: str,
        error_code: str = "RISK_ERROR",
        details: Optional[dict] = None,
    ):
        super().__init__(message, error_code, 400, details)


class RiskLimitExceededError(RiskError):
    """Raised when risk limit is exceeded."""

    def __init__(
        self,
        limit_name: str,
        current: float,
        limit: float,
        details: Optional[dict] = None,
    ):
        details = details or {}
        details["limit_name"] = limit_name
        details["current"] = current
        details["limit"] = limit
        msg = f"{limit_name} limit exceeded: {current} > {limit}"
        super().__init__(msg, "RISK_LIMIT_EXCEEDED", details)


# Database Errors
class DatabaseError(AuraQuantException):
    """Base exception for database errors."""

    def __init__(
        self,
        message: str,
        error_code: str = "DATABASE_ERROR",
        details: Optional[dict] = None,
    ):
        super().__init__(message, error_code, 500, details)


class DatabaseConnectionError(DatabaseError):
    """Raised when database connection fails."""

    def __init__(self, details: Optional[dict] = None):
        super().__init__(
            "Failed to connect to database",
            "DATABASE_CONNECTION_ERROR",
            details,
        )


class QueryExecutionError(DatabaseError):
    """Raised when query execution fails."""

    def __init__(self, message: str, details: Optional[dict] = None):
        super().__init__(message, "QUERY_EXECUTION_ERROR", details)


# External Service Errors
class ExternalServiceError(AuraQuantException):
    """Base exception for external service errors."""

    def __init__(
        self,
        service_name: str,
        message: str,
        details: Optional[dict] = None,
    ):
        details = details or {}
        details["service_name"] = service_name
        super().__init__(
            f"{service_name} error: {message}",
            "EXTERNAL_SERVICE_ERROR",
            500,
            details,
        )


# Cache Errors
class CacheError(AuraQuantException):
    """Base exception for cache-related errors."""

    def __init__(
        self,
        message: str,
        error_code: str = "CACHE_ERROR",
        details: Optional[dict] = None,
    ):
        super().__init__(message, error_code, 500, details)


# Configuration Errors
class ConfigurationError(AuraQuantException):
    """Raised when configuration is invalid."""

    def __init__(self, message: str, details: Optional[dict] = None):
        super().__init__(message, "CONFIGURATION_ERROR", 500, details)
