"""
Endpoints de análise avançada de risco.
Fornece análise de correlação, concentração, tail risk, Greeks e stress testing.
"""

import numpy as np
import pandas as pd
from typing import Dict, List, Optional
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.auth.security import get_current_user
from app.db import User
from app.dependencies import get_db
from app.monitoring.logger import get_logger
from app.risk.advanced_analytics import AdvancedRiskAnalyzer
from app.risk.risk_calculator import RiskCalculator, PortfolioRiskAnalyzer
from app.schemas.risk_portfolio_schemas import (
    AdvancedRiskDashboardResponse,
    ConcentrationAnalysisRequest,
    ConcentrationRiskResponse,
    RiskDecompositionRequest,
    RiskDecompositionResponse,
    StressTestRequest,
    TailRiskAnalysisRequest,
    TailRiskResponse,
)

logger = get_logger(__name__)
router = APIRouter(prefix="/risk/advanced", tags=["advanced_risk"])


# Simulação de dados históricos para testes
def _generate_mock_sensor_data(num_sensors: int = 5, num_periods: int = 252) -> Dict[str, np.ndarray]:
    """
    Gera dados simulados de sensores de temperatura para teste.
    
    Args:
        num_sensors: Número de sensores
        num_periods: Número de períodos históricos
    
    Returns:
        Dicionário com série temporal de cada sensor
    """
    np.random.seed(42)
    sensor_data = {}
    
    for i in range(num_sensors):
        # Gera série com trend e sazonalidade
        base_temp = 20 + 5 * np.sin(np.arange(num_periods) * 2 * np.pi / 30)
        noise = np.random.normal(0, 0.5, num_periods)
        sensor_data[f"sensor_{i+1}"] = base_temp + noise + i
    
    return sensor_data


def _generate_mock_positions(num_sensors: int = 5) -> tuple:
    """
    Gera posições simuladas e temperaturas atuais.
    
    Args:
        num_sensors: Número de sensores
    
    Returns:
        Tupla com (positions dict, current_temperatures dict, total_value)
    """
    np.random.seed(42)
    positions = {}
    current_temps = {}
    total_value = 0
    
    for i in range(num_sensors):
        sensor_id = f"sensor_{i+1}"
        quantity = np.random.randint(10, 100)
        price = np.random.uniform(50, 200)
        value = quantity * price
        
        positions[sensor_id] = {
            "quantity": quantity,
            "price": float(price),
            "value": float(value)
        }
        
        current_temps[sensor_id] = float(20 + np.random.uniform(-5, 5))
        total_value += value
    
    return positions, current_temps, total_value


