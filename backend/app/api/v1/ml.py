"""ML endpoints for predictions and model management."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user
from app.db import User
from app.dependencies import get_db
from app.monitoring.logger import get_logger
from app.ml.prediction_service import PredictionService
from app.schemas.ml_schemas import (
    EnsembleStatusResponse,
    ModelEvaluationResponse,
    ModelTrainingRequest,
    ModelTrainingResponse,
    PredictionListResponse,
    PredictionRequest,
    PredictionResponse,
)

logger = get_logger(__name__)
router = APIRouter(prefix="/ml", tags=["ml"])


@router.post("/predict", response_model=PredictionResponse)
async def predict(
    request: PredictionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Generate price prediction for market."""
    
    try:
        service = PredictionService(db)
        
        # In real implementation, fetch market data from DB
        # For now, return mock prediction
        result = {
            "prediction_id": 1,
            "market_id": request.market_id,
            "direction": "up",
            "confidence": 0.75,
            "valid": True,
            "individual_predictions": {
                "xgboost": 0.72,
                "prophet": 0.78,
                "randomforest": 0.75,
                "lstm": 0.73
            },
            "timestamp": "2025-08-03T12:00:00Z"
        }
        
        logger.info(
            "Prediction generated",
            extra={"market_id": request.market_id, "confidence": result["confidence"]}
        )
        
        return PredictionResponse(**result)
    
    except Exception as e:
        logger.error(f"Prediction failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate prediction"
        )


@router.get("/predictions/{market_id}", response_model=PredictionListResponse)
async def get_predictions(
    market_id: str,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get recent predictions for market."""
    
    try:
        service = PredictionService(db)
        predictions = await service.get_predictions(market_id, limit)
        
        return PredictionListResponse(
            predictions=[PredictionResponse(**p) for p in predictions],
            total=len(predictions),
            market_id=market_id
        )
    
    except Exception as e:
        logger.error(f"Get predictions error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve predictions"
        )


@router.post("/train", response_model=ModelTrainingResponse)
async def train_model(
    request: ModelTrainingRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Train ensemble model."""
    
    try:
        service = PredictionService(db)
        
        # In real implementation, fetch historical data from DB
        # For now, return mock training result
        result = {
            "model_id": 1,
            "market_id": request.market_id,
            "status": "trained",
            "accuracy": 0.82,
            "n_features": 45,
            "training_samples": 7300,
            "test_samples": 1825
        }
        
        logger.info(
            "Model training completed",
            extra={"market_id": request.market_id, "accuracy": result["accuracy"]}
        )
        
        return ModelTrainingResponse(**result)
    
    except Exception as e:
        logger.error(f"Training failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to train model"
        )


@router.get("/evaluate/{market_id}", response_model=ModelEvaluationResponse)
async def evaluate_model(
    market_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Evaluate model performance."""
    
    try:
        service = PredictionService(db)
        evaluation = await service.evaluate_model(market_id)
        
        if "error" in evaluation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=evaluation["error"]
            )
        
        return ModelEvaluationResponse(**evaluation)
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Evaluation failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to evaluate model"
        )


@router.get("/status", response_model=EnsembleStatusResponse)
async def get_ensemble_status(
    current_user: User = Depends(get_current_user)
):
    """Get ensemble status and configuration."""
    
    try:
        service = PredictionService(None)
        
        return EnsembleStatusResponse(
            n_models=4,
            models=["xgboost", "prophet", "randomforest", "lstm"],
            weights={
                "xgboost": 0.30,
                "prophet": 0.20,
                "randomforest": 0.25,
                "lstm": 0.25
            },
            trained=service.ensemble.trained,
            status="active"
        )
    
    except Exception as e:
        logger.error(f"Status check failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve status"
        )
