"""WebSocket endpoints para comunicação em tempo real."""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user
from app.db import User
from app.dependencies import get_db
from app.monitoring.logger import get_logger
from app.websocket.websocket_manager import ConnectionManager, RealtimeDataStream
from app.websocket.market_data_stream import MarketDataStream
from app.websocket.portfolio_stream import PortfolioStream

logger = get_logger(__name__)
router = APIRouter(prefix="/ws", tags=["websocket"])

# Gerenciadores globais
manager = ConnectionManager(heartbeat_interval=30, heartbeat_timeout=60)
stream = RealtimeDataStream(manager)
market_stream = MarketDataStream(manager, update_interval=1.0)
portfolio_stream = PortfolioStream(manager, update_interval=5.0)


@router.websocket("/market/{market_id}")
async def websocket_market_data(
    websocket: WebSocket,
    market_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """WebSocket endpoint for real-time market data."""
    
    room = f"market_{market_id}"
    
    try:
        await manager.connect(websocket, str(current_user.id), room)
        
        logger.info(
            "Market WebSocket connected",
            extra={"user_id": current_user.id, "market_id": market_id}
        )
        
        # Start data stream
        await stream.stream_market_data(market_id, room)
    
    except WebSocketDisconnect:
        await manager.disconnect(websocket, str(current_user.id), room)
        logger.info(
            "Market WebSocket disconnected",
            extra={"user_id": current_user.id, "market_id": market_id}
        )


@router.websocket("/portfolio/{portfolio_id}")
async def websocket_portfolio_updates(
    websocket: WebSocket,
    portfolio_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """WebSocket endpoint for portfolio updates."""
    
    room = f"portfolio_{portfolio_id}"
    
    try:
        await manager.connect(websocket, str(current_user.id), room)
        
        logger.info(
            "Portfolio WebSocket connected",
            extra={"user_id": current_user.id, "portfolio_id": portfolio_id}
        )
        
        # Keep connection open and send periodic updates
        import asyncio
        while True:
            await asyncio.sleep(5)
    
    except WebSocketDisconnect:
        await manager.disconnect(websocket, str(current_user.id), room)
        logger.info(
            "Portfolio WebSocket disconnected",
            extra={"user_id": current_user.id, "portfolio_id": portfolio_id}
        )


@router.websocket("/trades")
async def websocket_trade_updates(
    websocket: WebSocket,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """WebSocket endpoint para updates de trades."""
    
    room = f"trades_{current_user.id}"
    
    try:
        await manager.connect(websocket, str(current_user.id), room)
        
        logger.info(
            "Trade WebSocket conectado",
            extra={"user_id": current_user.id, "room": room}
        )
        
        # Inicia stream de trades
        subscription_id = f"trades_{current_user.id}_{id(websocket)}"
        await portfolio_stream.start_subscription(
            subscription_id,
            room,
            str(current_user.id),
            stream_type="trades"
        )
    
    except WebSocketDisconnect:
        await manager.disconnect(websocket, str(current_user.id), room)
        logger.info(
            "Trade WebSocket desconectado",
            extra={"user_id": current_user.id, "room": room}
        )


@router.websocket("/sensors")
async def websocket_sensor_data(
    websocket: WebSocket,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """WebSocket endpoint para dados de sensores em tempo real."""
    
    room = f"sensors_{current_user.id}"
    
    try:
        await manager.connect(websocket, str(current_user.id), room)
        
        logger.info(
            "Sensor WebSocket conectado",
            extra={"user_id": current_user.id, "room": room}
        )
        
        # Inicia stream de sensores
        subscription_id = f"sensors_{current_user.id}_{id(websocket)}"
        sensor_ids = [f"sensor_{i+1}" for i in range(5)]
        
        await market_stream.start_subscription(
            subscription_id,
            room,
            sensor_ids
        )
    
    except WebSocketDisconnect:
        await manager.disconnect(websocket, str(current_user.id), room)
        logger.info(
            "Sensor WebSocket desconectado",
            extra={"user_id": current_user.id, "room": room}
        )


@router.websocket("/risk")
async def websocket_risk_updates(
    websocket: WebSocket,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """WebSocket endpoint para métricas de risco em tempo real."""
    
    room = f"risk_{current_user.id}"
    
    try:
        await manager.connect(websocket, str(current_user.id), room)
        
        logger.info(
            "Risk WebSocket conectado",
            extra={"user_id": current_user.id, "room": room}
        )
        
        # Inicia stream de risco
        subscription_id = f"risk_{current_user.id}_{id(websocket)}"
        
        await portfolio_stream.start_subscription(
            subscription_id,
            room,
            str(current_user.id),
            stream_type="risk"
        )
    
    except WebSocketDisconnect:
        await manager.disconnect(websocket, str(current_user.id), room)
        logger.info(
            "Risk WebSocket desconectado",
            extra={"user_id": current_user.id, "room": room}
        )
