"""
Market scanning and opportunity detection system.
Identifies trading opportunities using technical analysis and anomaly detection.
"""

import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple
from datetime import datetime, timedelta
from scipy import stats

from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class MarketScanner:
    """
    Real-time market scanning for trading opportunities.
    Uses technical indicators and anomaly detection.
    """

    def __init__(self):
        """Initialize market scanner."""
        logger.info("MarketScanner initialized")

    def detect_breakouts(
        self,
        prices: pd.Series,
        window: int = 20,
        threshold: float = 2.0
    ) -> List[Dict]:
        """
        Detect price breakouts above resistance/support.
        
        Args:
            prices: Price series
            window: Lookback window for high/low
            threshold: Standard deviation threshold
        
        Returns:
            List of breakout signals
        """
        
        highs = prices.rolling(window).max()
        lows = prices.rolling(window).min()
        
        current_price = prices.iloc[-1]
        current_high = highs.iloc[-1]
        current_low = lows.iloc[-1]
        
        signals = []
        
        # Breakout above resistance
        if current_price > current_high * 1.02:
            signal_strength = (current_price - current_high) / current_high * 100
            signals.append({
                "type": "resistance_breakout",
                "direction": "bullish",
                "price": float(current_price),
                "resistance": float(current_high),
                "strength": float(signal_strength),
                "timestamp": datetime.utcnow().isoformat()
            })
        
        # Breakout below support
        if current_price < current_low * 0.98:
            signal_strength = (current_low - current_price) / current_low * 100
            signals.append({
                "type": "support_breakout",
                "direction": "bearish",
                "price": float(current_price),
                "support": float(current_low),
                "strength": float(signal_strength),
                "timestamp": datetime.utcnow().isoformat()
            })
        
        logger.info(
            "Breakouts detected",
            extra={"count": len(signals), "window": window}
        )
        
        return signals

    def detect_momentum_reversals(
        self,
        prices: pd.Series,
        rsi_period: int = 14
    ) -> List[Dict]:
        """
        Detect momentum reversals using RSI divergence.
        
        Args:
            prices: Price series
            rsi_period: RSI calculation period
        
        Returns:
            List of reversal signals
        """
        
        rsi = self._calculate_rsi(prices, rsi_period)
        
        signals = []
        current_rsi = rsi.iloc[-1]
        prev_rsi = rsi.iloc[-2]
        
        # Oversold bounce (bullish reversal)
        if current_rsi < 30 and prev_rsi < current_rsi:
            signals.append({
                "type": "oversold_bounce",
                "direction": "bullish",
                "rsi": float(current_rsi),
                "strength": float(30 - current_rsi),
                "timestamp": datetime.utcnow().isoformat()
            })
        
        # Overbought pullback (bearish reversal)
        if current_rsi > 70 and prev_rsi > current_rsi:
            signals.append({
                "type": "overbought_pullback",
                "direction": "bearish",
                "rsi": float(current_rsi),
                "strength": float(current_rsi - 70),
                "timestamp": datetime.utcnow().isoformat()
            })
        
        logger.info("Momentum reversals detected", extra={"count": len(signals)})
        
        return signals

    def detect_volume_anomalies(
        self,
        volumes: pd.Series,
        prices: pd.Series,
        window: int = 20,
        threshold: float = 1.5
    ) -> List[Dict]:
        """
        Detect abnormal volume spikes.
        
        Args:
            volumes: Volume series
            prices: Price series
            window: Lookback window
            threshold: Multiplier for anomaly
        
        Returns:
            List of volume anomalies
        """
        
        avg_volume = volumes.rolling(window).mean()
        current_volume = volumes.iloc[-1]
        current_avg = avg_volume.iloc[-1]
        
        signals = []
        
        if current_volume > current_avg * threshold:
            volume_multiplier = current_volume / current_avg
            price_change = prices.pct_change().iloc[-1] * 100
            
            signals.append({
                "type": "volume_spike",
                "volume_multiplier": float(volume_multiplier),
                "price_change_pct": float(price_change),
                "volume": int(current_volume),
                "avg_volume": float(current_avg),
                "direction": "bullish" if price_change > 0 else "bearish",
                "timestamp": datetime.utcnow().isoformat()
            })
        
        logger.info("Volume anomalies detected", extra={"count": len(signals)})
        
        return signals

    def detect_trend_changes(
        self,
        prices: pd.Series,
        ma_short: int = 5,
        ma_long: int = 20
    ) -> List[Dict]:
        """
        Detect trend changes using moving average crossovers.
        
        Args:
            prices: Price series
            ma_short: Short-term MA period
            ma_long: Long-term MA period
        
        Returns:
            List of trend change signals
        """
        
        sma_short = prices.rolling(ma_short).mean()
        sma_long = prices.rolling(ma_long).mean()
        
        signals = []
        
        current_short = sma_short.iloc[-1]
        current_long = sma_long.iloc[-1]
        prev_short = sma_short.iloc[-2]
        prev_long = sma_long.iloc[-2]
        
        # Golden cross (bullish)
        if prev_short <= prev_long and current_short > current_long:
            signals.append({
                "type": "golden_cross",
                "direction": "bullish",
                "short_ma": float(current_short),
                "long_ma": float(current_long),
                "timestamp": datetime.utcnow().isoformat()
            })
        
        # Death cross (bearish)
        if prev_short >= prev_long and current_short < current_long:
            signals.append({
                "type": "death_cross",
                "direction": "bearish",
                "short_ma": float(current_short),
                "long_ma": float(current_long),
                "timestamp": datetime.utcnow().isoformat()
            })
        
        logger.info("Trend changes detected", extra={"count": len(signals)})
        
        return signals

    def detect_statistical_anomalies(
        self,
        prices: pd.Series,
        window: int = 60,
        z_threshold: float = 2.5
    ) -> List[Dict]:
        """
        Detect statistical anomalies using Z-score.
        
        Args:
            prices: Price series
            window: Lookback window
            z_threshold: Z-score threshold
        
        Returns:
            List of anomalies
        """
        
        returns = prices.pct_change()
        
        mean_return = returns.rolling(window).mean()
        std_return = returns.rolling(window).std()
        
        z_scores = (returns - mean_return) / std_return
        
        signals = []
        current_z = z_scores.iloc[-1]
        
        if abs(current_z) > z_threshold:
            signals.append({
                "type": "statistical_anomaly",
                "z_score": float(current_z),
                "return_pct": float(returns.iloc[-1] * 100),
                "direction": "extreme_up" if current_z > 0 else "extreme_down",
                "timestamp": datetime.utcnow().isoformat()
            })
        
        logger.info("Statistical anomalies detected", extra={"count": len(signals)})
        
        return signals

    def scan_market(
        self,
        market_data: Dict[str, pd.Series],
        volume_data: Optional[Dict[str, pd.Series]] = None
    ) -> Dict[str, List[Dict]]:
        """
        Run comprehensive market scan.
        
        Args:
            market_data: Dict of market_id -> price series
            volume_data: Dict of market_id -> volume series
        
        Returns:
            Dict of all detected signals by type
        """
        
        all_signals = {
            "breakouts": [],
            "reversals": [],
            "volume": [],
            "trends": [],
            "anomalies": []
        }
        
        for market_id, prices in market_data.items():
            try:
                # Detect all signal types
                breakout_signals = self.detect_breakouts(prices)
                all_signals["breakouts"].extend(
                    [{"market_id": market_id, **s} for s in breakout_signals]
                )
                
                reversal_signals = self.detect_momentum_reversals(prices)
                all_signals["reversals"].extend(
                    [{"market_id": market_id, **s} for s in reversal_signals]
                )
                
                trend_signals = self.detect_trend_changes(prices)
                all_signals["trends"].extend(
                    [{"market_id": market_id, **s} for s in trend_signals]
                )
                
                anomaly_signals = self.detect_statistical_anomalies(prices)
                all_signals["anomalies"].extend(
                    [{"market_id": market_id, **s} for s in anomaly_signals]
                )
                
                # Volume signals
                if volume_data and market_id in volume_data:
                    volume_signals = self.detect_volume_anomalies(
                        volume_data[market_id], prices
                    )
                    all_signals["volume"].extend(
                        [{"market_id": market_id, **s} for s in volume_signals]
                    )
            
            except Exception as e:
                logger.error(f"Scan failed for {market_id}: {e}")
        
        total_signals = sum(len(v) for v in all_signals.values())
        logger.info(
            "Market scan completed",
            extra={
                "markets": len(market_data),
                "total_signals": total_signals,
                "signal_breakdown": {k: len(v) for k, v in all_signals.items()}
            }
        )
        
        return all_signals

    @staticmethod
    def _calculate_rsi(prices: pd.Series, period: int = 14) -> pd.Series:
        """Calculate Relative Strength Index."""
        delta = prices.diff()
        gain = (delta.where(delta > 0, 0)).rolling(period).mean()
        loss = (-delta.where(delta < 0, 0)).rolling(period).mean()
        rs = gain / loss
        rsi = 100 - (100 / (1 + rs))
        return rsi


