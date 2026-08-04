"""Portfolio management endpoints."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user
from app.db import User
from app.dependencies import get_db
from app.exceptions import PortfolioError, ValidationError
from app.monitoring.logger import get_logger
from app.portfolio.portfolio_manager import PortfolioManager
from app.risk.risk_calculator import RiskCalculator
from app.schemas.risk_portfolio_schemas import (
    PortfolioAllocationListResponse,
    PortfolioCreateRequest,
    PortfolioListResponse,
    PortfolioMetricsResponse,
    PortfolioResponse,
    RebalanceRequest,
    RebalanceResponse,
    RiskMetricsResponse,
    StressTestResponse,
)

logger = get_logger(__name__)
router = APIRouter(prefix="/portfolio", tags=["portfolio"])


@router.post("/create", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
async def create_portfolio(
    request: PortfolioCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create new portfolio."""
    
    try:
        pm = PortfolioManager(db)
        portfolio = await pm.create_portfolio(
            user_id=current_user.id,
            name=request.name,
            initial_capital=request.initial_capital,
            target_allocation=request.target_allocation
        )
        
        await db.commit()
        
        return PortfolioResponse.from_orm(portfolio)
    
    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        await db.rollback()
        logger.error(f"Portfolio creation error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create portfolio"
        )


@router.get("/list", response_model=PortfolioListResponse)
async def list_portfolios(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """List user's portfolios."""
    
    try:
        from sqlalchemy import select
        from app.db.models import Portfolio
        
        stmt = select(Portfolio).where(Portfolio.user_id == current_user.id)
        result = await db.execute(stmt)
        portfolios = result.scalars().all()
        
        return PortfolioListResponse(
            portfolios=[PortfolioResponse.from_orm(p) for p in portfolios],
            total=len(portfolios)
        )
    
    except Exception as e:
        logger.error(f"List portfolios error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve portfolios"
        )


@router.post("/rebalance", response_model=RebalanceResponse)
async def rebalance_portfolio(
    portfolio_id: int,
    request: RebalanceRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Rebalance portfolio to new allocation."""
    
    try:
        pm = PortfolioManager(db)
        result = await pm.rebalance_portfolio(portfolio_id, request.new_allocation)
        
        await db.commit()
        
        return RebalanceResponse(
            action_id=result.get("action_id"),
            trades=result.get("trades", {}),
            completed=bool(result.get("trades")),
            timestamp=datetime.utcnow()
        )
    
    except PortfolioError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Portfolio not found"
        )
    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        await db.rollback()
        logger.error(f"Rebalance error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to rebalance portfolio"
        )


@router.get("/{portfolio_id}/performance", response_model=PortfolioMetricsResponse)
async def get_performance(
    portfolio_id: int,
    days: int = 30,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get portfolio performance metrics."""
    
    try:
        pm = PortfolioManager(db)
        metrics = await pm.get_portfolio_performance(portfolio_id, days)
        
        if "error" in metrics:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=metrics["error"]
            )
        
        return PortfolioMetricsResponse(**metrics)
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Get performance error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve performance metrics"
        )


@router.post("/{portfolio_id}/risk-metrics", response_model=RiskMetricsResponse)
async def calculate_risk_metrics(
    portfolio_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Calculate comprehensive risk metrics."""
    
    try:
        # In real implementation, fetch portfolio returns from DB
        import numpy as np
        
        # Mock returns for demonstration
        returns = np.random.normal(0.001, 0.02, 252)
        
        calculator = RiskCalculator()
        metrics = calculator.calculate_risk_metrics(returns, 100000)
        
        return RiskMetricsResponse(**metrics)
    
    except Exception as e:
        logger.error(f"Risk metrics error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to calculate risk metrics"
        )


@router.post("/{portfolio_id}/stress-test", response_model=List[StressTestResponse])
async def stress_test(
    portfolio_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Run stress test scenarios."""
    
    try:
        import numpy as np
        
        # Mock returns
        returns = np.random.normal(0.001, 0.02, 252)
        
        scenarios = {
            "market_crash_10pct": -0.10,
            "market_crash_20pct": -0.20,
            "market_recovery_10pct": 0.10,
            "volatility_spike_2x": 0.0  # Will be applied to volatility
        }
        
        calculator = RiskCalculator()
        results = calculator.stress_test(returns, scenarios, 100000)
        
        return [
            StressTestResponse(
                scenario_name=name,
                shock_percentage=shock,
                estimated_loss=loss
            )
            for name, loss in results.items()
        ]
    
    except Exception as e:
        logger.error(f"Stress test error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to run stress test"
        )


from datetime import datetime
