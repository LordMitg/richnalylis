"""Tests for authentication and security modules."""

import pytest
from datetime import datetime, timedelta

from app.auth import PasswordManager, RBACManager, TokenManager
from app.constants import UserRole
from app.exceptions import InvalidTokenError, TokenExpiredError


class TestPasswordManager:
    """Tests for password hashing and verification."""

    def test_hash_password(self):
        """Test password hashing."""
        password = "SecurePassword123!"
        hashed = PasswordManager.hash_password(password)

        # Hash should be different from password
        assert hashed != password

        # Hash should be non-empty
        assert len(hashed) > 0

        # Should contain bcrypt markers
        assert "$2b$" in hashed

    def test_verify_password_success(self):
        """Test password verification with correct password."""
        password = "SecurePassword123!"
        hashed = PasswordManager.hash_password(password)

        # Verification should succeed
        assert PasswordManager.verify_password(password, hashed)

    def test_verify_password_failure(self):
        """Test password verification with wrong password."""
        password = "SecurePassword123!"
        wrong_password = "WrongPassword123!"
        hashed = PasswordManager.hash_password(password)

        # Verification should fail
        assert not PasswordManager.verify_password(wrong_password, hashed)

    def test_needs_rehashing(self):
        """Test detecting when password needs rehashing."""
        password = "SecurePassword123!"
        hashed = PasswordManager.hash_password(password)

        # Newly hashed password shouldn't need rehashing
        assert not PasswordManager.needs_rehashing(hashed)


class TestTokenManager:
    """Tests for JWT token management."""

    def test_create_access_token(self):
        """Test access token creation."""
        user_id = "test_user_123"
        email = "test@example.com"
        roles = ["trader"]

        token = TokenManager.create_access_token(
            user_id=user_id,
            email=email,
            roles=roles,
        )

        # Token should be non-empty string
        assert isinstance(token, str)
        assert len(token) > 0

    def test_create_refresh_token(self):
        """Test refresh token creation."""
        user_id = "test_user_123"
        email = "test@example.com"

        token = TokenManager.create_refresh_token(
            user_id=user_id,
            email=email,
        )

        # Token should be non-empty string
        assert isinstance(token, str)
        assert len(token) > 0

    def test_verify_token_success(self):
        """Test successful token verification."""
        user_id = "test_user_123"
        email = "test@example.com"
        roles = ["trader"]

        token = TokenManager.create_access_token(
            user_id=user_id,
            email=email,
            roles=roles,
        )

        payload = TokenManager.verify_token(token)

        # Payload should contain user info
        assert payload["user_id"] == user_id
        assert payload["email"] == email
        assert payload["roles"] == roles
        assert payload["type"] == "access"

    def test_verify_token_invalid(self):
        """Test verification with invalid token."""
        invalid_token = "invalid.token.here"

        with pytest.raises(InvalidTokenError):
            TokenManager.verify_token(invalid_token)

    def test_refresh_access_token(self):
        """Test token refresh."""
        user_id = "test_user_123"
        email = "test@example.com"

        refresh_token = TokenManager.create_refresh_token(
            user_id=user_id,
            email=email,
        )

        new_access_token, new_refresh_token = TokenManager.refresh_access_token(
            refresh_token
        )

        # Should return two tokens
        assert isinstance(new_access_token, str)
        assert isinstance(new_refresh_token, str)

        # Tokens should be different from original
        assert new_access_token != refresh_token
        assert new_refresh_token != refresh_token

    def test_extract_user_id(self):
        """Test extracting user_id from token."""
        user_id = "test_user_123"
        email = "test@example.com"

        token = TokenManager.create_access_token(
            user_id=user_id,
            email=email,
            roles=[],
        )

        extracted_id = TokenManager.extract_user_id(token)
        assert extracted_id == user_id

    def test_extract_roles(self):
        """Test extracting roles from token."""
        user_id = "test_user_123"
        email = "test@example.com"
        roles = ["trader", "analyst"]

        token = TokenManager.create_access_token(
            user_id=user_id,
            email=email,
            roles=roles,
        )

        extracted_roles = TokenManager.extract_roles(token)
        assert extracted_roles == roles


