"""
WebSocket connection management for real-time market data and notifications.
Handles multiple concurrent connections with pub/sub messaging, heartbeats, and auto-reconnect.
"""

import asyncio
import json
from typing import Dict, List, Set, Optional, Callable
from datetime import datetime, timedelta
from collections import deque

from fastapi import WebSocket, WebSocketDisconnect
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class ConnectionMetadata:
    """Metadados para conexão WebSocket."""
    
    def __init__(self, user_id: str, room: str):
        """
        Inicializa metadados de conexão.
        
        Args:
            user_id: ID do usuário conectado
            room: Sala/canal da conexão
        """
        self.user_id = user_id
        self.room = room
        self.connected_at = datetime.utcnow()
        self.last_heartbeat = datetime.utcnow()
        self.message_count = 0
        self.bytes_sent = 0


class ConnectionManager:
    """
    Gerenciador de conexões WebSocket para streaming de dados em tempo real.
    Suporta múltiplas salas/canais, heartbeats e auto-reconexão.
    """

    def __init__(self, heartbeat_interval: int = 30, heartbeat_timeout: int = 60):
        """
        Inicializa gerenciador de conexões.
        
        Args:
            heartbeat_interval: Intervalo de heartbeat em segundos
            heartbeat_timeout: Timeout de heartbeat em segundos
        """
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self.user_connections: Dict[str, Set[WebSocket]] = {}
        self.connection_metadata: Dict[str, ConnectionMetadata] = {}
        self.room_subscriptions: Dict[str, Set[str]] = {}
        
        self.heartbeat_interval = heartbeat_interval
        self.heartbeat_timeout = heartbeat_timeout
        self.heartbeat_tasks: Dict[str, asyncio.Task] = {}
        
        # Message batching para performance
        self.message_queue: Dict[str, deque] = {}
        self.batch_size = 10
        self.batch_timeout = 5
        
        logger.info(
            "ConnectionManager inicializado",
            extra={
                "heartbeat_interval": heartbeat_interval,
                "heartbeat_timeout": heartbeat_timeout
            }
        )

    async def connect(self, websocket: WebSocket, user_id: str, room: str):
        """
        Aceita e registra nova conexão WebSocket.
        
        Args:
            websocket: Conexão WebSocket
            user_id: ID do usuário conectado
            room: Canal/sala para se inscrever
        """
        
        await websocket.accept()
        
        # Inicializa estruturas se não existem
        if room not in self.active_connections:
            self.active_connections[room] = set()
        if room not in self.message_queue:
            self.message_queue[room] = deque(maxlen=self.batch_size)
        if user_id not in self.user_connections:
            self.user_connections[user_id] = set()
        if room not in self.room_subscriptions:
            self.room_subscriptions[room] = set()
        
        # Adiciona conexão
        self.active_connections[room].add(websocket)
        self.user_connections[user_id].add(websocket)
        self.room_subscriptions[room].add(user_id)
        
        # Armazena metadados
        connection_id = f"{user_id}_{id(websocket)}"
        self.connection_metadata[connection_id] = ConnectionMetadata(user_id, room)
        
        # Inicia heartbeat
        heartbeat_task = asyncio.create_task(self._heartbeat_loop(room, websocket))
        self.heartbeat_tasks[connection_id] = heartbeat_task
        
        logger.info(
            "WebSocket conectado",
            extra={
                "user_id": user_id,
                "room": room,
                "active_connections": len(self.active_connections[room]),
                "total_users": len(self.room_subscriptions[room])
            }
        )

    async def disconnect(self, websocket: WebSocket, user_id: str, room: str):
        """
        Remove conexão WebSocket.
        
        Args:
            websocket: Conexão WebSocket
            user_id: ID do usuário desconectando
            room: Canal sendo desconectado
        """
        
        # Remove conexão
        if room in self.active_connections:
            self.active_connections[room].discard(websocket)
            
            if not self.active_connections[room]:
                del self.active_connections[room]
        
        if user_id in self.user_connections:
            self.user_connections[user_id].discard(websocket)
            
            if not self.user_connections[user_id]:
                del self.user_connections[user_id]
        
        if room in self.room_subscriptions:
            self.room_subscriptions[room].discard(user_id)
        
        # Remove metadados e cancela heartbeat
        connection_id = f"{user_id}_{id(websocket)}"
        if connection_id in self.connection_metadata:
            metadata = self.connection_metadata[connection_id]
            duration = (datetime.utcnow() - metadata.connected_at).total_seconds()
            
            logger.info(
                "WebSocket desconectado",
                extra={
                    "user_id": user_id,
                    "room": room,
                    "duration_seconds": duration,
                    "messages_sent": metadata.message_count,
                    "bytes_sent": metadata.bytes_sent
                }
            )
            
            del self.connection_metadata[connection_id]
        
        # Cancela heartbeat task
        if connection_id in self.heartbeat_tasks:
            self.heartbeat_tasks[connection_id].cancel()
            del self.heartbeat_tasks[connection_id]

    async def _heartbeat_loop(self, room: str, websocket: WebSocket):
        """
        Loop de heartbeat para manter conexão ativa.
        
        Args:
            room: Sala da conexão
            websocket: Conexão WebSocket
        """
        try:
            while True:
                await asyncio.sleep(self.heartbeat_interval)
                
                try:
                    await websocket.send_text(json.dumps({
                        "type": "heartbeat",
                        "timestamp": datetime.utcnow().isoformat()
                    }))
                except Exception as e:
                    logger.debug("Heartbeat falhou", extra={"room": room, "error": str(e)})
                    break
        
        except asyncio.CancelledError:
            logger.debug("Heartbeat loop cancelado", extra={"room": room})
        except Exception as e:
            logger.error("Erro no heartbeat loop", extra={"room": room, "error": str(e)})

    async def broadcast_to_room(self, room: str, message: Dict):
        """
        Broadcast mensagem para todas conexões em uma sala.
        Suporta batching de mensagens para melhor performance.
        
        Args:
            room: Sala alvo
            message: Mensagem para broadcast
        """
        
        if room not in self.active_connections:
            return
        
        message_with_timestamp = {
            **message,
            "timestamp": datetime.utcnow().isoformat()
        }
        message_str = json.dumps(message_with_timestamp)
        
        dead_connections = []
        
        for connection in self.active_connections[room]:
            try:
                await connection.send_text(message_str)
                
                # Atualiza metadados
                connection_id = f"{message.get('user_id')}_{id(connection)}"
                if connection_id in self.connection_metadata:
                    metadata = self.connection_metadata[connection_id]
                    metadata.message_count += 1
                    metadata.bytes_sent += len(message_str)
                    metadata.last_heartbeat = datetime.utcnow()
            
            except Exception as e:
                logger.warning(
                    "Falha ao enviar mensagem",
                    extra={"room": room, "error": str(e)}
                )
                dead_connections.append(connection)
        
        # Limpa conexões mortas
        for conn in dead_connections:
            self.active_connections[room].discard(conn)

    async def broadcast_to_user(self, user_id: str, message: Dict):
        """
        Broadcast mensagem para todas conexões de um usuário.
        
        Args:
            user_id: Usuário alvo
            message: Mensagem para broadcast
        """
        
        if user_id not in self.user_connections:
            return
        
        message_with_timestamp = {
            **message,
            "timestamp": datetime.utcnow().isoformat()
        }
        message_str = json.dumps(message_with_timestamp)
        
        dead_connections = []
        
        for connection in self.user_connections[user_id]:
            try:
                await connection.send_text(message_str)
                
                # Atualiza metadados
                connection_id = f"{user_id}_{id(connection)}"
                if connection_id in self.connection_metadata:
                    metadata = self.connection_metadata[connection_id]
                    metadata.message_count += 1
                    metadata.bytes_sent += len(message_str)
            
            except Exception as e:
                logger.warning(
                    "Falha ao enviar mensagem para usuário",
                    extra={"user_id": user_id, "error": str(e)}
                )
                dead_connections.append(connection)
        
        # Limpa conexões mortas
        for conn in dead_connections:
            self.user_connections[user_id].discard(conn)

    def get_room_size(self, room: str) -> int:
        """
        Retorna número de conexões em uma sala.
        
        Returns:
            Número de conexões ativas
        """
        return len(self.active_connections.get(room, set()))

    def get_active_rooms(self) -> List[str]:
        """
        Retorna lista de salas ativas.
        
        Returns:
            Lista com IDs das salas ativas
        """
        return list(self.active_connections.keys())

    def get_room_stats(self, room: str) -> Dict:
        """
        Retorna estatísticas de uma sala.
        
        Args:
            room: ID da sala
        
        Returns:
            Dicionário com estatísticas
        """
        if room not in self.active_connections:
            return {}
        
        connections = self.active_connections[room]
        metadata_list = [
            m for m in self.connection_metadata.values()
            if m.room == room
        ]
        
        if not metadata_list:
            return {
                "room": room,
                "active_connections": len(connections),
                "unique_users": len(self.room_subscriptions.get(room, set()))
            }
        
        total_messages = sum(m.message_count for m in metadata_list)
        total_bytes = sum(m.bytes_sent for m in metadata_list)
        avg_duration = sum(
            (datetime.utcnow() - m.connected_at).total_seconds()
            for m in metadata_list
        ) / len(metadata_list) if metadata_list else 0
        
        return {
            "room": room,
            "active_connections": len(connections),
            "unique_users": len(self.room_subscriptions.get(room, set())),
            "total_messages_sent": total_messages,
            "total_bytes_sent": total_bytes,
            "average_connection_duration_seconds": avg_duration
        }

    def get_connection_stats(self) -> Dict:
        """
        Retorna estatísticas gerais de conexão.
        
        Returns:
            Dicionário com estatísticas globais
        """
        total_connections = sum(len(conns) for conns in self.active_connections.values())
        total_users = sum(len(conns) for conns in self.user_connections.values())
        
        return {
            "total_active_connections": total_connections,
            "total_users": total_users,
            "active_rooms": len(self.active_connections),
            "rooms": self.get_active_rooms(),
            "timestamp": datetime.utcnow().isoformat()
        }


