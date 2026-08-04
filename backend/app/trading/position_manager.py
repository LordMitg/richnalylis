"""
Position management system for tracking open trades, P&L, and holdings.
Manages position lifecycle from entry to exit and closure.
"""

from datetime import datetime
from decimal import Decimal
from typing import Dict, List, Optional

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Order, Position
from app.exceptions import PositionError, ValidationError
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class PositionManager:
    """
    Enterprise position management with P&L tracking,
    risk metrics, and position lifecycle management.
    """

    def __init__(self, db: AsyncSession):
        """Initialize position manager."""
        self.db = db
        logger.info("PositionManager initialized")

    async def open_position(
        self,
        user_id: int,
        market_id: str,
        side: str,
        entry_price: float,
        quantity: float,
        order_id: int
    ) -> Position:
        """Open new position from filled order."""
        
        if quantity <= 0:
            raise ValidationError("Quantity must be positive")
        if not (0 <= entry_price <= 1):
            raise ValidationError("Entry price invalid")
        
        logger.info(
            "Opening position",
            extra={
                "user_id": user_id,
                "market_id": market_id,
                "side": side,
                "quantity": quantity,
                "entry_price": entry_price
            }
        )
        
        position = Position(
            user_id=user_id,
            market_id=market_id,
            side=side,
            entry_price=Decimal(str(entry_price)),
            current_price=Decimal(str(entry_price)),
            quantity=Decimal(str(quantity)),
            entry_value=Decimal(str(entry_price * quantity)),
            order_id=order_id,
            opened_at=datetime.utcnow(),
            status="open"
        )
        
        self.db.add(position)
        await self.db.flush()
        
        logger.info(
            "Position opened",
            extra={
                "position_id": position.id,
                "entry_value": float(position.entry_value)
            }
        )
        
        return position

    async def update_position_price(
        self,
        position_id: int,
        current_price: float
    ) -> Position:
        """Update position with new market price."""
        position = await self._get_position(position_id)
        
        old_price = float(position.current_price)
        position.current_price = Decimal(str(current_price))
        position.updated_at = datetime.utcnow()
        
        await self.db.flush()
        
        logger.debug(
            "Position price updated",
            extra={
                "position_id": position_id,
                "old_price": old_price,
                "new_price": current_price
            }
        )
        
        return position

    async def close_position(
        self,
        position_id: int,
        exit_price: float,
        exit_reason: str = "manual"
    ) -> Position:
        """Close position at given price."""
        position = await self._get_position(position_id)
        
        if position.status != "open":
            raise PositionError(f"Position {position_id} is not open")
        
        exit_value = float(position.quantity) * exit_price
        pnl = exit_value - float(position.entry_value)
        pnl_pct = (pnl / float(position.entry_value)) * 100 if position.entry_value else 0
        
        position.exit_price = Decimal(str(exit_price))
        position.exit_value = Decimal(str(exit_value))
        position.pnl = Decimal(str(pnl))
        position.pnl_pct = Decimal(str(pnl_pct))
        position.exit_reason = exit_reason
        position.closed_at = datetime.utcnow()
        position.status = "closed"
        position.updated_at = datetime.utcnow()
        
        await self.db.flush()
        
        logger.info(
            "Position closed",
            extra={
                "position_id": position_id,
                "pnl": float(pnl),
                "pnl_pct": float(pnl_pct),
                "exit_reason": exit_reason
            }
        )
        
        return position

    async def get_user_positions(
        self,
        user_id: int,
        status: Optional[str] = None
    ) -> List[Position]:
        """Get user's positions."""
        query = select(Position).where(Position.user_id == user_id)
        
        if status:
            query = query.where(Position.status == status)
        
        query = query.order_by(Position.opened_at.desc())
        
        result = await self.db.execute(query)
        return result.scalars().all()

    async def get_open_positions(self, user_id: int) -> List[Position]:
        """Get user's open positions."""
        return await self.get_user_positions(user_id, status="open")

    async def get_position_pnl(self, user_id: int) -> Dict:
        """Calculate total P&L for user."""
        stmt = select(
            func.sum(Position.pnl).label("total_pnl"),
            func.sum(
                func.cast(Position.pnl > 0, type_=int)
            ).label("winning_trades"),
            func.count(Position.id).label("closed_trades")
        ).where(
            and_(
                Position.user_id == user_id,
                Position.status == "closed"
            )
        )
        
        result = await self.db.execute(stmt)
        row = result.first()
        
        total_pnl = float(row[0] or 0)
        winning_trades = row[1] or 0
        closed_trades = row[2] or 0
        win_rate = (winning_trades / closed_trades * 100) if closed_trades > 0 else 0
        
        return {
            "total_pnl": total_pnl,
            "winning_trades": winning_trades,
            "closed_trades": closed_trades,
            "win_rate": win_rate
        }

    async def get_market_positions(self, market_id: str) -> List[Position]:
        """Get all positions in specific market."""
        stmt = select(Position).where(Position.market_id == market_id)
        result = await self.db.execute(stmt)
        return result.scalars().all()

    async def get_position_metrics(self, position_id: int) -> Dict:
        """Get detailed metrics for position."""
        position = await self._get_position(position_id)
        
        current_value = float(position.quantity) * float(position.current_price)
        unrealized_pnl = current_value - float(position.entry_value)
        unrealized_pnl_pct = (
            (unrealized_pnl / float(position.entry_value)) * 100
            if position.entry_value else 0
        )
        
        return {
            "position_id": position.id,
            "market_id": position.market_id,
            "side": position.side,
            "quantity": float(position.quantity),
            "entry_price": float(position.entry_price),
            "current_price": float(position.current_price),
            "entry_value": float(position.entry_value),
            "current_value": current_value,
            "unrealized_pnl": unrealized_pnl,
            "unrealized_pnl_pct": unrealized_pnl_pct,
            "realized_pnl": float(position.pnl) if position.pnl else None,
            "realized_pnl_pct": float(position.pnl_pct) if position.pnl_pct else None,
            "status": position.status,
            "opened_at": position.opened_at.isoformat() if position.opened_at else None,
            "closed_at": position.closed_at.isoformat() if position.closed_at else None
        }

    async def _get_position(self, position_id: int) -> Position:
        """Get position by ID or raise exception."""
        stmt = select(Position).where(Position.id == position_id)
        result = await self.db.execute(stmt)
        position = result.scalar_one_or_none()
        
        if not position:
            raise PositionError(f"Position {position_id} not found")
        
        return position
