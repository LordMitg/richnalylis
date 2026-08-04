"""
Role-Based Access Control (RBAC) for authorization.
Manages user roles and permission validation.
"""

from typing import Optional

from app.constants import UserRole
from app.exceptions import AuthorizationError
from app.monitoring.logger import get_logger

logger = get_logger(__name__)


# Define role hierarchies and permissions
ROLE_PERMISSIONS = {
    UserRole.ADMIN: {
        "trading": ["create", "read", "update", "delete"],
        "portfolio": ["create", "read", "update", "delete"],
        "risk": ["read"],
        "market": ["read"],
        "predictions": ["read"],
        "backtest": ["create", "read", "delete"],
        "admin": ["read", "write"],
        "users": ["create", "read", "update", "delete"],
    },
    UserRole.TRADER: {
        "trading": ["create", "read", "update", "delete"],
        "portfolio": ["read", "update"],
        "risk": ["read"],
        "market": ["read"],
        "predictions": ["read"],
        "backtest": ["create", "read"],
    },
    UserRole.ANALYST: {
        "portfolio": ["read"],
        "risk": ["read"],
        "market": ["read"],
        "predictions": ["read"],
        "backtest": ["create", "read"],
    },
    UserRole.VIEWER: {
        "portfolio": ["read"],
        "market": ["read"],
        "predictions": ["read"],
    },
}


class RBACManager:
    """Manages role-based access control."""

    @staticmethod
    def has_permission(roles: list[str], resource: str, action: str) -> bool:
        """
        Check if user with given roles has permission for resource action.

        Args:
            roles: List of user roles
            resource: Resource name (e.g., 'trading', 'portfolio')
            action: Action name (e.g., 'read', 'write', 'delete')

        Returns:
            True if user has permission, False otherwise
        """
        for role in roles:
            try:
                role_enum = UserRole(role)
                permissions = ROLE_PERMISSIONS.get(role_enum, {})
                resource_actions = permissions.get(resource, [])

                if action in resource_actions:
                    logger.debug(
                        f"Permission granted: {role} -> {resource}.{action}"
                    )
                    return True
            except ValueError:
                logger.warning(f"Unknown role: {role}")
                continue

        logger.warning(
            f"Permission denied: {roles} -> {resource}.{action}"
        )
        return False

    @staticmethod
    def require_permission(
        roles: list[str],
        resource: str,
        action: str,
    ) -> None:
        """
        Require user has permission, raise exception if not.

        Args:
            roles: List of user roles
            resource: Resource name
            action: Action name

        Raises:
            AuthorizationError: If user lacks permission
        """
        if not RBACManager.has_permission(roles, resource, action):
            raise AuthorizationError(
                f"Insufficient permissions for {resource}.{action}",
                {"resource": resource, "action": action, "roles": roles},
            )

    @staticmethod
    def get_role_permissions(role: str) -> dict:
        """
        Get all permissions for a role.

        Args:
            role: Role name

        Returns:
            Dictionary of resource -> actions
        """
        try:
            role_enum = UserRole(role)
            return ROLE_PERMISSIONS.get(role_enum, {})
        except ValueError:
            logger.warning(f"Unknown role: {role}")
            return {}

    @staticmethod
    def is_admin(roles: list[str]) -> bool:
        """
        Check if user has admin role.

        Args:
            roles: List of user roles

        Returns:
            True if user is admin
        """
        return UserRole.ADMIN.value in roles

    @staticmethod
    def is_trader(roles: list[str]) -> bool:
        """
        Check if user has trader role.

        Args:
            roles: List of user roles

        Returns:
            True if user is trader
        """
        return UserRole.TRADER.value in roles

    @staticmethod
    def get_highest_role(roles: list[str]) -> Optional[str]:
        """
        Get highest privilege role from list.

        Args:
            roles: List of user roles

        Returns:
            Highest privilege role or None if no valid roles

        Role hierarchy: ADMIN > TRADER > ANALYST > VIEWER
        """
        role_hierarchy = [
            UserRole.ADMIN.value,
            UserRole.TRADER.value,
            UserRole.ANALYST.value,
            UserRole.VIEWER.value,
        ]

        for role in role_hierarchy:
            if role in roles:
                return role

        return None
