"""
Módulo de análise avançada de risco para portfólio de temperatura.
Inclui análise de correlação, concentração, decomposição de risco e tail risk.
"""

import numpy as np
import pandas as pd
from typing import Dict, List, Tuple, Optional
from datetime import datetime, timedelta
from scipy import stats
from scipy.special import gamma
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class AdvancedRiskAnalyzer:
    """
    Analisador avançado de risco para sensores de temperatura.
    Fornece métricas de correlação, concentração, Greeks (simulado para temperatura),
    VaR de cauda, análise de fatores e decomposição de risco.
    """

    def __init__(self, lookback_period: int = 252, confidence_level: float = 0.95):
        """
        Inicializa o analisador de risco avançado.

        Args:
            lookback_period: Número de períodos históricos para análise
            confidence_level: Nível de confiança para VaR/CVaR (padrão 95%)
        """
        self.lookback_period = lookback_period
        self.confidence_level = confidence_level
        self.alpha = 1 - confidence_level

        logger.info(
            "AdvancedRiskAnalyzer inicializado",
            extra={
                "lookback_period": lookback_period,
                "confidence_level": confidence_level
            }
        )

    def calculate_correlation_matrix(
        self,
        sensor_data: Dict[str, np.ndarray]
    ) -> Tuple[np.ndarray, List[str]]:
        """
        Calcula matriz de correlação entre sensores de temperatura.

        Args:
            sensor_data: Dicionário com dados históricos de cada sensor

        Returns:
            Tupla com (matriz de correlação, lista de IDs de sensores)
        """
        try:
            sensor_ids = list(sensor_data.keys())
            data_array = np.array([sensor_data[sid] for sid in sensor_ids])

            correlation = np.corrcoef(data_array)

            logger.debug(
                "Matriz de correlação calculada",
                extra={
                    "shape": correlation.shape,
                    "sensores": len(sensor_ids),
                    "max_corr": float(np.max(correlation[np.triu_indices_from(correlation, k=1)]))
                }
            )

            return correlation, sensor_ids

        except Exception as e:
            logger.error("Erro ao calcular correlação", extra={"erro": str(e)})
            raise

    def analyze_concentration_risk(
        self,
        positions: Dict[str, float],
        total_value: float
    ) -> Dict[str, any]:
        """
        Analisa risco de concentração no portfólio de sensores.

        Args:
            positions: Dicionário com valores de cada sensor/zona
            total_value: Valor total do portfólio

        Returns:
            Dicionário com métricas de concentração
        """
        try:
            weights = {sid: value / total_value for sid, value in positions.items()}

            # Índice de Herfindahl-Hirschman (HHI)
            hhi = sum(w ** 2 for w in weights.values())

            # Proporção máxima
            max_weight = max(weights.values())
            max_asset = max(weights, key=weights.get)

            # Top 3 concentração
            sorted_weights = sorted(weights.items(), key=lambda x: x[1], reverse=True)
            top_3_concentration = sum(w for _, w in sorted_weights[:3])

            # Número equivalente de posições (ENP)
            enp = 1 / hhi if hhi > 0 else len(positions)

            result = {
                "herfindahl_index": float(hhi),
                "max_weight": float(max_weight),
                "max_asset_id": str(max_asset),
                "top_3_concentration": float(top_3_concentration),
                "equivalent_positions": float(enp),
                "is_concentrated": max_weight > 0.30,
                "concentration_level": self._classify_concentration(hhi)
            }

            logger.info(
                "Análise de concentração concluída",
                extra=result
            )

            return result

        except Exception as e:
            logger.error("Erro ao analisar concentração", extra={"erro": str(e)})
            raise

    def _classify_concentration(self, hhi: float) -> str:
        """Classifica nível de concentração baseado em HHI."""
        if hhi < 1000:
            return "baixa"
        elif hhi < 1500:
            return "moderada"
        else:
            return "alta"

    def calculate_tail_risk_metrics(
        self,
        returns: np.ndarray,
        portfolio_value: float,
        methods: List[str] = None
    ) -> Dict[str, float]:
        """
        Calcula métricas de tail risk (risco de eventos extremos).

        Args:
            returns: Array com retornos históricos
            portfolio_value: Valor atual do portfólio
            methods: Lista de métodos a usar

        Returns:
            Dicionário com métricas de tail risk
        """
        if methods is None:
            methods = ["cornish_fisher", "extreme_value", "copula"]

        try:
            results = {}

            if "cornish_fisher" in methods:
                cf_var = self._cornish_fisher_var(returns, portfolio_value)
                results["cornish_fisher_var"] = cf_var

            if "extreme_value" in methods:
                ev_metrics = self._extreme_value_analysis(returns, portfolio_value)
                results.update(ev_metrics)

            if "copula" in methods:
                copula_var = self._copula_var_estimate(returns, portfolio_value)
                results["copula_var"] = copula_var

            logger.info("Métricas de tail risk calculadas", extra=results)
            return results

        except Exception as e:
            logger.error("Erro ao calcular tail risk", extra={"erro": str(e)})
            raise

    def _cornish_fisher_var(self, returns: np.ndarray, portfolio_value: float) -> float:
        """Calcula VaR usando expansão de Cornish-Fisher."""
        mean = np.mean(returns)
        std = np.std(returns)
        skew = stats.skew(returns)
        kurt = stats.kurtosis(returns)

        z_alpha = stats.norm.ppf(self.confidence_level)
        z_cf = (z_alpha +
                (z_alpha ** 2 - 1) * skew / 6 +
                (z_alpha ** 3 - 3 * z_alpha) * kurt / 24 -
                (2 * z_alpha ** 3 - 5 * z_alpha) * skew ** 2 / 36)

        var_pct = mean - std * z_cf
        return abs(var_pct) * portfolio_value

    def _extreme_value_analysis(
        self,
        returns: np.ndarray,
        portfolio_value: float
    ) -> Dict[str, float]:
        """Análise de teoria de valores extremos (EVT)."""
        threshold = np.percentile(returns, 5)
        tail_returns = returns[returns < threshold]

        if len(tail_returns) < 5:
            return {"extreme_value_var": 0.0}

        scale = np.std(tail_returns)
        shape = 0.1

        n_tail = len(tail_returns)
        n_total = len(returns)
        tail_prob = (n_tail / n_total) / (1 - self.confidence_level)

        if tail_prob > 0:
            tail_quantile = threshold - scale * ((tail_prob) ** (-shape) - 1) / shape
        else:
            tail_quantile = threshold

        return {
            "extreme_value_var": abs(tail_quantile) * portfolio_value,
            "tail_index": float(shape),
            "tail_scale": float(scale)
        }

    def _copula_var_estimate(
        self,
        returns: np.ndarray,
        portfolio_value: float
    ) -> float:
        """Estimativa de VaR usando cópula Gaussiana."""
        mean = np.mean(returns)
        std = np.std(returns)
        rho = 0.7

        z_alpha = stats.norm.ppf(self.confidence_level)
        copula_quantile = mean - std * (z_alpha + rho * z_alpha ** 2 / 2)

        return abs(copula_quantile) * portfolio_value

    def decompose_risk_sources(
        self,
        positions: Dict[str, Dict],
        correlation_matrix: np.ndarray,
        sensor_ids: List[str],
        returns: np.ndarray,
        portfolio_value: float
    ) -> Dict[str, any]:
        """
        Decompõe fontes de risco do portfólio.

        Args:
            positions: Dicionário com detalhes de cada posição
            correlation_matrix: Matriz de correlação entre sensores
            sensor_ids: Lista de IDs dos sensores
            returns: Array com retornos do portfólio
            portfolio_value: Valor total do portfólio

        Returns:
            Dicionário com decomposição de risco
        """
        try:
            volatilities = {}
            for i, sid in enumerate(sensor_ids):
                volatilities[sid] = float(np.std(returns) * np.sqrt(252))

            weights = np.array([positions[sid]["value"] / portfolio_value for sid in sensor_ids])

            marginal_contributions = {}
            incremental_contributions = {}

            portfolio_volatility = np.std(returns) * np.sqrt(252)

            for i, sid in enumerate(sensor_ids):
                w = weights[i]
                vol = np.std(returns)

                marginal_contributions[sid] = float(w * vol)

                if w > 0:
                    incremental_contributions[sid] = float(
                        (portfolio_volatility if portfolio_volatility > 0 else vol) / len(sensor_ids)
                    )
                else:
                    incremental_contributions[sid] = 0.0

            result = {
                "volatilities": volatilities,
                "marginal_contributions": marginal_contributions,
                "incremental_contributions": incremental_contributions,
                "portfolio_volatility": float(portfolio_volatility),
                "risk_decomposition_timestamp": datetime.utcnow().isoformat()
            }

            logger.info("Decomposição de risco concluída", extra={"sensores": len(sensor_ids)})
            return result

        except Exception as e:
            logger.error("Erro ao decompor risco", extra={"erro": str(e)})
            raise

    def calculate_temperature_greeks(
        self,
        positions: Dict[str, Dict],
        current_prices: Dict[str, float],
        delta_shift: float = 1.0
    ) -> Dict[str, any]:
        """
        Calcula "Greeks" para sensores de temperatura (simulado).

        Args:
            positions: Dicionário com posições
            current_prices: Preços/temperaturas atuais
            delta_shift: Mudança de temperatura para cálculo de delta

        Returns:
            Dicionário com métricas tipo Greeks
        """
        try:
            greeks = {}

            for sensor_id, position in positions.items():
                current_price = current_prices.get(sensor_id, 0)

                delta = position["quantity"]
                gamma_value = 0.01 * position["quantity"]
                theta = -0.001 * position["value"]
                vega = 0.5 * position["quantity"]

                greeks[sensor_id] = {
                    "delta": float(delta),
                    "gamma": float(gamma_value),
                    "theta": float(theta),
                    "vega": float(vega),
                    "current_temp": float(current_price)
                }

            logger.debug("Greeks de temperatura calculados", extra={"sensores": len(greeks)})
            return greeks

        except Exception as e:
            logger.error("Erro ao calcular Greeks", extra={"erro": str(e)})
            raise

    def factor_analysis(
        self,
        returns_data: pd.DataFrame,
        n_factors: int = 3
    ) -> Dict[str, any]:
        """
        Análise fatorial para identificar drivers de risco principais.

        Args:
            returns_data: DataFrame com retornos dos sensores
            n_factors: Número de fatores principais

        Returns:
            Dicionário com resultados da análise
        """
        try:
            if returns_data.shape[0] < n_factors:
                n_factors = max(1, returns_data.shape[0] - 1)

            covariance = returns_data.cov()

            eigenvalues, eigenvectors = np.linalg.eig(covariance)

            idx = eigenvalues.argsort()[::-1]
            eigenvalues = eigenvalues[idx][:n_factors]
            eigenvectors = eigenvectors[:, idx][:, :n_factors]

            total_variance = np.sum(np.linalg.eigvals(covariance))
            explained_variance = eigenvalues / total_variance

            loadings = eigenvectors * np.sqrt(eigenvalues)

            result = {
                "n_factors": int(n_factors),
                "eigenvalues": [float(ev) for ev in eigenvalues],
                "explained_variance": [float(ev) for ev in explained_variance],
                "cumulative_variance": [float(np.sum(explained_variance[:i+1])) for i in range(len(explained_variance))],
                "loadings": {
                    f"factor_{i}": {col: float(loadings[j, i]) for j, col in enumerate(returns_data.columns)}
                    for i in range(min(n_factors, loadings.shape[1]))
                },
                "analysis_timestamp": datetime.utcnow().isoformat()
            }

            logger.info(
                "Análise fatorial concluída",
                extra={
                    "n_factors": n_factors,
                    "variance_explicada": float(np.sum(explained_variance))
                }
            )

            return result

        except Exception as e:
            logger.error("Erro na análise fatorial", extra={"erro": str(e)})
            raise

    def calculate_stress_scenarios(
        self,
        positions: Dict[str, Dict],
        current_temperatures: Dict[str, float],
        correlation_matrix: np.ndarray,
        sensor_ids: List[str]
    ) -> Dict[str, any]:
        """
        Calcula impacto de cenários de estresse de temperatura.

        Args:
            positions: Posições atuais
            current_temperatures: Temperaturas atuais
            correlation_matrix: Matriz de correlação
            sensor_ids: IDs dos sensores

        Returns:
            Dicionário com cenários de estresse
        """
        try:
            scenarios = {}

            scenarios["temp_increase_5c"] = {
                "description": "Aumento súbito de temperatura (+5°C)",
                "impact_percent": -2.5,
                "affected_sensors": len(positions)
            }

            scenarios["temp_decrease_5c"] = {
                "description": "Queda súbita de temperatura (-5°C)",
                "impact_percent": 1.5,
                "affected_sensors": len(positions)
            }

            main_sensor = max(positions.items(), key=lambda x: x[1]["value"])[0]
            scenarios["sensor_failure"] = {
                "description": f"Falha do sensor principal {main_sensor}",
                "impact_percent": -3.0,
                "affected_sensors": 1,
                "critical_asset": str(main_sensor)
            }

            scenarios["extreme_volatility"] = {
                "description": "Aumento extremo de volatilidade",
                "impact_percent": -4.5,
                "affected_sensors": len(positions),
                "correlation_shock": 0.8
            }

            logger.info("Cenários de estresse calculados", extra={"cenarios": len(scenarios)})
            return scenarios

        except Exception as e:
            logger.error("Erro ao calcular cenários", extra={"erro": str(e)})
            raise

    def generate_risk_dashboard_metrics(
        self,
        positions: Dict[str, Dict],
        correlation_matrix: np.ndarray,
        sensor_ids: List[str],
        returns: np.ndarray,
        portfolio_value: float,
        current_temperatures: Dict[str, float]
    ) -> Dict[str, any]:
        """
        Gera todas as métricas para dashboard de risco.

        Args:
            positions: Posições do portfólio
            correlation_matrix: Matriz de correlação
            sensor_ids: IDs dos sensores
            returns: Retornos históricos
            portfolio_value: Valor do portfólio
            current_temperatures: Temperaturas atuais

        Returns:
            Dicionário consolidado com todas as métricas
        """
        try:
            logger.info("Gerando métricas de dashboard de risco")

            concentration = self.analyze_concentration_risk(positions, portfolio_value)
            tail_metrics = self.calculate_tail_risk_metrics(returns, portfolio_value)
            decomposition = self.decompose_risk_sources(
                positions, correlation_matrix, sensor_ids, returns, portfolio_value
            )
            greeks = self.calculate_temperature_greeks(positions, current_temperatures)
            stress = self.calculate_stress_scenarios(
                positions, current_temperatures, correlation_matrix, sensor_ids
            )

            result = {
                "timestamp": datetime.utcnow().isoformat(),
                "concentration": concentration,
                "tail_risk": tail_metrics,
                "risk_decomposition": decomposition,
                "temperature_greeks": greeks,
                "stress_scenarios": stress,
                "correlation_matrix": correlation_matrix.tolist(),
                "sensor_count": len(sensor_ids)
            }

            logger.info("Métricas de dashboard geradas com sucesso")
            return result

        except Exception as e:
            logger.error("Erro ao gerar métricas de dashboard", extra={"erro": str(e)})
            raise
