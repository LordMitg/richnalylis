"""Data Access Objects (DAO) using Repository pattern."""

from typing import Generic, Optional, TypeVar

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import (
    AuditLog,
    Backtest,
    Market,
    MarketData,
    Model,
    Order,
    Portfolio,
    PortfolioAction,
    PortfolioMetrics,
    Position,
    Prediction,
    RiskMetrics,
    User,
)
from app.monitoring.logger import get_logger

logger = get_logger(__name__)

T = TypeVar("T")


class BaseRepository(Generic[T]):
    """Base repository class with common CRUD operations."""

    def __init__(self, model: type[T], session: Session):
        """Initialize repository with model and session."""
        self.model = model
        self.session = session

    def create(self, obj_in: dict) -> T:
        """Create new record."""
        try:
            db_obj = self.model(**obj_in)
            self.session.add(db_obj)
            self.session.commit()
            self.session.refresh(db_obj)
            logger.debug(f"Created {self.model.__name__}")
            return db_obj
        except Exception as e:
            self.session.rollback()
            logger.error(f"Failed to create {self.model.__name__}: {str(e)}")
            raise

    def get_by_id(self, id: str) -> Optional[T]:
        """Get record by ID."""
        try:
            stmt = select(self.model).where(self.model.id == id)
            result = self.session.execute(stmt).scalar_one_or_none()
            return result
        except Exception as e:
            logger.error(f"Failed to get {self.model.__name__} by ID: {str(e)}")
            return None

    def get_all(self, skip: int = 0, limit: int = 100) -> list[T]:
        """Get all records with pagination."""
        try:
            stmt = select(self.model).offset(skip).limit(limit)
            results = self.session.execute(stmt).scalars().all()
            return results
        except Exception as e:
            logger.error(f"Failed to get all {self.model.__name__}: {str(e)}")
            return []

    def update(self, id: str, obj_in: dict) -> Optional[T]:
        """Update record by ID."""
        try:
            db_obj = self.get_by_id(id)
            if not db_obj:
                return None

            for key, value in obj_in.items():
                setattr(db_obj, key, value)

            self.session.add(db_obj)
            self.session.commit()
            self.session.refresh(db_obj)
            logger.debug(f"Updated {self.model.__name__} {id}")
            return db_obj
        except Exception as e:
            self.session.rollback()
            logger.error(f"Failed to update {self.model.__name__}: {str(e)}")
            raise

    def delete(self, id: str) -> bool:
        """Delete record by ID."""
        try:
            db_obj = self.get_by_id(id)
            if not db_obj:
                return False

            self.session.delete(db_obj)
            self.session.commit()
            logger.debug(f"Deleted {self.model.__name__} {id}")
            return True
        except Exception as e:
            self.session.rollback()
            logger.error(f"Failed to delete {self.model.__name__}: {str(e)}")
            raise

    def count(self) -> int:
        """Count total records."""
        try:
            stmt = select(func.count(self.model.id))
            result = self.session.execute(stmt).scalar()
            return result or 0
        except Exception as e:
            logger.error(f"Failed to count {self.model.__name__}: {str(e)}")
            return 0


# User Repository
class UserRepository(BaseRepository[User]):
    """User data access object."""

    def __init__(self, session: Session):
        super().__init__(User, session)

    def get_by_email(self, email: str) -> Optional[User]:
        """Get user by email."""
        try:
            stmt = select(User).where(User.email == email)
            return self.session.execute(stmt).scalar_one_or_none()
        except Exception as e:
            logger.error(f"Failed to get user by email: {str(e)}")
            return None

    def get_by_username(self, username: str) -> Optional[User]:
        """Get user by username."""
        try:
            stmt = select(User).where(User.username == username)
            return self.session.execute(stmt).scalar_one_or_none()
        except Exception as e:
            logger.error(f"Failed to get user by username: {str(e)}")
            return None

    def get_active_users(self, skip: int = 0, limit: int = 100) -> list[User]:
        """Get all active users."""
        try:
            stmt = select(User).where(User.is_active == True).offset(skip).limit(limit)
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to get active users: {str(e)}")
            return []


# Market Repository
class MarketRepository(BaseRepository[Market]):
    """Market data access object."""

    def __init__(self, session: Session):
        super().__init__(Market, session)

    def get_by_polymarket_id(self, polymarket_id: str) -> Optional[Market]:
        """Get market by Polymarket ID."""
        try:
            stmt = select(Market).where(Market.polymarket_id == polymarket_id)
            return self.session.execute(stmt).scalar_one_or_none()
        except Exception as e:
            logger.error(f"Failed to get market by polymarket_id: {str(e)}")
            return None

    def search_by_title(self, query: str, limit: int = 20) -> list[Market]:
        """Search markets by title."""
        try:
            stmt = select(Market).where(Market.title.ilike(f"%{query}%")).limit(limit)
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to search markets: {str(e)}")
            return []


