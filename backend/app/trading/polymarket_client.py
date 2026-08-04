"""
Polymarket REST API Client for executing trades on prediction markets.
Handles market data, order placement, order status tracking, and settlement.
"""

import asyncio
import hashlib
import hmac
import json
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

import aiohttp
import httpx
from app.config import get_settings
from app.exceptions import APIException, TradeExecutionError, ValidationError
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class PolymarketClient:
    """
    Enterprise-grade Polymarket API client with comprehensive error handling,
    rate limiting, and order management capabilities.
    """

    BASE_URL = "https://clob.polymarket.com"
    TESTNET_URL = "https://clob-testnet.polymarket.com"
    
    # Rate limits: 100 requests per minute
    RATE_LIMIT = 100
    RATE_LIMIT_WINDOW = 60  # seconds

    def __init__(self, api_key: str, private_key: str, testnet: bool = False):
        """Initialize Polymarket client with API credentials."""
        self.api_key = api_key
        self.private_key = private_key
        self.base_url = self.TESTNET_URL if testnet else self.BASE_URL
        self.testnet = testnet
        self.session: Optional[httpx.AsyncClient] = None
        self.request_count = 0
        self.rate_limit_reset = time.time()
        
        logger.info(
            "PolymarketClient initialized",
            extra={
                "testnet": testnet,
                "base_url": self.base_url,
                "api_key_prefix": api_key[:8] + "***"
            }
        )

    async def __aenter__(self):
        """Async context manager entry."""
        self.session = httpx.AsyncClient(base_url=self.base_url, timeout=30)
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        """Async context manager exit."""
        if self.session:
            await self.session.aclose()

    async def _check_rate_limit(self):
        """Enforce rate limiting."""
        current_time = time.time()
        
        # Reset counter if window expired
        if current_time - self.rate_limit_reset >= self.RATE_LIMIT_WINDOW:
            self.request_count = 0
            self.rate_limit_reset = current_time
        
        if self.request_count >= self.RATE_LIMIT:
            sleep_time = self.RATE_LIMIT_WINDOW - (current_time - self.rate_limit_reset)
            logger.warning(
                "Rate limit approaching",
                extra={"sleep_time": sleep_time}
            )
            await asyncio.sleep(max(0, sleep_time))
        
        self.request_count += 1

    def _sign_message(self, message: str) -> str:
        """Sign message with private key using HMAC-SHA256."""
        return hmac.new(
            self.private_key.encode(),
            message.encode(),
            hashlib.sha256
        ).hexdigest()

    async def _request(
        self,
        method: str,
        endpoint: str,
        **kwargs
    ) -> Dict[str, Any]:
        """Make authenticated request to Polymarket API."""
        if not self.session:
            raise RuntimeError("Client not initialized. Use async context manager.")
        
        await self._check_rate_limit()
        
        url = f"{self.base_url}{endpoint}"
        
        # Add authentication headers
        headers = {
            "POLY-API-KEY": self.api_key,
            "Content-Type": "application/json"
        }
        
        if "json" in kwargs:
            headers["POLY-SIGNATURE"] = self._sign_message(
                json.dumps(kwargs["json"])
            )
        
        kwargs["headers"] = headers
        
        try:
            response = await self.session.request(method, endpoint, **kwargs)
            response.raise_for_status()
            
            logger.debug(
                f"API request successful",
                extra={
                    "method": method,
                    "endpoint": endpoint,
                    "status": response.status_code
                }
            )
            
            return response.json()
        
        except httpx.HTTPError as e:
            logger.error(
                "API request failed",
                extra={
                    "method": method,
                    "endpoint": endpoint,
                    "error": str(e),
                    "status_code": getattr(e.response, "status_code", None)
                }
            )
            raise APIException(f"Polymarket API error: {str(e)}") from e

    async def get_markets(
        self,
        limit: int = 100,
        offset: int = 0,
        filter_: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Fetch available markets from Polymarket."""
        params = {"limit": limit, "offset": offset}
        if filter_:
            params["filter"] = filter_
        
        data = await self._request("GET", "/markets", params=params)
        logger.info("Fetched markets", extra={"count": len(data)})
        return data

    async def get_market(self, market_id: str) -> Dict[str, Any]:
        """Get details for specific market."""
        data = await self._request("GET", f"/markets/{market_id}")
        logger.info("Fetched market", extra={"market_id": market_id})
        return data

    async def get_market_prices(
        self,
        market_id: str,
        include_history: bool = False
    ) -> Dict[str, Any]:
        """Get current prices and order book for market."""
        params = {"include_history": include_history}
        data = await self._request(
            "GET",
            f"/markets/{market_id}/prices",
            params=params
        )
        return data

    async def place_order(
        self,
        market_id: str,
        token_id: int,
        is_buy: bool,
        quantity: float,
        price: float,
        order_type: str = "limit"
    ) -> Dict[str, Any]:
        """Place order on market (BUY or SELL)."""
        
        # Validate inputs
        if quantity <= 0:
            raise ValidationError("Quantity must be positive")
        if not (0 <= price <= 1):
            raise ValidationError("Price must be between 0 and 1")
        
        payload = {
            "marketId": market_id,
            "tokenId": token_id,
            "isBuy": is_buy,
            "quantity": quantity,
            "price": price,
            "orderType": order_type,
            "timestamp": int(time.time() * 1000)
        }
        
        try:
            result = await self._request("POST", "/orders", json=payload)
            
            logger.info(
                "Order placed",
                extra={
                    "market_id": market_id,
                    "order_type": "BUY" if is_buy else "SELL",
                    "quantity": quantity,
                    "price": price,
                    "order_id": result.get("id")
                }
            )
            
            return result
        
        except APIException as e:
            logger.error(
                "Order placement failed",
                extra={
                    "market_id": market_id,
                    "error": str(e)
                }
            )
            raise TradeExecutionError(f"Failed to place order: {str(e)}") from e

    async def cancel_order(self, order_id: str) -> Dict[str, Any]:
        """Cancel existing order."""
        result = await self._request("DELETE", f"/orders/{order_id}")
        logger.info("Order cancelled", extra={"order_id": order_id})
        return result

    async def get_order(self, order_id: str) -> Dict[str, Any]:
        """Get order details and status."""
        return await self._request("GET", f"/orders/{order_id}")

    async def get_orders(
        self,
        market_id: Optional[str] = None,
        status: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Get list of orders with optional filtering."""
        params = {}
        if market_id:
            params["marketId"] = market_id
        if status:
            params["status"] = status
        
        return await self._request("GET", "/orders", params=params)

    async def get_fills(
        self,
        market_id: Optional[str] = None,
        limit: int = 100
    ) -> List[Dict[str, Any]]:
        """Get fill history."""
        params = {"limit": limit}
        if market_id:
            params["marketId"] = market_id
        
        return await self._request("GET", "/fills", params=params)

    async def get_account_info(self) -> Dict[str, Any]:
        """Get account balance and trading info."""
        return await self._request("GET", "/account")

    async def health_check(self) -> bool:
        """Check API health."""
        try:
            response = await self.session.get(
                f"{self.base_url}/health"
            ) if self.session else False
            return response.status_code == 200 if response else False
        except Exception as e:
            logger.error("Health check failed", extra={"error": str(e)})
            return False


class PolymarketStreamClient:
    """WebSocket client for real-time market data from Polymarket."""
    
    WS_URL = "wss://clob.polymarket.com/ws"
    WS_TESTNET_URL = "wss://clob-testnet.polymarket.com/ws"

    def __init__(self, testnet: bool = False):
        """Initialize WebSocket client."""
        self.ws_url = self.WS_TESTNET_URL if testnet else self.WS_URL
        self.testnet = testnet
        self.ws = None
        self.callbacks = {}
        logger.info("PolymarketStreamClient initialized", extra={"testnet": testnet})

    async def connect(self):
        """Connect to WebSocket stream."""
        try:
            import websockets
            self.ws = await websockets.connect(self.ws_url)
            logger.info("Connected to Polymarket stream")
        except Exception as e:
            logger.error("WebSocket connection failed", extra={"error": str(e)})
            raise

    async def disconnect(self):
        """Disconnect from stream."""
        if self.ws:
            await self.ws.close()
            logger.info("Disconnected from Polymarket stream")

    async def subscribe_market(self, market_id: str, callback):
        """Subscribe to market updates."""
        self.callbacks[market_id] = callback
        
        message = {"type": "subscribe", "channel": "market", "market_id": market_id}
        await self.ws.send(json.dumps(message))
        logger.info("Subscribed to market", extra={"market_id": market_id})

    async def listen(self):
        """Listen for messages from stream."""
        try:
            async for message in self.ws:
                data = json.loads(message)
                market_id = data.get("market_id")
                
                if market_id in self.callbacks:
                    await self.callbacks[market_id](data)
        
        except Exception as e:
            logger.error("Stream listening failed", extra={"error": str(e)})
            raise
