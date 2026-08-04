"""Pydantic schemas for ML endpoints."""

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class PredictionRequest(BaseModel):
    """Request to generate prediction."""
    market_id: str = Field(..., description="Market ID")
    confidence_threshold: float = Field(default=0.6, ge=0, le=1)


class PredictionResponse(BaseModel):
    """Prediction response."""
    prediction_id: int
    market_id: str
    direction: str  # "up" or "down"
    confidence: float
    valid: bool
    individual_predictions: Dict[str, float]
    timestamp: str


class PredictionListResponse(BaseModel):
    """List of predictions."""
    predictions: List[PredictionResponse]
    total: int
    market_id: str


class ModelTrainingRequest(BaseModel):
    """Request to train model."""
    market_id: str
    model_name: str = Field(default="ensemble_v1")
    training_days: int = Field(default=365, ge=30, le=3650)


class ModelTrainingResponse(BaseModel):
    """Training response."""
    model_id: int
    market_id: str
    status: str
    accuracy: float
    n_features: int
    training_samples: int
    test_samples: int


class ModelEvaluationResponse(BaseModel):
    """Model evaluation metrics."""
    market_id: str
    total_predictions: int
    valid_predictions: int
    accuracy: float
    avg_confidence: float
    period_days: int


class FeatureImportanceResponse(BaseModel):
    """Feature importance ranking."""
    feature_name: str
    importance: float
    rank: int


class EnsembleStatusResponse(BaseModel):
    """Ensemble status info."""
    n_models: int
    models: List[str]
    weights: Dict[str, float]
    trained: bool
    status: str