# Order Repository
class OrderRepository(BaseRepository[Order]):
    """Order data access object."""

    def __init__(self, session: Session):
        super().__init__(Order, session)

    def get_user_orders(self, user_id: str, skip: int = 0, limit: int = 100) -> list[Order]:
        """Get all orders for a user."""
        try:
            stmt = (
                select(Order)
                .where(Order.user_id == user_id)
                .order_by(Order.created_at.desc())
                .offset(skip)
                .limit(limit)
            )
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to get user orders: {str(e)}")
            return []

    def get_market_orders(self, market_id: str, skip: int = 0, limit: int = 100) -> list[Order]:
        """Get all orders for a market."""
        try:
            stmt = (
                select(Order)
                .where(Order.market_id == market_id)
                .order_by(Order.created_at.desc())
                .offset(skip)
                .limit(limit)
            )
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to get market orders: {str(e)}")
            return []


# Portfolio Repository
class PortfolioRepository(BaseRepository[Portfolio]):
    """Portfolio data access object."""

    def __init__(self, session: Session):
        super().__init__(Portfolio, session)

    def get_user_portfolios(self, user_id: str) -> list[Portfolio]:
        """Get all portfolios for a user."""
        try:
            stmt = select(Portfolio).where(Portfolio.user_id == user_id)
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to get user portfolios: {str(e)}")
            return []

    def get_active_portfolios(self, user_id: str) -> list[Portfolio]:
        """Get active portfolios for a user."""
        try:
            stmt = select(Portfolio).where(
                (Portfolio.user_id == user_id) & (Portfolio.is_active == True)
            )
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to get active portfolios: {str(e)}")
            return []


# Prediction Repository
class PredictionRepository(BaseRepository[Prediction]):
    """Prediction data access object."""

    def __init__(self, session: Session):
        super().__init__(Prediction, session)

    def get_market_latest_predictions(self, market_id: str, limit: int = 10) -> list[Prediction]:
        """Get latest predictions for a market."""
        try:
            stmt = (
                select(Prediction)
                .where(Prediction.market_id == market_id)
                .order_by(Prediction.created_at.desc())
                .limit(limit)
            )
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to get market predictions: {str(e)}")
            return []


# Backtest Repository
class BacktestRepository(BaseRepository[Backtest]):
    """Backtest data access object."""

    def __init__(self, session: Session):
        super().__init__(Backtest, session)

    def get_user_backtests(self, user_id: str, skip: int = 0, limit: int = 100) -> list[Backtest]:
        """Get all backtests for a user."""
        try:
            stmt = (
                select(Backtest)
                .where(Backtest.user_id == user_id)
                .order_by(Backtest.created_at.desc())
                .offset(skip)
                .limit(limit)
            )
            return self.session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error(f"Failed to get user backtests: {str(e)}")
            return []


# Audit Log Repository
class AuditLogRepository(BaseRepository[AuditLog]):
    """Audit log data access object."""

    def __init__(self, session: Session):
        super().__init__(AuditLog, session)

    def log_action(
        self,
        user_id: Optional[str],
        action: str,
        resource_type: str,
        resource_id: Optional[str] = None,
        details: Optional[str] = None,
        ip_address: Optional[str] = None,
        status: str = "success",
    ) -> AuditLog:
        """Log an action."""
        try:
            log_entry = AuditLog(
                id=f"audit_{user_id}_{action}_{int(datetime.utcnow().timestamp())}",
                user_id=user_id,
                action=action,
                resource_type=resource_type,
                resource_id=resource_id,
                details=details,
                ip_address=ip_address,
                status=status,
            )
            self.session.add(log_entry)
            self.session.commit()
            logger.debug(f"Logged action: {action}")
            return log_entry
        except Exception as e:
            self.session.rollback()
            logger.error(f"Failed to log action: {str(e)}")
            raise


# Repository Factory
class RepositoryFactory:
    """Factory for creating repository instances."""

    @staticmethod
    def create_user_repo(session: Session) -> UserRepository:
        """Create user repository."""
        return UserRepository(session)

    @staticmethod
    def create_market_repo(session: Session) -> MarketRepository:
        """Create market repository."""
        return MarketRepository(session)

    @staticmethod
    def create_order_repo(session: Session) -> OrderRepository:
        """Create order repository."""
        return OrderRepository(session)

    @staticmethod
    def create_portfolio_repo(session: Session) -> PortfolioRepository:
        """Create portfolio repository."""
        return PortfolioRepository(session)

    @staticmethod
    def create_prediction_repo(session: Session) -> PredictionRepository:
        """Create prediction repository."""
        return PredictionRepository(session)

    @staticmethod
    def create_backtest_repo(session: Session) -> BacktestRepository:
        """Create backtest repository."""
        return BacktestRepository(session)

    @staticmethod
    def create_audit_log_repo(session: Session) -> AuditLogRepository:
        """Create audit log repository."""
        return AuditLogRepository(session)
