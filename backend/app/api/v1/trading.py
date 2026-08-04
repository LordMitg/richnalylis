"""Trading API endpoints for order and position management."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.permissions import require_permission
from app.auth.security import get_current_user
from app.db import Order, OrderRepository, Position, User
from app.dependencies import get_db
from app.exceptions import OrderNotFoundError, PositionError, TradeExecutionError
from app.monitoring.logger import get_logger
from app.schemas.trading_schemas import (
    MarketDataResponse,
    MarketListResponse,
    OrderCancelRequest,
    OrderCreateRequest,
    OrderListResponse,
    OrderResponse,
    OrderStatsResponse,
    PositionCloseRequest,
    PositionCreateRequest,
    PositionListResponse,
    PositionMetricsResponse,
    PositionPnLResponse,
    PositionResponse,
    TradeExecutionResponse,
)
from app.trading.order_manager import OrderManager, OrderSide
from app.trading.position_manager import PositionManager
from app.trading.polymarket_client import PolymarketClient

logger = get_logger(__name__)
router = APIRouter(prefix="/trading", tags=["trading"])


@router.post("/orders", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(
    request: OrderCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create new order on Polymarket."""
    
    try:
        pm_client = PolymarketClient(
            api_key="test_key",  # Should come from config
            private_key="test_secret",
            testnet=True
        )
        
        order_manager = OrderManager(db, pm_client)
        
        order = await order_manager.create_order(
            user_id=current_user.id,
            market_id=request.market_id,
            token_id=request.token_id,
            side=OrderSide(request.side),
            quantity=request.quantity,
            price=request.price,
            order_type=request.order_type
        )
        
        await db.commit()
        
        return OrderResponse.from_orm(order)
    
    except TradeExecutionError as e:
        await db.rollback()
        logger.error(f"Trade execution failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        await db.rollback()
        logger.error(f"Order creation error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create order"
        )


@router.post("/orders/{order_id}/cancel", response_model=OrderResponse)
async def cancel_order(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Cancel existing order."""
    
    try:
        pm_client = PolymarketClient(
            api_key="test_key",
            private_key="test_secret",
            testnet=True
        )
        
        order_manager = OrderManager(db, pm_client)
        order = await order_manager.cancel_order(order_id)
        
        await db.commit()
        
        return OrderResponse.from_orm(order)
    
    except OrderNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found"
        )
    except Exception as e:
        await db.rollback()
        logger.error(f"Cancel order error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to cancel order"
        )


@router.get("/orders", response_model=OrderListResponse)
async def get_orders(
    status: str = None,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get user's orders."""
    
    try:
        pm_client = PolymarketClient(
            api_key="test_key",
            private_key="test_secret",
            testnet=True
        )
        
        order_manager = OrderManager(db, pm_client)
        orders = await order_manager.get_user_orders(
            user_id=current_user.id,
            status=status,
            limit=limit
        )
        
        return OrderListResponse(
            orders=[OrderResponse.from_orm(o) for o in orders],
            total=len(orders),
            limit=limit
        )
    
    except Exception as e:
        logger.error(f"Get orders error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve orders"
        )


@router.get("/orders/{order_id}", response_model=OrderResponse)
async def get_order(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get order details."""
    
    try:
        repo = OrderRepository(db)
        order = await repo.get_by_id(order_id)
        
        if not order or order.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found"
            )
        
        return OrderResponse.from_orm(order)
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Get order error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve order"
        )


@router.get("/orders/stats", response_model=OrderStatsResponse)
async def get_order_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get order statistics for user."""
    
    try:
        pm_client = PolymarketClient(
            api_key="test_key",
            private_key="test_secret",
            testnet=True
        )
        
        order_manager = OrderManager(db, pm_client)
        stats = await order_manager.get_order_stats(current_user.id)
        
        return OrderStatsResponse(**stats)
    
    except Exception as e:
        logger.error(f"Get stats error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve statistics"
        )


@router.post(
    "/positions",
    response_model=PositionResponse,
    status_code=status.HTTP_201_CREATED
)
async def open_position(
    request: PositionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Open new position."""
    
    try:
        pos_manager = PositionManager(db)
        
        position = await pos_manager.open_position(
            user_id=current_user.id,
            market_id=request.market_id,
            side=request.side,
            entry_price=request.entry_price,
            quantity=request.quantity,
            order_id=0  # Would come from order
        )
        
        await db.commit()
        
        return PositionResponse.from_orm(position)
    
    except Exception as e:
        await db.rollback()
        logger.error(f"Open position error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to open position"
        )


@router.post("/positions/{position_id}/close", response_model=PositionResponse)
async def close_position(
    position_id: int,
    request: PositionCloseRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Close open position."""
    
    try:
        pos_manager = PositionManager(db)
        position = await pos_manager.close_position(
            position_id=position_id,
            exit_price=request.exit_price,
            exit_reason=request.exit_reason
        )
        
        await db.commit()
        
        return PositionResponse.from_orm(position)
    
    except PositionError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Position not found or already closed"
        )
    except Exception as e:
        await db.rollback()
        logger.error(f"Close position error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to close position"
        )


@router.get("/positions", response_model=PositionListResponse)
async def get_positions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get user's positions."""
    
    try:
        pos_manager = PositionManager(db)
        
        open_positions = await pos_manager.get_open_positions(current_user.id)
        pnl = await pos_manager.get_position_pnl(current_user.id)
        
        return PositionListResponse(
            positions=[PositionResponse.from_orm(p) for p in open_positions],
            total=len(open_positions),
            unrealized_pnl=pnl.get("total_pnl", 0)
        )
    
    except Exception as e:
        logger.error(f"Get positions error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve positions"
        )


@router.get("/positions/{position_id}/metrics", response_model=PositionMetricsResponse)
async def get_position_metrics(
    position_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get detailed position metrics."""
    
    try:
        pos_manager = PositionManager(db)
        metrics = await pos_manager.get_position_metrics(position_id)
        
        return PositionMetricsResponse(**metrics)
    
    except PositionError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Position not found"
        )
    except Exception as e:
        logger.error(f"Get metrics error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve metrics"
        )


@router.get("/pnl", response_model=PositionPnLResponse)
async def get_pnl(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get cumulative P&L."""
    
    try:
        pos_manager = PositionManager(db)
        pnl = await pos_manager.get_position_pnl(current_user.id)
        
        return PositionPnLResponse(**pnl)
    
    except Exception as e:
        logger.error(f"Get P&L error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to calculate P&L"
        )
