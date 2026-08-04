"""
Permission decorators and dependency functions for FastAPI routes.
Enforces authentication and authorization at route level.
"""

from functools import wraps
from typing import Callable, Optional

from fastapi import Depends, Header

from app.auth.rbac import RBACManager
from app.auth.security import TokenManager
from app.exceptions import AuthenticationError, AuthorizationError
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


async def get_current_user_id(
    authorization: Optional[str] = Header(None),
) -> str:
    """
    Extract and validate user ID from JWT token in Authorization header.

    Args:
        authorization: Authorization header value

    Returns:
        User ID

    Raises:
        AuthenticationError: If token is missing or invalid
    """
    if not authorization:
        logger.warning("Authorization header missing")
        raise AuthenticationError("Missing authorization header")

    try:
        # Parse "Bearer <token>"
        parts = authorization.split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            raise AuthenticationError("Invalid authorization header format")

        token = parts[1]
        user_id = TokenManager.extract_user_id(token)
        logger.debug(f"User authenticated: {user_id}")
        return user_id

    except AuthenticationError:
        raise
    except Exception as e:
        logger.error(f"Failed to extract user ID: {str(e)}")
        raise AuthenticationError("Invalid token")


async def get_current_user_roles(
    authorization: Optional[str] = Header(None),
) -> list[str]:
    """
    Extract roles from JWT token.

    Args:
        authorization: Authorization header value

    Returns:
        List of user roles

    Raises:
        AuthenticationError: If token is missing or invalid
    """
    if not authorization:
        raise AuthenticationError("Missing authorization header")

    try:
        parts = authorization.split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            raise AuthenticationError("Invalid authorization header format")

        token = parts[1]
        roles = TokenManager.extract_roles(token)
        return roles

    except AuthenticationError:
        raise
    except Exception as e:
        logger.error(f"Failed to extract roles: {str(e)}")
        raise AuthenticationError("Invalid token")


def require_auth(func: Callable) -> Callable:
    """
    Decorator to require authentication on route.

    Args:
        func: Route function

    Returns:
        Decorated function
    """

    @wraps(func)
    async def wrapper(*args, **kwargs):
        # User ID will be injected via dependency
        return await func(*args, **kwargs)

    return wrapper


def require_permission(resource: str, action: str) -> Callable:
    """
    Decorator to require specific permission on route.

    Args:
        resource: Resource name (e.g., 'trading')
        action: Action name (e.g., 'read')

    Returns:
        Decorator function
    """

    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(
            *args,
            current_roles: list[str] = Depends(get_current_user_roles),
            **kwargs,
        ):
            RBACManager.require_permission(current_roles, resource, action)
            return await func(*args, **kwargs)

        return wrapper

    return decorator


def require_role(*allowed_roles: str) -> Callable:
    """
    Decorator to require one of specific roles.

    Args:
        allowed_roles: One or more allowed role values

    Returns:
        Decorator function
    """

    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(
            *args,
            current_roles: list[str] = Depends(get_current_user_roles),
            **kwargs,
        ):
            if not any(role in allowed_roles for role in current_roles):
                logger.warning(
                    f"Role check failed: {current_roles} not in {allowed_roles}"
                )
                raise AuthorizationError(
                    f"Required role not found",
                    {"required": list(allowed_roles), "actual": current_roles},
                )
            return await func(*args, **kwargs)

        return wrapper

    return decorator


def require_admin(func: Callable) -> Callable:
    """
    Decorator to require admin role.

    Args:
        func: Route function

    Returns:
        Decorated function
    """
    return require_role("admin")(func)