class MarketRegimeDetector:
    """Detect market regime changes (bull, bear, sideways, high volatility)."""

    def __init__(self):
        """Initialize regime detector."""
        logger.info("MarketRegimeDetector initialized")

    def detect_regime(
        self,
        prices: pd.Series,
        ma_short: int = 20,
        ma_long: int = 50
    ) -> Dict:
        """
        Detect current market regime.
        
        Args:
            prices: Price series
            ma_short: Short MA period
            ma_long: Long MA period
        
        Returns:
            Regime detection result
        """
        
        sma_short = prices.rolling(ma_short).mean()
        sma_long = prices.rolling(ma_long).mean()
        
        returns = prices.pct_change()
        volatility = returns.rolling(20).std() * np.sqrt(252)
        
        current_price = prices.iloc[-1]
        current_short_ma = sma_short.iloc[-1]
        current_long_ma = sma_long.iloc[-1]
        current_vol = volatility.iloc[-1]
        
        # Determine trend
        if current_short_ma > current_long_ma:
            trend = "uptrend"
        elif current_short_ma < current_long_ma:
            trend = "downtrend"
        else:
            trend = "sideways"
        
        # Determine volatility regime
        hist_vol = volatility.rolling(60).mean()
        if current_vol > hist_vol.iloc[-1] * 1.5:
            vol_regime = "high_volatility"
        elif current_vol < hist_vol.iloc[-1] * 0.8:
            vol_regime = "low_volatility"
        else:
            vol_regime = "normal_volatility"
        
        regime = f"{trend}_{vol_regime}"
        
        logger.info(
            "Market regime detected",
            extra={
                "regime": regime,
                "trend": trend,
                "volatility": f"{current_vol:.2%}"
            }
        )
        
        return {
            "regime": regime,
            "trend": trend,
            "volatility_regime": vol_regime,
            "current_volatility": float(current_vol),
            "current_price": float(current_price),
            "short_ma": float(current_short_ma),
            "long_ma": float(current_long_ma),
            "timestamp": datetime.utcnow().isoformat()
        }
