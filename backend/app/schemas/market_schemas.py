"""Schemas for market intelligence endpoints."""

from typing import Dict, List

from pydantic import BaseModel, Field


class SignalResponse(BaseModel):
    """Individual market signal."""
    market_id: str
    type: str
    direction: str
    timestamp: str
    confidence: float = Field(default=0.75, ge=0, le=1)


class ScanResultResponse(BaseModel):
    """Market scan results."""
    breakouts: List[Dict]
    reversals: List[Dict]
    volume: List[Dict]
    trends: List[Dict]
    anomalies: List[Dict]
    total_signals: int
    scan_timestamp: str


class RegimeResponse(BaseModel):
    """Market regime detection."""
    regime: str
    trend: str
    volatility_regime: str
    current_volatility: float
    current_price: float
    short_ma: float
    long_ma: float
    timestamp: str


class MarketInsightResponse(BaseModel):
    """Market insight summary."""
    market_id: str
    current_price: float
    regime: str
    signals: List[Dict]
    opportunities: List[str]
    risk_level: str  # "low", "medium", "high"
    recommendation: str  # "buy", "sell", "hold"
