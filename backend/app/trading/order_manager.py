"""
Order management system for trade execution, tracking, and settlement.
Maintains order state, handles partial fills, and manages order lifecycle.
"""

import asyncio
from datetime import datetime, timedelta
from decimal import Decimal
from enum import Enum
from typing import Dict, List, Optional

from sqlalchemy import and_, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Order, Position
from app.exceptions import OrderNotFoundError, TradeExecutionError, ValidationError
from app.monitoring.logger import get_logger
from app.trading.polymarket_client import PolymarketClient

logger = get_logger(__name__)


class OrderStatus(str, Enum):
    """Order lifecycle states."""
    PENDING = "pending"
    PARTIALLY_FILLED = "partially_filled"
    FILLED = "filled"
    CANCELLED = "cancelled"
    REJECTED = "rejected"
    EXPIRED = "expired"


class OrderSide(str, Enum):
    """Order direction."""
    BUY = "buy"
    SELL = "sell"


class OrderManager:
    """
    Enterprise-grade order management with full lifecycle handling,
    partial fills, order expiration, and settlement.
    """

    def __init__(self, db: AsyncSession, pm_client: PolymarketClient):
        """Initialize order manager."""
        self.db = db
        self.pm_client = pm_client
        self.order_timeout = timedelta(hours=24)
        logger.info("OrderManager initialized")

    async def create_order(
        self,
        user_id: int,
        market_id: str,
        token_id: int,
        side: OrderSide,
        quantity: float,
        price: float,
        order_type: str = "limit"
    ) -> Order:
        """
        Create and place new order on Polymarket.
        
        Args:
            user_id: User placing order
            market_id: Polymarket market ID
            token_id: Token to trade (0 for YES, 1 for NO)
            side: BUY or SELL
            quantity: Number of shares
            price: Price per share (0-1)
            order_type: "limit" or "market"
        
        Returns:
            Created Order object
        """
        
        # Validation
        if quantity <= 0:
            raise ValidationError("Quantity must be positive")
        if not (0 <= price <= 1):
            raise ValidationError("Price must be between 0 and 1")
        
        logger.info(
            "Creating order",
            extra={
                "user_id": user_id,
                "market_id": market_id,
                "side": side.value,
                "quantity": quantity,
                "price": price
            }
        )
        
        try:
            # Place on Polymarket
            pm_response = await self.pm_client.place_order(
                market_id=market_id,
                token_id=token_id,
                is_buy=(side == OrderSide.BUY),
                quantity=quantity,
                price=price,
                order_type=order_type
            )
            
            # Create DB record
            order = Order(
                user_id=user_id,
                market_id=market_id,
                external_order_id=pm_response.get("id"),
                side=side.value,
                quantity=Decimal(str(quantity)),
                price=Decimal(str(price)),
                filled_quantity=Decimal("0"),
                status=OrderStatus.PENDING.value,
                order_type=order_type,
                created_at=datetime.utcnow(),
                expires_at=datetime.utcnow() + self.order_timeout
            )
            
            self.db.add(order)
            await self.db.flush()
            
            logger.info(
                "Order created successfully",
                extra={"order_id": order.id, "external_id": pm_response.get("id")}
            )
            
            return order
        
        except Exception as e:
            logger.error(
                "Order creation failed",
                extra={"error": str(e), "market_id": market_id}
            )
            raise TradeExecutionError(f"Failed to create order: {str(e)}") from e

    async def cancel_order(self, order_id: int) -> Order:
        """Cancel pending order."""
        order = await self._get_order(order_id)
        
        if order.status == OrderStatus.FILLED.value:
            raise TradeExecutionError("Cannot cancel filled order")
        
        logger.info("Cancelling order", extra={"order_id": order_id})
        
        try:
            # Cancel on Polymarket
            await self.pm_client.cancel_order(order.external_order_id)
            
            # Update status
            order.status = OrderStatus.CANCELLED.value
            order.cancelled_at = datetime.utcnow()
            await self.db.flush()
            
            logger.info("Order cancelled", extra={"order_id": order_id})
            return order
        
        except Exception as e:
            logger.error("Cancel failed", extra={"order_id": order_id, "error": str(e)})
            raise

    async def update_order_status(self, order_id: int, status: OrderStatus):
        """Update order status."""
        order = await self._get_order(order_id)
        order.status = status.value
        order.updated_at = datetime.utcnow()
        await self.db.flush()
        logger.info(
            "Order status updated",
            extra={"order_id": order_id, "status": status.value}
        )

    async def record_fill(
        self,
        order_id: int,
        filled_quantity: float,
        fill_price: float,
        fill_id: str
    ):
        """Record partial or complete fill."""
        order = await self._get_order(order_id)
        
        new_filled = Decimal(str(order.filled_quantity)) + Decimal(str(filled_quantity))
        
        # Determine new status
        if new_filled >= order.quantity:
            order.status = OrderStatus.FILLED.value
        else:
            order.status = OrderStatus.PARTIALLY_FILLED.value
        
        order.filled_quantity = new_filled
        order.updated_at = datetime.utcnow()
        
        await self.db.flush()
        
        logger.info(
            "Fill recorded",
            extra={
                "order_id": order_id,
                "filled_quantity": filled_quantity,
                "fill_price": fill_price,
                "total_filled": float(new_filled)
            }
        )

    async def expire_stale_orders(self):
        """Expire orders older than timeout."""
        from sqlalchemy import select
        
        threshold = datetime.utcnow() - self.order_timeout
        
        stmt = select(Order).where(
            and_(
                Order.created_at < threshold,
                Order.status.in_([
                    OrderStatus.PENDING.value,
                    OrderStatus.PARTIALLY_FILLED.value
                ])
            )
        )
        
        result = await self.db.execute(stmt)
        stale_orders = result.scalars().all()
        
        for order in stale_orders:
            try:
                order.status = OrderStatus.EXPIRED.value
                order.cancelled_at = datetime.utcnow()
                await self.db.flush()
                logger.info("Order expired", extra={"order_id": order.id})
            except Exception as e:
                logger.error(f"Failed to expire order {order.id}: {e}")

    async def get_user_orders(
        self,
        user_id: int,
        status: Optional[str] = None,
        limit: int = 100
    ) -> List[Order]:
        """Get user's orders with optional status filter."""
        from sqlalchemy import select
        
        query = select(Order).where(Order.user_id == user_id)
        
        if status:
            query = query.where(Order.status == status)
        
        query = query.order_by(Order.created_at.desc()).limit(limit)
        
        result = await self.db.execute(query)
        return result.scalars().all()

    async def get_market_orders(self, market_id: str, limit: int = 50) -> List[Order]:
        """Get recent orders for market."""
        from sqlalchemy import select
        
        stmt = (
            select(Order)
            .where(Order.market_id == market_id)
            .order_by(Order.created_at.desc())
            .limit(limit)
        )
        
        result = await self.db.execute(stmt)
        return result.scalars().all()

    async def get_order_stats(self, user_id: int) -> Dict:
        """Get order statistics for user."""
        from sqlalchemy import select, func
        
        stmt = select(
            func.count(Order.id).label("total_orders"),
            func.sum(
                func.cast(Order.quantity, type_=float)
            ).label("total_volume"),
            func.count(
                Order.id
            ).filter(Order.status == OrderStatus.FILLED.value).label("filled_orders")
        ).where(Order.user_id == user_id)
        
        result = await self.db.execute(stmt)
        row = result.first()
        
        return {
            "total_orders": row[0] or 0,
            "total_volume": float(row[1] or 0),
            "filled_orders": row[2] or 0,
            "fill_rate": (
                (row[2] or 0) / (row[0] or 1) * 100
            )
        }

    async def _get_order(self, order_id: int) -> Order:
        """Get order by ID or raise exception."""
        from sqlalchemy import select
        
        stmt = select(Order).where(Order.id == order_id)
        result = await self.db.execute(stmt)
        order = result.scalar_one_or_none()
        
        if not order:
            raise OrderNotFoundError(f"Order {order_id} not found")
        
        return order

    async def sync_with_polymarket(self):
        """Sync pending orders with Polymarket."""
        pending_orders = await self.get_user_orders(
            user_id=None,
            status=OrderStatus.PENDING.value
        )
        
        for order in pending_orders:
            try:
                pm_order = await self.pm_client.get_order(order.external_order_id)
                
                if pm_order.get("status") == "filled":
                    await self.record_fill(
                        order.id,
                        float(pm_order.get("filledQuantity", 0)),
                        float(pm_order.get("price", 0)),
                        pm_order.get("id")
                    )
            
            except Exception as e:
                logger.error(
                    "Sync failed for order",
                    extra={"order_id": order.id, "error": str(e)}
                )
