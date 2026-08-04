"""
Structured JSON logging configuration for enterprise monitoring.
Supports multiple output formats and log levels with contextual metadata.
"""

import json
import logging
import sys
import traceback
from datetime import datetime, timezone
from typing import Any, Optional

from app.config import get_settings

settings = get_settings()


class JSONFormatter(logging.Formatter):
    """Custom formatter that outputs structured JSON logs."""

    def format(self, record: logging.LogRecord) -> str:
        """Format log record as JSON."""
        log_data = {
            # datetime.utcnow() esta deprecado no Python 3.12+
            "timestamp": datetime.fromtimestamp(
                record.created, tz=timezone.utc
            ).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
        }

        # Add exception info if present
        if record.exc_info:
            exc_type = record.exc_info[0]
            log_data["exception"] = {
                "type": exc_type.__name__ if exc_type else "UnknownError",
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


# Campos reservados do logging.LogRecord. Se um `extra` usar uma dessas
# chaves, o modulo logging levanta KeyError ("Attempt to overwrite ... ").
_RESERVED_LOG_KEYS = frozenset(
    {
        "args",
        "asctime",
        "created",
        "exc_info",
        "exc_text",
        "filename",
        "funcName",
        "levelname",
        "levelno",
        "lineno",
        "message",
        "module",
        "msecs",
        "msg",
        "name",
        "pathname",
        "process",
        "processName",
        "relativeCreated",
        "stack_info",
        "stacklevel",
        "taskName",
        "thread",
        "threadName",
    }
)


class ContextualLogger(logging.LoggerAdapter):
    """
    Logger adapter que injeta metadados contextuais em todas as mensagens.

    O `extra` do stdlib logging DEVE ser um dict - a implementacao anterior
    montava um `logging.LogRecord` sintetico e o colocava em kwargs["extra"],
    o que fazia o logging estourar `TypeError: 'LogRecord' object is not
    iterable` na primeira chamada de logger.info(..., extra={...}).

    Agora o contexto e mesclado em um unico dict e exposto sob a chave
    `extra_data`, que e exatamente a chave que o JSONFormatter le.
    """

    def process(
        self, msg: str, kwargs: dict[str, Any]
    ) -> tuple[str, dict[str, Any]]:
        """Mescla o contexto do adapter com o `extra` da chamada."""
        call_extra = kwargs.pop("extra", None) or {}

        if not isinstance(call_extra, dict):
            # Tolera valores inesperados em vez de derrubar a aplicacao
            call_extra = {"value": call_extra}

        merged: dict[str, Any] = {}
        if isinstance(self.extra, dict):
            merged.update(self.extra)
        merged.update(call_extra)

        # `extra_data` carrega o payload estruturado; alem disso promovemos as
        # chaves seguras para o topo do record para que formatters de terceiros
        # (ex.: uvicorn) tambem consigam ve-las.
        safe_extra: dict[str, Any] = {"extra_data": merged}
        for key, value in merged.items():
            if key not in _RESERVED_LOG_KEYS and key != "extra_data":
                safe_extra[key] = value

        kwargs["extra"] = safe_extra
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
