"""Global error handling middleware for consistent error responses."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.exceptions import AuraQuantException
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


def setup_error_handlers(app: FastAPI) -> None:
    """
    Configure error handlers for FastAPI application.

    Args:
        app: FastAPI application instance
    """

    @app.exception_handler(AuraQuantException)
    async def auraquant_exception_handler(request: Request, exc: AuraQuantException):
        """Handle AuraQuant custom exceptions."""
        logger.error(
            f"AuraQuant exception: {exc.error_code}",
            extra={
                "error_code": exc.error_code,
                "status_code": exc.status_code,
                "message": exc.message,
                "details": exc.details,
                "path": request.url.path,
                "method": request.method,
            },
        )

        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": exc.error_code,
                    "message": exc.message,
                    "details": exc.details,
                }
            },
        )

    @app.exception_handler(Exception)
    async def general_exception_handler(request: Request, exc: Exception):
        """Handle unexpected exceptions."""
        logger.error(
            f"Unexpected exception: {type(exc).__name__}",
            extra={
                "exception_type": type(exc).__name__,
                "message": str(exc),
                "path": request.url.path,
                "method": request.method,
            },
            exc_info=True,
        )

        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_SERVER_ERROR",
                    "message": "An unexpected error occurred",
                    "details": {},
                }
            },
        )
