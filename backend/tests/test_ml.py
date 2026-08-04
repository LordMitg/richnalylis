"""Tests for ML module."""

import pytest
import numpy as np
import pandas as pd


class TestFeatureEngineer:
    """Test feature engineering."""

    def test_generate_features(self):
        """Test feature generation."""
        from app.ml.feature_engineering import FeatureEngineer
        
        engineer = FeatureEngineer()
        
        # Create mock data
        dates = pd.date_range(end='2023-01-01', periods=100)
        df = pd.DataFrame({
            'close': np.random.normal(50, 1, 100),
            'open': np.random.normal(50, 1, 100),
            'high': np.random.normal(52, 1, 100),
            'low': np.random.normal(48, 1, 100),
            'volume': np.random.randint(1000000, 5000000, 100)
        }, index=dates)
        
        features, feature_names = engineer.generate_features(df)
        
        # Check features generated
        assert features is not None
        assert len(feature_names) > 0
        assert not features.isnull().all().any()

    def test_train_test_split(self):
        """Test train-test split."""
        from app.ml.feature_engineering import FeatureEngineer
        
        engineer = FeatureEngineer()
        
        X = np.random.rand(100, 10)
        y = np.random.rand(100)
        
        X_train, X_test, y_train, y_test = engineer.create_train_test_split(X, y, train_size=0.8)
        
        assert len(X_train) == 80
        assert len(X_test) == 20
        assert len(y_train) == 80
        assert len(y_test) == 20


class TestMLEnsemble:
    """Test ML ensemble."""

    def test_ensemble_initialization(self):
        """Test ensemble initialization."""
        from app.ml.ensemble import MLEnsemble
        
        ensemble = MLEnsemble()
        
        assert not ensemble.trained
        assert len(ensemble.model_weights) == 4


class TestPredictionService:
    """Test prediction service."""

    @pytest.mark.asyncio
    async def test_predict(self, db_session):
        """Test prediction generation."""
        from app.ml.prediction_service import PredictionService
        
        service = PredictionService(db_session)
        
        # Mock data
        dates = pd.date_range(end='2023-01-01', periods=100)
        df = pd.DataFrame({
            'close': np.cumsum(np.random.normal(0.001, 0.02, 100)) + 50
        }, index=dates)
        
        # Would need trained ensemble
        # Just test it initializes correctly
        assert service.ensemble is not None
