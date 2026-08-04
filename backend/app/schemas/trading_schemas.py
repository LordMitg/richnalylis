"""Pydantic schemas for trading endpoints."""

from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class OrderCreateRequest(BaseModel):
    """Request to create new order."""
    market_id: str = Field(..., description="Polymarket market ID")
    token_id: int = Field(..., description="Token ID (0=YES, 1=NO)")
    # No Pydantic v2 o parametro `regex=` foi removido em favor de `pattern=`
    side: str = Field(..., pattern="^(buy|sell)$")
    quantity: float = Field(..., gt=0, description="Number of shares")
    price: float = Field(..., ge=0, le=1, description="Price per share")
    order_type: str = Field(default="limit", pattern="^(limit|market)$")

    @field_validator("quantity")
    @classmethod
    def validate_quantity(cls, v: float) -> float:
        if v > 10000:
            raise ValueError("Maximum quantity is 10000")
        return v


class OrderCancelRequest(BaseModel):
    """Request to cancel order."""
    order_id: int


class OrderResponse(BaseModel):
    """Order API response."""
    id: int
    external_order_id: Optional[str]
    market_id: str
    side: str
    quantity: Decimal
    price: Decimal
    filled_quantity: Decimal
    status: str
    order_type: str
    created_at: datetime
    expires_at: datetime
    cancelled_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class OrderListResponse(BaseModel):
    """List of orders."""
    orders: List[OrderResponse]
    total: int
    limit: int


class OrderStatsResponse(BaseModel):
    """Order statistics."""
    total_orders: int
    total_volume: float
    filled_orders: int
    fill_rate: float


class PositionCreateRequest(BaseModel):
    """Request to open position."""
    market_id: str
    side: str = Field(..., pattern="^(long|short)$")
    quantity: float = Field(..., gt=0)
    entry_price: float = Field(..., ge=0, le=1)


class PositionCloseRequest(BaseModel):
    """Request to close position."""
    exit_price: float = Field(..., ge=0, le=1)
    exit_reason: str = Field(default="manual")


class PositionResponse(BaseModel):
    """Position API response."""
    id: int
    market_id: str
    side: str
    quantity: Decimal
    entry_price: Decimal
    current_price: Decimal
    entry_value: Decimal
    status: str
    pnl: Optional[Decimal]
    pnl_pct: Optional[Decimal]
    opened_at: datetime
    closed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PositionListResponse(BaseModel):
    """List of positions."""
    positions: List[PositionResponse]
    total: int
    unrealized_pnl: float


class PositionMetricsResponse(BaseModel):
    """Detailed position metrics."""
    position_id: int
    market_id: str
    side: str
    quantity: float
    entry_price: float
    current_price: float
    entry_value: float
    current_value: float
    unrealized_pnl: float
    unrealized_pnl_pct: float
    realized_pnl: Optional[float]
    realized_pnl_pct: Optional[float]
    status: str
    opened_at: Optional[str]
    closed_at: Optional[str]


class PositionPnLResponse(BaseModel):
    """Position P&L summary."""
    total_pnl: float
    winning_trades: int
    closed_trades: int
    win_rate: float


class MarketDataResponse(BaseModel):
    """Market data response."""
    market_id: str
    name: str
    description: str
    yes_price: float
    no_price: float
    volume: float
    liquidity: float
    open_interest: float
    created_at: datetime


class MarketListResponse(BaseModel):
    """List of markets."""
    markets: List[MarketDataResponse]
    total: int
    limit: int


class TradeExecutionResponse(BaseModel):
    """Response after trade execution."""
    success: bool
    order_id: Optional[int]
    external_order_id: Optional[str]
    market_id: str
    side: str
    quantity: float
    price: float
    status: str
    message: str
