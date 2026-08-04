"""Middleware module for request/response processing."""

from app.middleware.cors_middleware import setup_cors_middleware
from app.middleware.error_handler import setup_error_handlers

__all__ = ["setup_cors_middleware", "setup_error_handlers"]