@router.get(
    "/concentration",
    response_model=ConcentrationRiskResponse,
    summary="Análise de Concentração",
    description="Analisa risco de concentração do portfólio"
)
async def analyze_concentration(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Analisa risco de concentração do portfólio de sensores.
    
    Retorna:
    - Índice de Herfindahl (HHI)
    - Peso máximo de um ativo
    - Concentração do top 3
    - Nível de concentração (baixa/moderada/alta)
    """
    try:
        # Gera dados simulados para teste
        positions, _, total_value = _generate_mock_positions(num_sensors=5)
        
        analyzer = AdvancedRiskAnalyzer()
        concentration = analyzer.analyze_concentration_risk(positions, total_value)
        
        return ConcentrationRiskResponse(**concentration)
    
    except Exception as e:
        logger.error(f"Erro na análise de concentração: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao analisar concentração"
        )


@router.get(
    "/tail-risk",
    response_model=TailRiskResponse,
    summary="Análise de Tail Risk",
    description="Calcula risco de eventos extremos (tail risk)"
)
async def analyze_tail_risk(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    methods: Optional[str] = Query(
        "cornish_fisher,extreme_value,copula",
        description="Métodos separados por vírgula"
    ),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Calcula métricas de tail risk usando múltiplos métodos:
    - Cornish-Fisher VaR
    - Teoria de Valores Extremos
    - Cópula Gaussiana
    """
    try:
        # Gera dados simulados
        sensor_data = _generate_mock_sensor_data(num_sensors=5)
        returns_list = [np.diff(data) / data[:-1] for data in sensor_data.values()]
        returns = np.concatenate(returns_list)
        
        methods_list = [m.strip() for m in methods.split(",")]
        
        analyzer = AdvancedRiskAnalyzer()
        tail_metrics = analyzer.calculate_tail_risk_metrics(returns, 10000, methods_list)
        
        return TailRiskResponse(**tail_metrics)
    
    except Exception as e:
        logger.error(f"Erro na análise de tail risk: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao analisar tail risk"
        )


@router.get(
    "/correlation-matrix",
    summary="Matriz de Correlação",
    description="Calcula correlação entre sensores"
)
async def get_correlation_matrix(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retorna matriz de correlação entre sensores de temperatura.
    
    Valores próximos a 1.0 indicam alta correlação (movem juntos).
    Valores próximos a -1.0 indicam correlação negativa (movem inversamente).
    """
    try:
        sensor_data = _generate_mock_sensor_data(num_sensors=5)
        
        analyzer = AdvancedRiskAnalyzer()
        correlation, sensor_ids = analyzer.calculate_correlation_matrix(sensor_data)
        
        return {
            "correlation_matrix": correlation.tolist(),
            "sensor_ids": sensor_ids,
            "max_correlation": float(np.max(correlation[np.triu_indices_from(correlation, k=1)])),
            "min_correlation": float(np.min(correlation[np.triu_indices_from(correlation, k=1)])),
            "average_correlation": float(np.mean(correlation[np.triu_indices_from(correlation, k=1)])),
            "timestamp": datetime.utcnow().isoformat()
        }
    
    except Exception as e:
        logger.error(f"Erro ao calcular correlação: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao calcular correlação"
        )


@router.get(
    "/risk-decomposition",
    response_model=RiskDecompositionResponse,
    summary="Decomposição de Risco",
    description="Decompõe fontes de risco do portfólio"
)
async def decompose_risk(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Decompõe risco do portfólio em:
    - Volatilidade por sensor
    - Contribuições marginais
    - Contribuições incrementais
    """
    try:
        sensor_data = _generate_mock_sensor_data(num_sensors=5)
        positions, _, total_value = _generate_mock_positions(num_sensors=5)
        
        returns_list = [np.diff(data) / data[:-1] for data in sensor_data.values()]
        returns = np.concatenate(returns_list)
        
        analyzer = AdvancedRiskAnalyzer()
        correlation, sensor_ids = analyzer.calculate_correlation_matrix(sensor_data)
        
        decomposition = analyzer.decompose_risk_sources(
            positions, correlation, sensor_ids, returns, total_value
        )
        
        return RiskDecompositionResponse(**decomposition)
    
    except Exception as e:
        logger.error(f"Erro na decomposição de risco: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao decompor risco"
        )


@router.get(
    "/temperature-greeks",
    summary="Greeks de Temperatura",
    description="Calcula Greeks (delta, gamma, theta, vega) para sensores"
)
async def get_temperature_greeks(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Calcula "Greeks" para sensores de temperatura (análogo a opções):
    - Delta: sensibilidade à temperatura
    - Gamma: mudança no delta (curvatura)
    - Theta: decaimento no tempo
    - Vega: sensibilidade à volatilidade
    """
    try:
        positions, current_temps, _ = _generate_mock_positions(num_sensors=5)
        
        analyzer = AdvancedRiskAnalyzer()
        greeks = analyzer.calculate_temperature_greeks(positions, current_temps)
        
        return {
            "greeks": greeks,
            "timestamp": datetime.utcnow().isoformat(),
            "description": "Greeks para sensores de temperatura"
        }
    
    except Exception as e:
        logger.error(f"Erro ao calcular Greeks: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao calcular Greeks"
        )


@router.get(
    "/stress-scenarios",
    summary="Cenários de Estresse",
    description="Calcula impacto de cenários de estresse"
)
async def get_stress_scenarios(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Calcula impacto de cenários de estresse de temperatura:
    - Aumento súbito (+5°C)
    - Queda súbita (-5°C)
    - Falha de sensor
    - Volatilidade extrema
    """
    try:
        positions, current_temps, _ = _generate_mock_positions(num_sensors=5)
        sensor_data = _generate_mock_sensor_data(num_sensors=5)
        
        analyzer = AdvancedRiskAnalyzer()
        correlation, sensor_ids = analyzer.calculate_correlation_matrix(sensor_data)
        
        scenarios = analyzer.calculate_stress_scenarios(
            positions, current_temps, correlation, sensor_ids
        )
        
        return {
            "scenarios": scenarios,
            "timestamp": datetime.utcnow().isoformat(),
            "portfolio_id": portfolio_id
        }
    
    except Exception as e:
        logger.error(f"Erro ao calcular cenários: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao calcular cenários"
        )


@router.get(
    "/factor-analysis",
    summary="Análise Fatorial",
    description="Identifica drivers principais de risco"
)
async def get_factor_analysis(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    n_factors: int = Query(3, ge=1, le=10, description="Número de fatores a extrair"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Análise fatorial para identificar drivers principais de risco.
    
    Retorna:
    - Autovalores e variância explicada
    - Factor loadings (peso de cada sensor em cada fator)
    - Variância acumulada
    """
    try:
        sensor_data = _generate_mock_sensor_data(num_sensors=5)
        
        # Converte para DataFrame
        df = pd.DataFrame(sensor_data)
        returns_df = df.pct_change().dropna()
        
        analyzer = AdvancedRiskAnalyzer()
        factor_analysis = analyzer.factor_analysis(returns_df, n_factors=min(n_factors, len(returns_df)))
        
        return factor_analysis
    
    except Exception as e:
        logger.error(f"Erro na análise fatorial: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha na análise fatorial"
        )


@router.get(
    "/comprehensive-dashboard",
    response_model=AdvancedRiskDashboardResponse,
    summary="Dashboard Completo de Risco",
    description="Retorna todas as métricas de análise avançada"
)
async def get_comprehensive_dashboard(
    portfolio_id: Optional[int] = Query(None, description="ID do portfólio"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retorna dashboard completo com todas as métricas de análise avançada:
    - Análise de concentração
    - Tail risk
    - Decomposição de risco
    - Greeks de temperatura
    - Cenários de estresse
    - Matriz de correlação
    """
    try:
        logger.info(
            "Gerando dashboard completo de risco",
            extra={"user_id": current_user.id, "portfolio_id": portfolio_id}
        )
        
        sensor_data = _generate_mock_sensor_data(num_sensors=5)
        positions, current_temps, total_value = _generate_mock_positions(num_sensors=5)
        
        returns_list = [np.diff(data) / data[:-1] for data in sensor_data.values()]
        returns = np.concatenate(returns_list)
        
        analyzer = AdvancedRiskAnalyzer()
        correlation, sensor_ids = analyzer.calculate_correlation_matrix(sensor_data)
        
        dashboard = analyzer.generate_risk_dashboard_metrics(
            positions, correlation, sensor_ids, returns, total_value, current_temps
        )
        
        return AdvancedRiskDashboardResponse(**dashboard)
    
    except Exception as e:
        logger.error(f"Erro ao gerar dashboard: {e}", extra={"user_id": current_user.id})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao gerar dashboard de risco"
        )
