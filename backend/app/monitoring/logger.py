"""
Structured JSON logging configuration for enterprise monitoring.
Supports multiple output formats and log levels with contextual metadata.
"""

import json
import logging
import sys
import traceback
from datetime import datetime
from typing import Any, Optional

from app.config import get_settings

settings = get_settings()


class JSONFormatter(logging.Formatter):
    """Custom formatter that outputs structured JSON logs."""

    def format(self, record: logging.LogRecord) -> str:
        """Format log record as JSON."""
        log_data = {
            "timestamp": datetime.utcnow().isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
        }

        # Add exception info if present
        if record.exc_info:
            log_data["exception"] = {
                "type": record.exc_info[0].__name__,
                "message": str(record.exc_info[1]),
                "traceback": traceback.format_exception(*record.exc_info),
            }

        # Add extra fields
        if hasattr(record, "extra_data"):
            log_data.update(record.extra_data)

        return json.dumps(log_data, default=str)


class PlainFormatter(logging.Formatter):
    """Simple plain text formatter for development."""

    def format(self, record: logging.LogRecord) -> str:
        """Format log record as plain text."""
        timestamp = datetime.fromtimestamp(record.created).isoformat()
        level = record.levelname.ljust(8)

        if record.exc_info:
            return (
                f"{timestamp} [{level}] {record.name}: {record.getMessage()}\n"
                f"{''.join(traceback.format_exception(*record.exc_info))}"
            )

        return f"{timestamp} [{level}] {record.name}: {record.getMessage()}"


class ContextualLogger(logging.LoggerAdapter):
    """Logger adapter that adds contextual metadata to all log messages."""

    def process(self, msg: str, kwargs: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        """Process message and add context."""
        extra = kwargs.pop("extra", {})
        if isinstance(extra, dict):
            extra_data = self.extra.copy()
            extra_data.update(extra)
            record = logging.LogRecord(
                name="",
                level=0,
                pathname="",
                lineno=0,
                msg="",
                args=(),
                exc_info=None,
            )
            record.extra_data = extra_data
            kwargs["extra"] = record
        return msg, kwargs


def get_logger(name: str, context: Optional[dict[str, Any]] = None) -> logging.LoggerAdapter:
    """
    Get a configured logger with optional context.

    Args:
        name: Logger name (typically __name__)
        context: Optional context dict to add to all log messages

    Returns:
        Configured logger adapter
    """
    logger = logging.getLogger(name)

    # Configure logger if not already configured
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)

        # Choose formatter based on settings
        if settings.log_format == "json":
            formatter = JSONFormatter()
        else:
            formatter = PlainFormatter()

        handler.setFormatter(formatter)
        logger.addHandler(handler)

        # Set log level
        log_level = getattr(logging, settings.log_level.upper(), logging.INFO)
        logger.setLevel(log_level)
        handler.setLevel(log_level)

    # Return contextual logger adapter
    context_dict = context or {}
    return ContextualLogger(logger, context_dict)


def configure_logging() -> None:
    """Configure all application logging at startup."""
    root_logger = logging.getLogger()
    root_logger.setLevel(getattr(logging, settings.log_level.upper(), logging.INFO))

    # Remove existing handlers
    for handler in root_logger.handlers[:]:
        root_logger.removeHandler(handler)

    # Add stdout handler
    handler = logging.StreamHandler(sys.stdout)

    if settings.log_format == "json":
        formatter = JSONFormatter()
    else:
        formatter = PlainFormatter()

    handler.setFormatter(formatter)
    root_logger.addHandler(handler)

    # Configure third-party logging
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
    logging.getLogger("asyncio").setLevel(logging.WARNING)


# Configure on import
configure_logging()
