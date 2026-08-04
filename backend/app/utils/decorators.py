"""Utility decorators for common patterns."""

import functools
import time
from typing import Any, Callable, Optional

from app.monitoring.logger import get_logger

logger = get_logger(__name__)


def retry(
    max_attempts: int = 3,
    delay: float = 1.0,
    backoff: float = 2.0,
    exceptions: tuple = (Exception,),
) -> Callable:
    """
    Retry decorator with exponential backoff.

    Args:
        max_attempts: Maximum number of retry attempts
        delay: Initial delay in seconds
        backoff: Backoff multiplier for each retry
        exceptions: Tuple of exceptions to catch and retry on

    Returns:
        Decorated function
    """

    def decorator(func: Callable) -> Callable:
        @functools.wraps(func)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            current_delay = delay
            last_exception = None

            for attempt in range(max_attempts):
                try:
                    return func(*args, **kwargs)
                except exceptions as e:
                    last_exception = e
                    if attempt < max_attempts - 1:
                        logger.warning(
                            f"Function {func.__name__} failed, retrying in {current_delay}s",
                            extra={"attempt": attempt + 1, "error": str(e)},
                        )
                        time.sleep(current_delay)
                        current_delay *= backoff
                    else:
                        logger.error(
                            f"Function {func.__name__} failed after {max_attempts} attempts",
                            extra={"error": str(e)},
                        )

            raise last_exception

        return wrapper

    return decorator


def log_execution_time(func: Callable) -> Callable:
    """
    Decorator to log function execution time.

    Args:
        func: Function to decorate

    Returns:
        Decorated function
    """

    @functools.wraps(func)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        start_time = time.time()
        try:
            result = func(*args, **kwargs)
            execution_time = time.time() - start_time
            logger.debug(
                f"Function {func.__name__} completed",
                extra={
                    "execution_time_ms": execution_time * 1000,
                    "function": func.__name__,
                },
            )
            return result
        except Exception as e:
            execution_time = time.time() - start_time
            logger.error(
                f"Function {func.__name__} failed",
                extra={
                    "execution_time_ms": execution_time * 1000,
                    "error": str(e),
                    "function": func.__name__,
                },
            )
            raise

    return wrapper


def cache_result(ttl: int = 3600) -> Callable:
    """
    Simple in-memory cache decorator.

    Args:
        ttl: Time to live in seconds

    Returns:
        Decorated function
    """
    cache = {}
    cache_time = {}

    def decorator(func: Callable) -> Callable:
        @functools.wraps(func)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            # Create cache key from function name and arguments
            key = (func.__name__, args, tuple(sorted(kwargs.items())))

            current_time = time.time()

            # Check if result is in cache and not expired
            if key in cache and current_time - cache_time.get(key, 0) < ttl:
                logger.debug(f"Cache hit for {func.__name__}")
                return cache[key]

            # Call function and cache result
            result = func(*args, **kwargs)
            cache[key] = result
            cache_time[key] = current_time

            return result

        return wrapper

    return decorator
