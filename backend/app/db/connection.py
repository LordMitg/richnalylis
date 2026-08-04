"""
Database connection management with connection pooling and session factory.

Suporta dois dialetos:
  * PostgreSQL (producao / docker-compose) -> pool + timeouts + application_name
  * SQLite     (desenvolvimento local, 1 clique) -> sem pool de rede, sem
    parametros exclusivos do Postgres

Isso permite rodar o backend no Windows sem instalar PostgreSQL, apenas
apontando DATABASE_URL para sqlite:///./auraquant.db
"""

from typing import Any, Dict, Generator, Optional

from sqlalchemy import create_engine, event, pool, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.exceptions import DatabaseConnectionError
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


def _is_sqlite(url: str) -> bool:
    """Detecta se a URL de conexao aponta para SQLite."""
    return url.strip().lower().startswith("sqlite")


class DatabaseConnection:
    """Manages database connection and session factory."""

    _engine: Optional[Engine] = None
    _session_factory: Optional[sessionmaker] = None
    _dialect: str = "postgresql"

    @classmethod
    def initialize(cls) -> None:
        """Initialize database connection and session factory."""
        try:
            url = settings.database_url
            cls._dialect = "sqlite" if _is_sqlite(url) else "postgresql"

            engine_kwargs: Dict[str, Any] = {
                "echo": settings.database_echo,
                "pool_pre_ping": True,
            }

            if cls._dialect == "sqlite":
                # SQLite nao aceita connect_timeout/options nem pool de rede.
                # check_same_thread=False e obrigatorio porque o FastAPI usa
                # threads diferentes para requests sincronos.
                engine_kwargs["connect_args"] = {
                    "check_same_thread": False,
                    "timeout": 30,
                }
            else:
                engine_kwargs.update(
                    {
                        "poolclass": pool.QueuePool,
                        "pool_size": settings.database_pool_size,
                        "max_overflow": settings.database_max_overflow,
                        "pool_recycle": 3600,
                        "connect_args": {
                            "connect_timeout": 10,
                            # 30s de timeout por query
                            "options": "-c statement_timeout=30000",
                        },
                    }
                )

            cls._engine = create_engine(url, **engine_kwargs)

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
                    "dialect": cls._dialect,
                    "pool_size": (
                        settings.database_pool_size
                        if cls._dialect != "sqlite"
                        else 1
                    ),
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

        dialect = cls._dialect

        @event.listens_for(cls._engine, "connect")
        def receive_connect(dbapi_conn, connection_record):
            """Configure connection on connect (por dialeto)."""
            try:
                cursor = dbapi_conn.cursor()
                if dialect == "sqlite":
                    # WAL melhora concorrencia de leitura/escrita local
                    cursor.execute("PRAGMA journal_mode=WAL")
                    cursor.execute("PRAGMA foreign_keys=ON")
                    cursor.execute("PRAGMA synchronous=NORMAL")
                else:
                    cursor.execute("SET application_name = 'auraquant_backend'")
                cursor.close()
            except Exception as e:  # nunca derrubar a conexao por isso
                logger.warning(f"Could not apply connection pragmas: {e}")

        @event.listens_for(cls._engine, "checkin")
        def receive_checkin(dbapi_conn, connection_record):
            """Log connection checkin."""
            logger.debug("Database connection returned to pool")

        @event.listens_for(cls._engine, "checkout")
        def receive_checkout(dbapi_conn, connection_record, connection_proxy):
            """Log connection checkout."""
            logger.debug("Database connection acquired from pool")

    @classmethod
    def get_engine(cls) -> Engine:
        """Return the engine, initializing it on demand."""
        if cls._engine is None:
            cls.initialize()
        assert cls._engine is not None
        return cls._engine

    @classmethod
    def get_session(cls) -> Session:
        """Get a new database session."""
        if cls._session_factory is None:
            cls.initialize()
        if cls._session_factory is None:
            raise DatabaseConnectionError(
                {"error": "Session factory not initialized"}
            )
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
                # SQLAlchemy 2.0 exige text() para SQL cru.
                connection.execute(text("SELECT 1"))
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
