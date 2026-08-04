"""
Módulo para streaming de dados de mercado/sensores em tempo real via WebSocket.
"""

import asyncio
import random
from typing import Dict, List, Optional
from datetime import datetime

from app.monitoring.logger import get_logger
from app.websocket.websocket_manager import ConnectionManager

logger = get_logger(__name__)


class MarketDataStream:
    """
    Gerencia streaming em tempo real de dados de sensores de temperatura.
    Simula atualização de dados de múltiplos sensores com correlação realista.
    """

    def __init__(self, manager: ConnectionManager, update_interval: float = 1.0):
        """
        Inicializa market data stream.
        
        Args:
            manager: Instância do ConnectionManager
            update_interval: Intervalo de atualização em segundos
        """
        self.manager = manager
        self.update_interval = update_interval
        self.subscriptions: Dict[str, asyncio.Task] = {}
        self.base_temps: Dict[str, float] = {}
        self.trends: Dict[str, float] = {}
        
        logger.info(
            "MarketDataStream inicializado",
            extra={"update_interval": update_interval}
        )

    def _initialize_sensor(self, sensor_id: str, base_temp: float = 20.0) -> None:
        """
        Inicializa dados base de um sensor.
        
        Args:
            sensor_id: ID do sensor
            base_temp: Temperatura base do sensor
        """
        if sensor_id not in self.base_temps:
            self.base_temps[sensor_id] = base_temp + random.uniform(-2, 2)
            self.trends[sensor_id] = random.uniform(-0.1, 0.1)
            
            logger.debug(
                "Sensor inicializado",
                extra={
                    "sensor_id": sensor_id,
                    "base_temp": self.base_temps[sensor_id]
                }
            )

    def _generate_sensor_reading(self, sensor_id: str) -> Dict:
        """
        Gera leitura realista de sensor com movimento Browniano.
        
        Args:
            sensor_id: ID do sensor
        
        Returns:
            Dicionário com leitura do sensor
        """
        self._initialize_sensor(sensor_id)
        
        # Movimento Browniano com reversão à média
        drift = -0.01 * (self.base_temps[sensor_id] - 20.0)
        self.trends[sensor_id] += random.uniform(-0.05, 0.05) + drift
        self.trends[sensor_id] = max(-0.2, min(0.2, self.trends[sensor_id]))
        
        self.base_temps[sensor_id] += self.trends[sensor_id]
        
        # Ruído aleatório (sensibilidade)
        noise = random.gauss(0, 0.1)
        current_temp = self.base_temps[sensor_id] + noise
        
        # Validação de limites
        current_temp = max(0, min(60, current_temp))
        
        return {
            "sensor_id": sensor_id,
            "temperature": round(current_temp, 2),
            "trend": round(self.trends[sensor_id], 4),
            "status": "normal" if 10 < current_temp < 30 else "alerta",
            "quality": round(100 - abs(noise) * 10, 1)
        }

    async def stream_sensor_data(
        self,
        room: str,
        sensor_ids: Optional[List[str]] = None
    ) -> None:
        """
        Streama dados de sensores para uma sala.
        
        Args:
            room: ID da sala para broadcast
            sensor_ids: Lista de IDs de sensores (se None, gera 5 aleatórios)
        """
        
        if sensor_ids is None:
            sensor_ids = [f"sensor_{i+1}" for i in range(5)]
        
        logger.info(
            "Iniciando stream de sensores",
            extra={"room": room, "sensors": len(sensor_ids)}
        )
        
        try:
            update_count = 0
            
            while room in self.manager.active_connections:
                readings = []
                
                # Gera leituras para todos os sensores
                for sensor_id in sensor_ids:
                    reading = self._generate_sensor_reading(sensor_id)
                    readings.append(reading)
                
                # Calcula agregados
                temps = [r["temperature"] for r in readings]
                avg_temp = sum(temps) / len(temps) if temps else 0
                max_temp = max(temps) if temps else 0
                min_temp = min(temps) if temps else 0
                
                # Broadcast mensagem agregada
                await self.manager.broadcast_to_room(
                    room,
                    {
                        "type": "sensor_data",
                        "readings": readings,
                        "summary": {
                            "average_temperature": round(avg_temp, 2),
                            "max_temperature": max_temp,
                            "min_temperature": min_temp,
                            "sensor_count": len(sensor_ids),
                            "timestamp": datetime.utcnow().isoformat()
                        },
                        "update_number": update_count
                    }
                )
                
                update_count += 1
                await asyncio.sleep(self.update_interval)
        
        except asyncio.CancelledError:
            logger.info("Stream de sensores cancelado", extra={"room": room})
        except Exception as e:
            logger.error(
                "Erro no stream de sensores",
                extra={"room": room, "error": str(e)}
            )

    async def start_subscription(
        self,
        subscription_id: str,
        room: str,
        sensor_ids: Optional[List[str]] = None
    ) -> None:
        """
        Inicia uma subscrição de dados de sensores.
        
        Args:
            subscription_id: ID único da subscrição
            room: Sala para broadcast
            sensor_ids: IDs dos sensores
        """
        
        if subscription_id in self.subscriptions:
            logger.warning("Subscrição já existe", extra={"id": subscription_id})
            return
        
        task = asyncio.create_task(self.stream_sensor_data(room, sensor_ids))
        self.subscriptions[subscription_id] = task
        
        logger.info(
            "Subscrição iniciada",
            extra={"subscription_id": subscription_id, "room": room}
        )

    async def cancel_subscription(self, subscription_id: str) -> None:
        """
        Cancela uma subscrição ativa.
        
        Args:
            subscription_id: ID da subscrição a cancelar
        """
        
        if subscription_id in self.subscriptions:
            self.subscriptions[subscription_id].cancel()
            del self.subscriptions[subscription_id]
            
            logger.info("Subscrição cancelada", extra={"subscription_id": subscription_id})

    async def broadcast_alert(
        self,
        room: str,
        sensor_id: str,
        alert_type: str,
        severity: str,
        message: str
    ) -> None:
        """
        Broadcast alerta para os usuários em uma sala.
        
        Args:
            room: ID da sala
            sensor_id: ID do sensor com alerta
            alert_type: Tipo de alerta
            severity: Severidade (baixa, média, alta, crítica)
            message: Mensagem do alerta
        """
        
        await self.manager.broadcast_to_room(
            room,
            {
                "type": "alert",
                "sensor_id": sensor_id,
                "alert_type": alert_type,
                "severity": severity,
                "message": message,
                "timestamp": datetime.utcnow().isoformat()
            }
        )
        
        logger.info(
            "Alerta broadcast",
            extra={
                "room": room,
                "sensor": sensor_id,
                "type": alert_type,
                "severity": severity
            }
        )

    def get_subscription_stats(self) -> Dict:
        """
        Retorna estatísticas das subscrições ativas.
        
        Returns:
            Dicionário com estatísticas
        """
        active_subscriptions = sum(
            1 for task in self.subscriptions.values()
            if not task.done()
        )
        
        return {
            "total_subscriptions": len(self.subscriptions),
            "active_subscriptions": active_subscriptions,
            "sensor_count": len(self.base_temps),
            "timestamp": datetime.utcnow().isoformat()
        }
