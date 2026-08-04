"""
Database connection management with connection pooling and session factory.
Handles PostgreSQL connections via SQLAlchemy with optimized pool settings.
"""

from typing import Generator, Optional

from sqlalchemy import create_engine, event, pool
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.exceptions import DatabaseConnectionError
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


class DatabaseConnection:
    """Manages database connection and session factory."""

    _engine: Optional[Engine] = None
    _session_factory: Optional[sessionmaker] = None

    @classmethod
    def initialize(cls) -> None:
        """Initialize database connection and session factory."""
        try:
            # Create engine with connection pooling
            cls._engine = create_engine(
                settings.database_url,
                poolclass=pool.QueuePool,
                pool_size=settings.database_pool_size,
                max_overflow=settings.database_max_overflow,
                pool_pre_ping=True,  # Test connections before reusing
                pool_recycle=3600,  # Recycle connections after 1 hour
                echo=settings.database_echo,
                connect_args={
                    "connect_timeout": 10,
                    "options": "-c statement_timeout=30000",  # 30s query timeout
                },
            )

            # Register connection event listeners
            cls._register_event_listeners()

            # Create session factory
            cls._session_factory = sessionmaker(
                bind=cls._engine,
                class_=Session,
                expire_on_commit=False,
            )

            logger.info(
                "Database connection initialized",
                extra={
                    "pool_size": settings.database_pool_size,
                    "max_overflow": settings.database_max_overflow,
                },
            )
        except Exception as e:
            logger.error(f"Failed to initialize database: {str(e)}")
            raise DatabaseConnectionError({"error": str(e)})

    @classmethod
    def _register_event_listeners(cls) -> None:
        """Register SQLAlchemy event listeners for monitoring."""
        if cls._engine is None:
            return

        @event.listens_for(cls._engine, "connect")
        def receive_connect(dbapi_conn, connection_record):
            """Configure connection on connect."""
            cursor = dbapi_conn.cursor()
            cursor.execute("SET application_name = 'auraquant_backend'")
            cursor.close()

        @event.listens_for(cls._engine, "pool_checkin")
        def receive_checkin(dbapi_conn, connection_record):
            """Log connection checkin."""
            logger.debug("Database connection returned to pool")

        @event.listens_for(cls._engine, "pool_checkout")
        def receive_checkout(dbapi_conn, connection_record, connection_proxy):
            """Log connection checkout."""
            logger.debug("Database connection acquired from pool")

    @classmethod
    def get_session(cls) -> Session:
        """Get a new database session."""
        if cls._session_factory is None:
            raise DatabaseConnectionError({"error": "Session factory not initialized"})
        return cls._session_factory()

    @classmethod
    async def close(cls) -> None:
        """Close database connection."""
        if cls._engine is not None:
            cls._engine.dispose()
            logger.info("Database connection closed")

    @classmethod
    def health_check(cls) -> bool:
        """Check database connection health."""
        try:
            if cls._engine is None:
                return False
            with cls._engine.connect() as connection:
                connection.execute("SELECT 1")
            logger.info("Database health check passed")
            return True
        except Exception as e:
            logger.error(f"Database health check failed: {str(e)}")
            return False


def get_db() -> Generator[Session, None, None]:
    """Dependency injection for database sessions."""
    session = DatabaseConnection.get_session()
    try:
        yield session
    finally:
        session.close()
