"""Market intelligence API endpoints."""

from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user
from app.db import User
from app.dependencies import get_db
from app.market.market_scanner import MarketRegimeDetector, MarketScanner
from app.monitoring.logger import get_logger
from app.schemas.market_schemas import (
    MarketInsightResponse,
    RegimeResponse,
    ScanResultResponse,
)

logger = get_logger(__name__)
router = APIRouter(prefix="/market", tags=["market"])


@router.post("/scan", response_model=ScanResultResponse)
async def scan_markets(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Run comprehensive market scan for opportunities."""
    
    try:
        scanner = MarketScanner()
        
        # In real implementation, fetch market data from DB/API
        import pandas as pd
        import numpy as np
        
        # Mock data
        dates = pd.date_range(end=datetime.utcnow(), periods=100)
        prices = pd.Series(
            np.random.normal(0.5, 0.1, 100),
            index=dates
        )
        
        market_data = {"mock_market": prices}
        signals = scanner.scan_market(market_data)
        
        total = sum(len(v) for v in signals.values())
        
        return ScanResultResponse(
            **signals,
            total_signals=total,
            scan_timestamp=datetime.utcnow().isoformat()
        )
    
    except Exception as e:
        logger.error(f"Scan error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to complete market scan"
        )


@router.get("/{market_id}/regime", response_model=RegimeResponse)
async def get_market_regime(
    market_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Detect current market regime."""
    
    try:
        detector = MarketRegimeDetector()
        
        # In real implementation, fetch market data from DB/API
        import pandas as pd
        import numpy as np
        
        dates = pd.date_range(end=datetime.utcnow(), periods=100)
        prices = pd.Series(
            np.cumsum(np.random.normal(0.001, 0.02, 100)) + 50,
            index=dates
        )
        
        regime = detector.detect_regime(prices)
        
        return RegimeResponse(**regime)
    
    except Exception as e:
        logger.error(f"Regime detection error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to detect market regime"
        )


@router.get("/{market_id}/insights", response_model=MarketInsightResponse)
async def get_market_insights(
    market_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get comprehensive market insights."""
    
    try:
        scanner = MarketScanner()
        detector = MarketRegimeDetector()
        
        # In real implementation, fetch market data from DB/API
        import pandas as pd
        import numpy as np
        
        dates = pd.date_range(end=datetime.utcnow(), periods=100)
        prices = pd.Series(
            np.cumsum(np.random.normal(0.001, 0.02, 100)) + 50,
            index=dates
        )
        
        # Detect signals
        signals = {
            "breakouts": scanner.detect_breakouts(prices),
            "reversals": scanner.detect_momentum_reversals(prices),
            "trends": scanner.detect_trend_changes(prices),
            "anomalies": scanner.detect_statistical_anomalies(prices)
        }
        
        # Flatten signals
        all_signals = []
        for signal_type, signal_list in signals.items():
            all_signals.extend([{**s, "type": signal_type} for s in signal_list])
        
        # Detect regime
        regime_info = detector.detect_regime(prices)
        
        # Generate opportunities
        opportunities = []
        if any(s["direction"] == "bullish" for s in all_signals):
            opportunities.append("Bullish reversal opportunity")
        if any(s["direction"] == "bearish" for s in all_signals):
            opportunities.append("Short opportunity")
        if "uptrend" in regime_info["regime"]:
            opportunities.append("Trend-following strategy suitable")
        
        # Determine risk level
        vol = regime_info.get("current_volatility", 0)
        if vol > 0.3:
            risk_level = "high"
        elif vol > 0.15:
            risk_level = "medium"
        else:
            risk_level = "low"
        
        # Generate recommendation
        bullish_signals = sum(1 for s in all_signals if s.get("direction") == "bullish")
        bearish_signals = sum(1 for s in all_signals if s.get("direction") == "bearish")
        
        if bullish_signals > bearish_signals:
            recommendation = "buy"
        elif bearish_signals > bullish_signals:
            recommendation = "sell"
        else:
            recommendation = "hold"
        
        return MarketInsightResponse(
            market_id=market_id,
            current_price=float(prices.iloc[-1]),
            regime=regime_info["regime"],
            signals=all_signals,
            opportunities=opportunities,
            risk_level=risk_level,
            recommendation=recommendation
        )
    
    except Exception as e:
        logger.error(f"Insights error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate market insights"
        )
