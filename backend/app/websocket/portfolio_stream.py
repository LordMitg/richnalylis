"""
Módulo para streaming de updates de portfólio em tempo real via WebSocket.
Fornece P&L, posições, alocação e métricas de risco em tempo real.
"""

import asyncio
import random
from typing import Dict, List, Optional
from datetime import datetime

from app.monitoring.logger import get_logger
from app.websocket.websocket_manager import ConnectionManager

logger = get_logger(__name__)


class PortfolioStream:
    """
    Gerencia streaming em tempo real de updates de portfólio.
    Fornece P&L, posições abertas, alocação e métricas de risco.
    """

    def __init__(self, manager: ConnectionManager, update_interval: float = 5.0):
        """
        Inicializa portfolio stream.
        
        Args:
            manager: Instância do ConnectionManager
            update_interval: Intervalo de atualização em segundos
        """
        self.manager = manager
        self.update_interval = update_interval
        self.subscriptions: Dict[str, asyncio.Task] = {}
        self.portfolio_cache: Dict[str, Dict] = {}
        
        logger.info(
            "PortfolioStream inicializado",
            extra={"update_interval": update_interval}
        )

    def _generate_portfolio_update(self, user_id: str) -> Dict:
        """
        Gera update de portfólio simulado.
        
        Args:
            user_id: ID do usuário
        
        Returns:
            Dicionário com dados do portfólio
        """
        
        if user_id not in self.portfolio_cache:
            self.portfolio_cache[user_id] = {
                "initial_value": 100000,
                "positions": {
                    f"sensor_{i+1}": {
                        "quantity": random.randint(10, 100),
                        "avg_price": random.uniform(50, 200)
                    }
                    for i in range(5)
                },
                "pnl_offset": random.uniform(-5000, 5000)
            }
        
        cache = self.portfolio_cache[user_id]
        
        # Gera movimento de preço (Browniano)
        price_change = random.gauss(0, 0.02)
        cache["pnl_offset"] += cache["initial_value"] * price_change
        cache["pnl_offset"] = max(-20000, min(30000, cache["pnl_offset"]))
        
        # Calcula P&L
        current_value = cache["initial_value"] + cache["pnl_offset"]
        pnl = cache["pnl_offset"]
        pnl_percent = (pnl / cache["initial_value"]) * 100
        
        # Constrói posições com preços simulados
        positions = {}
        total_position_value = 0
        
        for sensor_id, pos_data in cache["positions"].items():
            # Preço atual com movimento
            current_price = pos_data["avg_price"] * (1 + random.gauss(0, 0.01))
            position_value = pos_data["quantity"] * current_price
            position_pnl = position_value - (pos_data["quantity"] * pos_data["avg_price"])
            
            positions[sensor_id] = {
                "quantity": pos_data["quantity"],
                "avg_price": round(pos_data["avg_price"], 2),
                "current_price": round(current_price, 2),
                "position_value": round(position_value, 2),
                "pnl": round(position_pnl, 2),
                "pnl_percent": round((position_pnl / (pos_data["quantity"] * pos_data["avg_price"])) * 100, 2),
                "weight": 0.0  # Será calculado depois
            }
            total_position_value += position_value
        
        # Calcula alocação
        for sensor_id in positions:
            positions[sensor_id]["weight"] = round(
                (positions[sensor_id]["position_value"] / current_value) * 100, 2
            )
        
        return {
            "user_id": user_id,
            "portfolio_value": round(current_value, 2),
            "initial_value": cache["initial_value"],
            "pnl": round(pnl, 2),
            "pnl_percent": round(pnl_percent, 2),
            "positions": positions,
            "total_positions": len(positions),
            "cash": round(current_value * 0.05, 2),  # 5% em cash
            "leverage": 1.0,
            "timestamp": datetime.utcnow().isoformat()
        }

    async def stream_portfolio_updates(
        self,
        room: str,
        user_id: str
    ) -> None:
        """
        Streama updates de portfólio para uma sala.
        
        Args:
            room: ID da sala para broadcast
            user_id: ID do usuário
        """
        
        logger.info(
            "Iniciando stream de portfólio",
            extra={"room": room, "user_id": user_id}
        )
        
        try:
            update_count = 0
            
            while room in self.manager.active_connections:
                # Gera update
                portfolio = self._generate_portfolio_update(user_id)
                
                # Broadcast
                await self.manager.broadcast_to_room(
                    room,
                    {
                        "type": "portfolio_update",
                        "data": portfolio,
                        "update_number": update_count
                    }
                )
                
                update_count += 1
                await asyncio.sleep(self.update_interval)
        
        except asyncio.CancelledError:
            logger.info("Stream de portfólio cancelado", extra={"room": room})
        except Exception as e:
            logger.error(
                "Erro no stream de portfólio",
                extra={"room": room, "error": str(e)}
            )

    async def stream_trade_updates(
        self,
        user_id: str
    ) -> None:
        """
        Streama updates de trades para um usuário.
        
        Args:
            user_id: ID do usuário
        """
        
        logger.info("Iniciando stream de trades", extra={"user_id": user_id})
        
        try:
            while user_id in self.manager.user_connections:
                # Simula execução de trade ocasional
                if random.random() < 0.2:  # 20% chance de trade
                    sensor_id = f"sensor_{random.randint(1, 5)}"
                    side = random.choice(["BUY", "SELL"])
                    quantity = random.randint(5, 50)
                    price = random.uniform(50, 200)
                    
                    await self.manager.broadcast_to_user(
                        user_id,
                        {
                            "type": "trade_executed",
                            "trade_id": random.randint(10000, 99999),
                            "sensor_id": sensor_id,
                            "side": side,
                            "quantity": quantity,
                            "price": round(price, 2),
                            "total": round(quantity * price, 2),
                            "status": "filled",
                            "timestamp": datetime.utcnow().isoformat()
                        }
                    )
                    
                    logger.info(
                        "Trade broadcasted",
                        extra={
                            "user": user_id,
                            "sensor": sensor_id,
                            "side": side,
                            "qty": quantity
                        }
                    )
                
                await asyncio.sleep(self.update_interval)
        
        except asyncio.CancelledError:
            logger.info("Stream de trades cancelado", extra={"user_id": user_id})
        except Exception as e:
            logger.error(
                "Erro no stream de trades",
                extra={"user_id": user_id, "error": str(e)}
            )

    async def stream_risk_metrics(
        self,
        room: str,
        user_id: str
    ) -> None:
        """
        Streama métricas de risco em tempo real.
        
        Args:
            room: ID da sala
            user_id: ID do usuário
        """
        
        logger.info(
            "Iniciando stream de risco",
            extra={"room": room, "user_id": user_id}
        )
        
        try:
            update_count = 0
            
            while room in self.manager.active_connections:
                # Gera métricas de risco simuladas
                portfolio = self._generate_portfolio_update(user_id)
                current_value = portfolio["portfolio_value"]
                
                var_95 = round(current_value * 0.05, 2)
                var_99 = round(current_value * 0.10, 2)
                cvar = round(current_value * 0.12, 2)
                
                # Gera correlação simulada
                correlation_data = {
                    "sensors": ["sensor_1", "sensor_2", "sensor_3", "sensor_4", "sensor_5"],
                    "max_correlation": round(random.uniform(0.5, 0.95), 2),
                    "avg_correlation": round(random.uniform(0.3, 0.6), 2)
                }
                
                await self.manager.broadcast_to_room(
                    room,
                    {
                        "type": "risk_metrics",
                        "user_id": user_id,
                        "var_95": var_95,
                        "var_99": var_99,
                        "cvar": cvar,
                        "max_drawdown": round(portfolio["pnl_percent"] * -0.5, 2),
                        "sharpe_ratio": round(random.uniform(0.5, 2.5), 2),
                        "correlation": correlation_data,
                        "concentration": {
                            "hhi": round(random.uniform(0.15, 0.35), 2),
                            "is_concentrated": random.choice([True, False]),
                            "level": random.choice(["baixa", "moderada", "alta"])
                        },
                        "update_number": update_count
                    }
                )
                
                update_count += 1
                await asyncio.sleep(self.update_interval * 2)  # Atualizações menos frequentes
        
        except asyncio.CancelledError:
            logger.info("Stream de risco cancelado", extra={"room": room})
        except Exception as e:
            logger.error(
                "Erro no stream de risco",
                extra={"room": room, "error": str(e)}
            )

    async def start_subscription(
        self,
        subscription_id: str,
        room: str,
        user_id: str,
        stream_type: str = "portfolio"
    ) -> None:
        """
        Inicia uma subscrição de stream de portfólio.
        
        Args:
            subscription_id: ID único da subscrição
            room: Sala para broadcast
            user_id: ID do usuário
            stream_type: Tipo de stream (portfolio, trades, risk)
        """
        
        if subscription_id in self.subscriptions:
            logger.warning("Subscrição já existe", extra={"id": subscription_id})
            return
        
        if stream_type == "portfolio":
            task = asyncio.create_task(self.stream_portfolio_updates(room, user_id))
        elif stream_type == "trades":
            task = asyncio.create_task(self.stream_trade_updates(user_id))
        elif stream_type == "risk":
            task = asyncio.create_task(self.stream_risk_metrics(room, user_id))
        else:
            logger.error("Tipo de stream inválido", extra={"type": stream_type})
            return
        
        self.subscriptions[subscription_id] = task
        
        logger.info(
            "Subscrição iniciada",
            extra={
                "subscription_id": subscription_id,
                "room": room,
                "user_id": user_id,
                "type": stream_type
            }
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
            "cached_portfolios": len(self.portfolio_cache),
            "timestamp": datetime.utcnow().isoformat()
        }

    async def broadcast_position_alert(
        self,
        user_id: str,
        position_id: str,
        alert_type: str,
        message: str
    ) -> None:
        """
        Envia alerta de posição para usuário.
        
        Args:
            user_id: ID do usuário
            position_id: ID da posição
            alert_type: Tipo de alerta
            message: Mensagem do alerta
        """
        
        await self.manager.broadcast_to_user(
            user_id,
            {
                "type": "position_alert",
                "position_id": position_id,
                "alert_type": alert_type,
                "message": message,
                "timestamp": datetime.utcnow().isoformat()
            }
        )
        
        logger.info(
            "Alerta de posição enviado",
            extra={
                "user": user_id,
                "position": position_id,
                "type": alert_type
            }
        )
