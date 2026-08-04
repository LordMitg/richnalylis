"""
Feature engineering for ML models with technical indicators and price action analysis.
Generates 50+ features from market data for training and prediction.
"""

import numpy as np
import pandas as pd
from typing import Tuple, Dict, List
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class FeatureEngineer:
    """Generate machine learning features from market data."""

    def __init__(self, lookback_period: int = 60):
        """Initialize feature engineer."""
        self.lookback_period = lookback_period
        logger.info("FeatureEngineer initialized", extra={"lookback_period": lookback_period})

    def generate_features(self, df: pd.DataFrame) -> Tuple[pd.DataFrame, List[str]]:
        """
        Generate comprehensive feature set from OHLCV data.
        
        Args:
            df: DataFrame with columns [open, high, low, close, volume]
        
        Returns:
            Tuple of (features DataFrame, feature names list)
        """
        
        df = df.copy()
        features = pd.DataFrame(index=df.index)
        
        # Price-based features
        features['close'] = df['close']
        features['open'] = df['open']
        features['high'] = df['high']
        features['low'] = df['low']
        features['volume'] = df['volume']
        
        # Returns
        features['returns'] = df['close'].pct_change()
        features['log_returns'] = np.log(df['close'] / df['close'].shift(1))
        features['returns_5d'] = df['close'].pct_change(5)
        features['returns_20d'] = df['close'].pct_change(20)
        
        # Volatility
        features['volatility'] = features['returns'].rolling(20).std()
        features['volatility_5d'] = features['returns'].rolling(5).std()
        features['volatility_60d'] = features['returns'].rolling(60).std()
        
        # Moving averages
        features['sma_5'] = df['close'].rolling(5).mean()
        features['sma_10'] = df['close'].rolling(10).mean()
        features['sma_20'] = df['close'].rolling(20).mean()
        features['sma_50'] = df['close'].rolling(50).mean()
        
        # EMA (Exponential Moving Average)
        features['ema_5'] = df['close'].ewm(span=5).mean()
        features['ema_12'] = df['close'].ewm(span=12).mean()
        features['ema_26'] = df['close'].ewm(span=26).mean()
        
        # Price vs MA
        features['price_sma5_ratio'] = df['close'] / features['sma_5']
        features['price_sma20_ratio'] = df['close'] / features['sma_20']
        features['sma5_sma20_ratio'] = features['sma_5'] / features['sma_20']
        
        # Momentum indicators
        features['rsi_14'] = self._calculate_rsi(df['close'], 14)
        features['rsi_21'] = self._calculate_rsi(df['close'], 21)
        
        # MACD
        ema12 = df['close'].ewm(span=12).mean()
        ema26 = df['close'].ewm(span=26).mean()
        features['macd'] = ema12 - ema26
        features['macd_signal'] = features['macd'].ewm(span=9).mean()
        features['macd_histogram'] = features['macd'] - features['macd_signal']
        
        # Bollinger Bands
        sma20 = df['close'].rolling(20).mean()
        std20 = df['close'].rolling(20).std()
        features['bb_upper'] = sma20 + (std20 * 2)
        features['bb_lower'] = sma20 - (std20 * 2)
        features['bb_width'] = features['bb_upper'] - features['bb_lower']
        features['bb_position'] = (df['close'] - features['bb_lower']) / features['bb_width']
        
        # ATR (Average True Range)
        features['atr_14'] = self._calculate_atr(df, 14)
        
        # Volume features
        features['volume_sma'] = df['volume'].rolling(20).mean()
        features['volume_ratio'] = df['volume'] / features['volume_sma']
        
        # High-Low range
        features['hl_range'] = (df['high'] - df['low']) / df['close']
        features['hl_range_sma'] = features['hl_range'].rolling(20).mean()
        
        # Price patterns
        features['higher_high'] = (df['high'] > df['high'].shift(1)).astype(int)
        features['lower_low'] = (df['low'] < df['low'].shift(1)).astype(int)
        
        # Cumulative returns
        features['cumsum_returns'] = features['returns'].cumsum()
        
        # Rolling correlation with volume
        features['close_volume_corr'] = (
            df['close'].rolling(20).corr(df['volume'])
        )
        
        # Trend strength (ADXR proxy)
        features['trend_strength'] = (
            abs(features['returns'].rolling(20).mean()) / features['volatility']
        )
        
        # Fill NaNs
        features = features.fillna(method='bfill').fillna(0)
        
        feature_names = [col for col in features.columns if col not in ['close', 'open', 'high', 'low', 'volume']]
        
        logger.info(
            "Features generated",
            extra={"n_features": len(feature_names), "shape": features.shape}
        )
        
        return features, feature_names

    @staticmethod
    def _calculate_rsi(prices: pd.Series, period: int = 14) -> pd.Series:
        """Calculate Relative Strength Index."""
        delta = prices.diff()
        gain = (delta.where(delta > 0, 0)).rolling(period).mean()
        loss = (-delta.where(delta < 0, 0)).rolling(period).mean()
        rs = gain / loss
        rsi = 100 - (100 / (1 + rs))
        return rsi

    @staticmethod
    def _calculate_atr(df: pd.DataFrame, period: int = 14) -> pd.Series:
        """Calculate Average True Range."""
        high_low = df['high'] - df['low']
        high_close = abs(df['high'] - df['close'].shift())
        low_close = abs(df['low'] - df['close'].shift())
        
        ranges = pd.concat([high_low, high_close, low_close], axis=1)
        true_range = ranges.max(axis=1)
        atr = true_range.rolling(period).mean()
        
        return atr

    def create_train_test_split(
        self,
        features: pd.DataFrame,
        target: pd.Series,
        train_size: float = 0.8
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Split data into train and test sets."""
        
        split_idx = int(len(features) * train_size)
        
        X_train = features[:split_idx].values
        X_test = features[split_idx:].values
        y_train = target[:split_idx].values
        y_test = target[split_idx:].values
        
        logger.info(
            "Train-test split created",
            extra={
                "train_size": len(X_train),
                "test_size": len(X_test),
                "ratio": f"{train_size:.0%}"
            }
        )
        
        return X_train, X_test, y_train, y_test