class TestRBACManager:
    """Tests for role-based access control."""

    def test_admin_has_all_permissions(self):
        """Test admin has all permissions."""
        roles = [UserRole.ADMIN.value]

        # Admin should have all permissions
        assert RBACManager.has_permission(roles, "trading", "create")
        assert RBACManager.has_permission(roles, "trading", "delete")
        assert RBACManager.has_permission(roles, "admin", "write")

    def test_trader_has_trading_permissions(self):
        """Test trader has trading permissions."""
        roles = [UserRole.TRADER.value]

        # Trader should have trading permissions
        assert RBACManager.has_permission(roles, "trading", "create")
        assert RBACManager.has_permission(roles, "trading", "read")

        # But not admin permissions
        assert not RBACManager.has_permission(roles, "admin", "write")

    def test_viewer_has_limited_permissions(self):
        """Test viewer has limited read-only permissions."""
        roles = [UserRole.VIEWER.value]

        # Viewer should only read
        assert RBACManager.has_permission(roles, "portfolio", "read")
        assert RBACManager.has_permission(roles, "market", "read")

        # But not write
        assert not RBACManager.has_permission(roles, "trading", "create")

    def test_require_permission_success(self):
        """Test require_permission succeeds for allowed action."""
        roles = [UserRole.TRADER.value]

        # Should not raise
        RBACManager.require_permission(roles, "trading", "create")

    def test_require_permission_failure(self):
        """Test require_permission raises for denied action."""
        from app.exceptions import AuthorizationError

        roles = [UserRole.VIEWER.value]

        # Should raise
        with pytest.raises(AuthorizationError):
            RBACManager.require_permission(roles, "trading", "create")

    def test_is_admin(self):
        """Test admin role detection."""
        admin_roles = [UserRole.ADMIN.value]
        trader_roles = [UserRole.TRADER.value]

        assert RBACManager.is_admin(admin_roles)
        assert not RBACManager.is_admin(trader_roles)

    def test_get_highest_role(self):
        """Test getting highest privilege role."""
        roles_mix = [UserRole.VIEWER.value, UserRole.TRADER.value, UserRole.ANALYST.value]

        highest = RBACManager.get_highest_role(roles_mix)
        assert highest == UserRole.TRADER.value

    def test_get_highest_role_admin(self):
        """Test getting admin as highest role."""
        roles_mix = [UserRole.ADMIN.value, UserRole.TRADER.value]

        highest = RBACManager.get_highest_role(roles_mix)
        assert highest == UserRole.ADMIN.value


@pytest.mark.asyncio
class TestAuthEndpoints:
    """Tests for authentication endpoints."""

    @pytest.mark.skip(reason="Database integration needed")
    async def test_register_user(self, client):
        """Test user registration."""
        response = client.post(
            "/api/v1/auth/register",
            json={
                "email": "newuser@example.com",
                "username": "newuser",
                "password": "SecurePassword123",
                "full_name": "New User",
            },
        )

        assert response.status_code == 201
        data = response.json()
        assert data["data"]["email"] == "newuser@example.com"

    @pytest.mark.skip(reason="Database integration needed")
    async def test_login_user(self, client):
        """Test user login."""
        response = client.post(
            "/api/v1/auth/login",
            json={
                "email": "test@example.com",
                "password": "SecurePassword123",
            },
        )

        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data["data"]
        assert "refresh_token" in data["data"]

    async def test_refresh_tokens(self, client):
        """Test token refresh endpoint."""
        # Create initial tokens
        user_id = "test_user_123"
        email = "test@example.com"

        refresh_token = TokenManager.create_refresh_token(
            user_id=user_id,
            email=email,
        )

        response = client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": refresh_token},
        )

        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data["data"]
        assert "refresh_token" in data["data"]
