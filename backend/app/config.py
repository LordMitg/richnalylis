"""
Configuration management for AuraQuant backend.
Uses Pydantic Settings for environment variable loading and validation.
"""

import os
from functools import lru_cache
from typing import Dict, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Application
    app_env: str = os.getenv("APP_ENV", "development")
    app_debug: bool = os.getenv("APP_DEBUG", "false").lower() == "true"
    app_title: str = "AuraQuant Backend"
    app_version: str = "1.0.0"
    app_api_v1_prefix: str = "/api/v1"

    # Server
    host: str = os.getenv("HOST", "0.0.0.0")
    port: int = int(os.getenv("PORT", 8000))
    workers: int = int(os.getenv("WORKERS", 4))

    # Database
    database_url: str = os.getenv(
        "DATABASE_URL",
        "postgresql://auraquant:auraquant@localhost:5432/auraquant"
    )
    database_echo: bool = os.getenv("DATABASE_ECHO", "false").lower() == "true"
    database_pool_size: int = int(os.getenv("DATABASE_POOL_SIZE", 20))
    database_max_overflow: int = int(os.getenv("DATABASE_MAX_OVERFLOW", 10))

    # Redis
    redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379")
    redis_password: Optional[str] = os.getenv("REDIS_PASSWORD")
    redis_db: int = int(os.getenv("REDIS_DB", 0))
    cache_ttl: int = int(os.getenv("CACHE_TTL", 3600))

    # JWT & Security
    secret_key: str = os.getenv(
        "SECRET_KEY",
        "change-me-in-production-use-openssl-rand-hex-32"
    )
    algorithm: str = "HS256"
    access_token_expire_minutes: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 15)
    )
    refresh_token_expire_days: int = int(
        os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", 7)
    )

    # Rate Limiting
    rate_limit_enabled: bool = os.getenv(
        "RATE_LIMIT_ENABLED", "true"
    ).lower() == "true"
    rate_limit_requests: int = int(os.getenv("RATE_LIMIT_REQUESTS", 5))
    rate_limit_window_seconds: int = int(
        os.getenv("RATE_LIMIT_WINDOW_SECONDS", 3600)
    )

    # Polymarket Integration
    polymarket_base_url: str = "https://clob.polymarket.com"
    polymarket_api_key: Optional[str] = os.getenv("POLYMARKET_API_KEY")
    polymarket_secret_key: Optional[str] = os.getenv("POLYMARKET_SECRET_KEY")

    # External Data Providers
    market_data_api_key: Optional[str] = os.getenv("MARKET_DATA_API_KEY")

    # ML Models
    model_update_interval: int = int(os.getenv("MODEL_UPDATE_INTERVAL", 3600))
    ensemble_voting_weights: Dict[str, float] = {
        "xgboost": 0.30,
        "prophet": 0.25,
        "sklearn": 0.25,
        "pytorch": 0.20
    }
    # Default relativo: "/app/models" so existe dentro do container Docker e
    # no Windows viraria C:\app\models. O docker-compose/Dockerfile continuam
    # sobrescrevendo via MODEL_CACHE_DIR.
    model_cache_dir: str = os.getenv("MODEL_CACHE_DIR", "models")

    # Monitoring & Logging
    log_level: str = os.getenv("LOG_LEVEL", "INFO")
    log_format: str = os.getenv("LOG_FORMAT", "json")
    sentry_dsn: Optional[str] = os.getenv("SENTRY_DSN")

    # Prometheus
    prometheus_metrics_enabled: bool = os.getenv(
        "PROMETHEUS_METRICS_ENABLED", "true"
    ).lower() == "true"
    prometheus_push_interval: int = int(
        os.getenv("PROMETHEUS_PUSH_INTERVAL", 60)
    )

    # Celery
    celery_broker_url: str = os.getenv(
        "CELERY_BROKER_URL", "redis://localhost:6379/1"
    )
    celery_result_backend: str = os.getenv(
        "CELERY_RESULT_BACKEND", "redis://localhost:6379/2"
    )

    # CORS
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://localhost:8080",
        "http://localhost:5173",
    ]
    cors_allow_credentials: bool = True
    cors_allow_methods: list[str] = ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"]
    cors_allow_headers: list[str] = ["*"]

    # Testing
    testing: bool = os.getenv("TESTING", "false").lower() == "true"
    test_database_url: str = os.getenv(
        "TEST_DATABASE_URL",
        "postgresql://auraquant:auraquant@localhost:5432/auraquant_test"
    )

    # No pydantic-settings v2 a configuracao vive em `model_config`.
    #
    # - extra="ignore": impede que uma chave a mais no .env (ex.: uma variavel
    #   de infraestrutura do docker-compose) derrube a aplicacao no boot com
    #   ValidationError. Esse era o comportamento padrao "forbid".
    # - protected_namespaces=(): os campos `model_update_interval` e
    #   `model_cache_dir` colidem com o namespace reservado `model_` do
    #   pydantic e geravam UserWarning a cada import.
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        protected_namespaces=(),
    )


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()
