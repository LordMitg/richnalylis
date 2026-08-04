"""
FastAPI application factory and main entry point.
Initializes routes, middleware, error handlers, and startup/shutdown events.
"""

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

from app.config import get_settings
from app.dependencies import shutdown_events, startup_events
from app.middleware import setup_cors_middleware, setup_error_handlers
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


def create_app() -> FastAPI:
    """
    Create and configure FastAPI application.

    Returns:
        Configured FastAPI application instance
    """
    app = FastAPI(
        title=settings.app_title,
        description="Enterprise-grade quantitative trading backend for Polymarket with ML ensemble",
        version=settings.app_version,
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/openapi.json",
    )

    # Setup middleware
    setup_cors_middleware(app)
    setup_error_handlers(app)

    # Register startup/shutdown events
    app.add_event_handler("startup", startup_events)
    app.add_event_handler("shutdown", shutdown_events)

    # Include API routes
    register_routes(app)

    # Setup OpenAPI schema
    setup_openapi(app)

    return app


def register_routes(app: FastAPI) -> None:
    """
    Register API routes from all modules.

    Args:
        app: FastAPI application instance
    """
    from fastapi import APIRouter

    from app.api.v1 import auth, backtest, health, market, ml, portfolio, trading, websocket, advanced_risk

    # Root endpoint
    @app.get("/", tags=["Info"])
    async def root():
        """Root endpoint with API information."""
        return {
            "title": settings.app_title,
            "version": settings.app_version,
            "environment": settings.app_env,
            "docs": "/api/docs",
            "redoc": "/api/redoc",
        }

    # Health check (no auth required)
    app.include_router(health.router, tags=["Health"])

    # Create v1 router
    v1_router = APIRouter(prefix=settings.app_api_v1_prefix)

    # NOTA: cada router já declara seu próprio `prefix` (ex.: APIRouter(prefix="/auth")).
    # Passar `prefix=` aqui de novo duplicava o caminho (/api/v1/auth/auth/login).
    # Por isso os includes abaixo NÃO repetem o prefixo.

    # Phase 2: Authentication routes (no rate limit on auth endpoints initially)
    v1_router.include_router(auth.router, tags=["Authentication"])

    # Phase 4: Trading routes
    v1_router.include_router(trading.router, tags=["Trading"])

    # Phase 5: ML/Prediction routes
    v1_router.include_router(ml.router, tags=["Machine Learning"])

    # Phase 6: Portfolio routes
    v1_router.include_router(portfolio.router, tags=["Portfolio"])

    # Phase 7: Market routes
    v1_router.include_router(market.router, tags=["Market Data"])

    # Phase 8: Backtesting routes
    v1_router.include_router(backtest.router, tags=["Backtesting"])

    # Phase 9: WebSocket routes
    v1_router.include_router(websocket.router, tags=["WebSocket"])

    # Phase 10: Advanced Risk Analytics routes
    # advanced_risk já usa prefix="/risk/advanced"
    v1_router.include_router(advanced_risk.router, tags=["Advanced Risk"])

    # Include v1 router
    app.include_router(v1_router)

    logger.info(
        f"✓ Registered all API routes under {settings.app_api_v1_prefix}"
    )


def setup_openapi(app: FastAPI) -> None:
    """
    Customize OpenAPI schema.

    Args:
        app: FastAPI application instance
    """

    def custom_openapi():
        if app.openapi_schema:
            return app.openapi_schema

        openapi_schema = get_openapi(
            title=settings.app_title,
            version=settings.app_version,
            description="Enterprise-grade quantitative trading backend",
            routes=app.routes,
        )

        openapi_schema["info"]["x-logo"] = {
            "url": "https://auraquant.io/logo.png"
        }

        app.openapi_schema = openapi_schema
        return app.openapi_schema

    app.openapi = custom_openapi


# Create app instance
app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=settings.host,
        port=settings.port,
        workers=settings.workers if settings.app_env == "production" else 1,
        reload=settings.app_debug,
        log_level=settings.log_level.lower(),
    )
