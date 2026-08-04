"""
Dependency injection container for FastAPI.
Provides shared dependencies used across routes and services.
"""

from typing import Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import DatabaseConnection, get_db
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


class DIContainer:
    """Central dependency injection container for the application."""

    _settings = settings
    _logger = logger

    @staticmethod
    def get_settings():
        """Get application settings."""
        return DIContainer._settings

    @staticmethod
    def get_logger(name: str):
        """Get logger instance."""
        return get_logger(name)

    @staticmethod
    def get_database_connection() -> DatabaseConnection:
        """Get database connection instance."""
        return DatabaseConnection

    @staticmethod
    def verify_database() -> bool:
        """Verify database is healthy."""
        return DatabaseConnection.health_check()


# Export common dependency functions for FastAPI route handlers
def get_current_user_id(token: Optional[str] = None) -> str:
    """
    Extract and validate user ID from JWT token.
    This is a placeholder - will be implemented in auth/security.py

    Args:
        token: JWT token from Authorization header

    Returns:
        User ID from token

    Raises:
        AuthenticationError: If token is invalid
    """
    # Implementation in Phase 2: Auth & Security
    if not token:
        raise ValueError("No token provided")
    return token


def verify_database_connection() -> Session:
    """Verify database connection is available."""
    if not DatabaseConnection.health_check():
        raise ConnectionError("Database connection failed")
    return DatabaseConnection.get_session()


async def startup_events() -> None:
    """Run startup events."""
    logger.info("Starting AuraQuant Backend")

    # Initialize database
    DatabaseConnection.initialize()
    logger.info("Database initialized")

    # Verify database connection
    if not DatabaseConnection.health_check():
        logger.error("Database health check failed on startup")
        raise RuntimeError("Failed to initialize database")

    logger.info("All startup events completed successfully")


async def shutdown_events() -> None:
    """Run shutdown events."""
    logger.info("Shutting down AuraQuant Backend")

    # Close database connections
    await DatabaseConnection.close()

    logger.info("All shutdown events completed")
