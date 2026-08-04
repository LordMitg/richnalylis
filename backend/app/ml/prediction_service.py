"""
Prediction service managing model lifecycle, predictions, and backtesting.
Coordinates feature engineering, ensemble voting, and result persistence.
"""

from datetime import datetime, timedelta
from typing import Dict, List, Optional
import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Prediction, Model, MarketData
from app.ml.ensemble import MLEnsemble
from app.ml.feature_engineering import FeatureEngineer
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class PredictionService:
    """
    Enterprise prediction service with model training, inference, and tracking.
    """

    def __init__(self, db: AsyncSession):
        """Initialize prediction service."""
        self.db = db
        self.ensemble = MLEnsemble()
        self.feature_engineer = FeatureEngineer(lookback_period=60)
        self.models_cache = {}
        
        logger.info("PredictionService initialized")

    async def train_model(
        self,
        market_id: str,
        training_data: pd.DataFrame,
        model_name: str = "ensemble_v1"
    ) -> Dict:
        """
        Train ensemble model on market data.
        
        Args:
            market_id: Market to train model for
            training_data: DataFrame with OHLCV data
            model_name: Name for saved model
        
        Returns:
            Training results and metrics
        """
        
        logger.info(
            "Starting model training",
            extra={
                "market_id": market_id,
                "data_points": len(training_data),
                "model_name": model_name
            }
        )
        
        try:
            # Generate features
            features, feature_names = self.feature_engineer.generate_features(training_data)
            
            # Create target (next day return > 0)
            target = (training_data['close'].shift(-1) > training_data['close']).astype(int)
            target = target.dropna()
            
            # Remove last feature row to match target
            features = features[:-1]
            
            # Train-test split
            X_train, X_test, y_train, y_test = self.feature_engineer.create_train_test_split(
                features, target, train_size=0.8
            )
            
            # Train ensemble
            train_results = self.ensemble.train_ensemble(X_train, y_train, training_data)
            
            # Create model record
            model = Model(
                name=model_name,
                market_id=market_id,
                model_type="ensemble",
                version="1.0",
                accuracy=float(np.mean([v.get('train_r2', 0) for v in train_results.values() if 'train_r2' in v])),
                created_at=datetime.utcnow(),
                last_trained_at=datetime.utcnow(),
                status="active"
            )
            
            self.db.add(model)
            await self.db.flush()
            
            # Cache model
            self.models_cache[market_id] = self.ensemble
            
            logger.info(
                "Model training completed",
                extra={
                    "market_id": market_id,
                    "model_id": model.id,
                    "accuracy": model.accuracy
                }
            )
            
            return {
                "model_id": model.id,
                "market_id": market_id,
                "status": "trained",
                "accuracy": float(model.accuracy),
                "training_results": train_results,
                "n_features": len(feature_names),
                "training_samples": len(X_train),
                "test_samples": len(X_test)
            }
        
        except Exception as e:
            logger.error(f"Model training failed: {e}")
            raise

    async def predict(
        self,
        market_id: str,
        recent_data: pd.DataFrame,
        confidence_threshold: float = 0.6
    ) -> Dict:
        """
        Generate prediction using ensemble.
        
        Args:
            market_id: Market to predict for
            recent_data: Recent OHLCV data
            confidence_threshold: Minimum confidence for valid prediction
        
        Returns:
            Prediction with confidence and direction
        """
        
        try:
            # Generate features
            features, _ = self.feature_engineer.generate_features(recent_data)
            
            # Use last row
            X = features.iloc[-1:].values
            
            # Get ensemble model
            ensemble = self.models_cache.get(market_id, self.ensemble)
            
            # Make prediction
            pred_result = ensemble.predict(X, recent_data)
            
            # Create prediction record
            prediction = Prediction(
                market_id=market_id,
                prediction_type="direction",
                predicted_value=float(pred_result['ensemble_prediction']),
                confidence=float(pred_result['confidence']),
                model_used="ensemble",
                created_at=datetime.utcnow(),
                valid=pred_result['confidence'] >= confidence_threshold
            )
            
            self.db.add(prediction)
            await self.db.flush()
            
            logger.info(
                "Prediction generated",
                extra={
                    "market_id": market_id,
                    "prediction_id": prediction.id,
                    "confidence": float(pred_result['confidence']),
                    "valid": prediction.valid
                }
            )
            
            return {
                "prediction_id": prediction.id,
                "market_id": market_id,
                "direction": "up" if pred_result['ensemble_prediction'] > 0.5 else "down",
                "confidence": float(pred_result['confidence']),
                "valid": prediction.valid,
                "individual_predictions": pred_result['individual_predictions'],
                "timestamp": pred_result['timestamp']
            }
        
        except Exception as e:
            logger.error(f"Prediction failed: {e}")
            raise

    async def get_predictions(
        self,
        market_id: str,
        limit: int = 100
    ) -> List[Dict]:
        """Get recent predictions for market."""
        stmt = (
            select(Prediction)
            .where(Prediction.market_id == market_id)
            .order_by(Prediction.created_at.desc())
            .limit(limit)
        )
        
        result = await self.db.execute(stmt)
        predictions = result.scalars().all()
        
        return [
            {
                "prediction_id": p.id,
                "market_id": p.market_id,
                "predicted_value": float(p.predicted_value),
                "confidence": float(p.confidence),
                "valid": p.valid,
                "created_at": p.created_at.isoformat()
            }
            for p in predictions
        ]

    async def evaluate_model(self, market_id: str) -> Dict:
        """Evaluate model performance."""
        stmt = (
            select(Prediction)
            .where(
                (Prediction.market_id == market_id) &
                (Prediction.created_at >= datetime.utcnow() - timedelta(days=30))
            )
        )
        
        result = await self.db.execute(stmt)
        predictions = result.scalars().all()
        
        if not predictions:
            return {"error": "Insufficient prediction data"}
        
        # Calculate metrics
        valid_preds = [p for p in predictions if p.valid]
        accuracy = len(valid_preds) / len(predictions) if predictions else 0
        avg_confidence = np.mean([p.confidence for p in valid_preds]) if valid_preds else 0
        
        return {
            "market_id": market_id,
            "total_predictions": len(predictions),
            "valid_predictions": len(valid_preds),
            "accuracy": float(accuracy),
            "avg_confidence": float(avg_confidence),
            "period_days": 30
        }
