"""
Portfolio management with rebalancing, tracking, and performance analysis.
Manages portfolio allocation, weights, and optimization.
"""

from datetime import datetime, timedelta
from decimal import Decimal
from typing import Dict, List, Optional, Tuple
import numpy as np

from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Portfolio, PortfolioAction, PortfolioMetrics, Position
from app.exceptions import PortfolioError, ValidationError
from app.monitoring.logger import get_logger
from app.risk.risk_calculator import RiskCalculator

logger = get_logger(__name__)


class PortfolioManager:
    """
    Enterprise portfolio management with rebalancing, tracking, and optimization.
    """

    def __init__(self, db: AsyncSession):
        """Initialize portfolio manager."""
        self.db = db
        self.risk_calc = RiskCalculator()
        logger.info("PortfolioManager initialized")

    async def create_portfolio(
        self,
        user_id: int,
        name: str,
        initial_capital: float,
        target_allocation: Optional[Dict[str, float]] = None
    ) -> Portfolio:
        """
        Create new portfolio.
        
        Args:
            user_id: Portfolio owner
            name: Portfolio name
            initial_capital: Starting capital
            target_allocation: Desired allocation (e.g., {"yes": 0.6, "no": 0.4})
        
        Returns:
            Created Portfolio
        """
        
        if initial_capital <= 0:
            raise ValidationError("Initial capital must be positive")
        
        logger.info(
            "Creating portfolio",
            extra={
                "user_id": user_id,
                "name": name,
                "capital": initial_capital
            }
        )
        
        portfolio = Portfolio(
            user_id=user_id,
            name=name,
            initial_capital=Decimal(str(initial_capital)),
            current_value=Decimal(str(initial_capital)),
            target_allocation=target_allocation or {},
            created_at=datetime.utcnow(),
            status="active"
        )
        
        self.db.add(portfolio)
        await self.db.flush()
        
        # Create initial metrics record
        metrics = PortfolioMetrics(
            portfolio_id=portfolio.id,
            total_value=Decimal(str(initial_capital)),
            cash_value=Decimal(str(initial_capital)),
            position_value=Decimal("0"),
            total_pnl=Decimal("0"),
            daily_pnl=Decimal("0"),
            daily_return=Decimal("0"),
            sharpe_ratio=Decimal("0"),
            max_drawdown=Decimal("0"),
            timestamp=datetime.utcnow()
        )
        
        self.db.add(metrics)
        await self.db.flush()
        
        logger.info(
            "Portfolio created",
            extra={"portfolio_id": portfolio.id, "initial_metrics": metrics.id}
        )
        
        return portfolio

    async def rebalance_portfolio(
        self,
        portfolio_id: int,
        new_allocation: Dict[str, float]
    ) -> Dict[str, any]:
        """
        Rebalance portfolio to new target allocation.
        
        Args:
            portfolio_id: Portfolio to rebalance
            new_allocation: New target allocation
        
        Returns:
            Rebalancing actions and trades needed
        """
        
        portfolio = await self._get_portfolio(portfolio_id)
        
        # Validate allocation
        if abs(sum(new_allocation.values()) - 1.0) > 0.01:
            raise ValidationError("Allocation must sum to 100%")
        
        logger.info(
            "Rebalancing portfolio",
            extra={
                "portfolio_id": portfolio_id,
                "new_allocation": new_allocation
            }
        )
        
        # Calculate current allocation
        positions = await self._get_positions(portfolio_id)
        total_value = float(portfolio.current_value)
        
        current_allocation = {
            pos.side: float(pos.current_price * pos.quantity) / total_value
            for pos in positions
        }
        
        # Calculate trades needed
        trades = {}
        for side, target_pct in new_allocation.items():
            current_pct = current_allocation.get(side, 0)
            diff = target_pct - current_pct
            
            if abs(diff) > 0.01:  # Only trade if > 1% difference
                trades[side] = {
                    "current_pct": current_pct,
                    "target_pct": target_pct,
                    "diff_pct": diff,
                    "amount": diff * total_value
                }
        
        # Record rebalancing action
        if trades:
            action = PortfolioAction(
                portfolio_id=portfolio_id,
                action_type="rebalance",
                description=f"Rebalance to {new_allocation}",
                parameters=trades,
                timestamp=datetime.utcnow()
            )
            
            self.db.add(action)
            await self.db.flush()
            
            # Update portfolio
            portfolio.target_allocation = new_allocation
            portfolio.last_rebalanced_at = datetime.utcnow()
            await self.db.flush()
            
            logger.info(
                "Portfolio rebalanced",
                extra={
                    "portfolio_id": portfolio_id,
                    "action_id": action.id,
                    "trades": trades
                }
            )
        
        return {"trades": trades, "action_id": action.id if trades else None}

    async def update_portfolio_value(
        self,
        portfolio_id: int,
        new_value: float
    ):
        """Update portfolio current value."""
        portfolio = await self._get_portfolio(portfolio_id)
        portfolio.current_value = Decimal(str(new_value))
        portfolio.updated_at = datetime.utcnow()
        await self.db.flush()
        
        logger.debug(
            "Portfolio value updated",
            extra={"portfolio_id": portfolio_id, "value": new_value}
        )

    async def record_metrics(
        self,
        portfolio_id: int,
        total_value: float,
        cash: float,
        position_value: float,
        pnl: float,
        daily_pnl: float,
        daily_return: float,
        sharpe: float,
        max_dd: float
    ) -> PortfolioMetrics:
        """Record portfolio metrics snapshot."""
        
        metrics = PortfolioMetrics(
            portfolio_id=portfolio_id,
            total_value=Decimal(str(total_value)),
            cash_value=Decimal(str(cash)),
            position_value=Decimal(str(position_value)),
            total_pnl=Decimal(str(pnl)),
            daily_pnl=Decimal(str(daily_pnl)),
            daily_return=Decimal(str(daily_return)),
            sharpe_ratio=Decimal(str(sharpe)),
            max_drawdown=Decimal(str(max_dd)),
            timestamp=datetime.utcnow()
        )
        
        self.db.add(metrics)
        await self.db.flush()
        
        logger.debug(
            "Metrics recorded",
            extra={
                "portfolio_id": portfolio_id,
                "total_value": total_value,
                "pnl": pnl
            }
        )
        
        return metrics

    async def get_portfolio_performance(
        self,
        portfolio_id: int,
        days: int = 30
    ) -> Dict:
        """Get portfolio performance metrics."""
        
        threshold = datetime.utcnow() - timedelta(days=days)
        
        stmt = select(PortfolioMetrics).where(
            (PortfolioMetrics.portfolio_id == portfolio_id) &
            (PortfolioMetrics.timestamp >= threshold)
        )
        
        result = await self.db.execute(stmt)
        metrics = result.scalars().all()
        
        if not metrics:
            return {"error": "Insufficient data"}
        
        values = [float(m.total_value) for m in metrics]
        returns = np.diff(values) / values[:-1]
        
        return {
            "period_days": days,
            "start_value": float(metrics[0].total_value),
            "end_value": float(metrics[-1].total_value),
            "return_pct": (values[-1] - values[0]) / values[0] * 100,
            "avg_daily_return": float(np.mean(returns) * 100),
            "volatility": float(np.std(returns) * np.sqrt(252) * 100),
            "sharpe_ratio": float(metrics[-1].sharpe_ratio) if metrics[-1].sharpe_ratio else 0,
            "max_drawdown": float(metrics[-1].max_drawdown) if metrics[-1].max_drawdown else 0,
            "total_pnl": float(metrics[-1].total_pnl)
        }

    async def _get_portfolio(self, portfolio_id: int) -> Portfolio:
        """Get portfolio by ID or raise exception."""
        stmt = select(Portfolio).where(Portfolio.id == portfolio_id)
        result = await self.db.execute(stmt)
        portfolio = result.scalar_one_or_none()
        
        if not portfolio:
            raise PortfolioError(f"Portfolio {portfolio_id} not found")
        
        return portfolio

    async def _get_positions(self, portfolio_id: int) -> List[Position]:
        """
        Retorna as posicoes abertas do dono do portfolio.

        O model `Position` nao possui as colunas `portfolio_id` nem `status`
        (ver app/db/models.py): a posicao pertence ao usuario via `user_id` e
        "aberta" significa `quantity != 0`. A versao anterior deste metodo
        tinha um `&` sem operando a direita, o que era um SyntaxError e
        derrubava o import de app.main inteiro.
        """
        portfolio = await self._get_portfolio(portfolio_id)

        stmt = select(Position).where(
            Position.user_id == portfolio.user_id,
            Position.quantity != 0,
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())