class RealtimeDataStream:
    """Handles real-time market data streaming through WebSocket."""

    def __init__(self, manager: ConnectionManager):
        """Initialize data stream."""
        self.manager = manager
        self.subscriptions: Dict[str, asyncio.Task] = {}
        logger.info("RealtimeDataStream initialized")

    async def stream_market_data(self, market_id: str, room: str):
        """
        Stream market data to room.
        
        Args:
            market_id: Market to stream
            room: Target room
        """
        
        logger.info(
            "Starting market data stream",
            extra={"market_id": market_id, "room": room}
        )
        
        try:
            import random
            
            while room in self.manager.active_connections:
                # Simulate market data
                price = 50 + random.uniform(-1, 1)
                volume = random.randint(1000000, 5000000)
                
                await self.manager.broadcast_to_room(
                    room,
                    {
                        "type": "market_data",
                        "market_id": market_id,
                        "price": round(price, 4),
                        "volume": volume,
                        "timestamp": datetime.utcnow().isoformat()
                    }
                )
                
                await asyncio.sleep(1)  # Update every second
        
        except Exception as e:
            logger.error(
                "Stream error",
                extra={"market_id": market_id, "error": str(e)}
            )

    async def stream_trade_updates(self, user_id: str):
        """Stream trade updates for user."""
        
        logger.info("Starting trade update stream", extra={"user_id": user_id})
        
        try:
            while user_id in self.manager.user_connections:
                # In real implementation, would fetch actual trades from queue
                await self.manager.broadcast_to_user(
                    user_id,
                    {
                        "type": "trade_update",
                        "order_id": 12345,
                        "status": "filled",
                        "price": 0.50,
                        "quantity": 100
                    }
                )
                
                await asyncio.sleep(5)
        
        except Exception as e:
            logger.error(
                "Trade stream error",
                extra={"user_id": user_id, "error": str(e)}
            )

    async def stream_predictions(self, market_id: str, room: str):
        """Stream ML predictions."""
        
        while room in self.manager.active_connections:
            await self.manager.broadcast_to_room(
                room,
                {
                    "type": "prediction",
                    "market_id": market_id,
                    "direction": "up",
                    "confidence": 0.85,
                    "timestamp": datetime.utcnow().isoformat()
                }
            )
            
            await asyncio.sleep(10)
