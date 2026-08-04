"""
JWT token generation, validation, and refresh logic.
Implements RS256 signing with token expiration and refresh mechanism.
"""

from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from app.config import get_settings
from app.exceptions import InvalidTokenError, TokenExpiredError
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


class TokenManager:
    """Manages JWT token generation, validation, and refresh."""

    @staticmethod
    def create_access_token(
        user_id: str,
        email: str,
        roles: list[str],
        expires_delta: Optional[timedelta] = None,
    ) -> str:
        """
        Create JWT access token.

        Args:
            user_id: User ID
            email: User email
            roles: List of user roles
            expires_delta: Token expiration delta (uses default if None)

        Returns:
            Encoded JWT token

        Raises:
            Exception: If token creation fails
        """
        if expires_delta is None:
            expires_delta = timedelta(
                minutes=settings.access_token_expire_minutes
            )

        now = datetime.now(timezone.utc)
        expire = now + expires_delta

        payload = {
            "user_id": user_id,
            "email": email,
            "roles": roles,
            "iat": now,
            "exp": expire,
            "type": "access",
        }

        try:
            token = jwt.encode(
                payload,
                settings.secret_key,
                algorithm=settings.algorithm,
            )
            logger.debug(
                "Access token created",
                extra={
                    "user_id": user_id,
                    "expires_in_minutes": expires_delta.total_seconds() / 60,
                },
            )
            return token
        except Exception as e:
            logger.error(f"Failed to create access token: {str(e)}")
            raise

    @staticmethod
    def create_refresh_token(
        user_id: str,
        email: str,
        expires_delta: Optional[timedelta] = None,
    ) -> str:
        """
        Create JWT refresh token.

        Args:
            user_id: User ID
            email: User email
            expires_delta: Token expiration delta (uses default if None)

        Returns:
            Encoded JWT token

        Raises:
            Exception: If token creation fails
        """
        if expires_delta is None:
            expires_delta = timedelta(
                days=settings.refresh_token_expire_days
            )

        now = datetime.now(timezone.utc)
        expire = now + expires_delta

        payload = {
            "user_id": user_id,
            "email": email,
            "iat": now,
            "exp": expire,
            "type": "refresh",
        }

        try:
            token = jwt.encode(
                payload,
                settings.secret_key,
                algorithm=settings.algorithm,
            )
            logger.debug(
                "Refresh token created",
                extra={
                    "user_id": user_id,
                    "expires_in_days": expires_delta.days,
                },
            )
            return token
        except Exception as e:
            logger.error(f"Failed to create refresh token: {str(e)}")
            raise

    @staticmethod
    def verify_token(token: str, token_type: str = "access") -> dict:
        """
        Verify and decode JWT token.

        Args:
            token: JWT token to verify
            token_type: Expected token type ('access' or 'refresh')

        Returns:
            Decoded token payload

        Raises:
            InvalidTokenError: If token is invalid
            TokenExpiredError: If token has expired
        """
        try:
            payload = jwt.decode(
                token,
                settings.secret_key,
                algorithms=[settings.algorithm],
            )

            # Verify token type
            if payload.get("type") != token_type:
                raise InvalidTokenError("Invalid token type")

            logger.debug(
                "Token verified",
                extra={"user_id": payload.get("user_id")},
            )
            return payload

        except jwt.ExpiredSignatureError:
            logger.warning("Token has expired")
            raise TokenExpiredError("Token has expired")
        except jwt.InvalidTokenError as e:
            logger.warning(f"Invalid token: {str(e)}")
            raise InvalidTokenError(f"Invalid token: {str(e)}")
        except Exception as e:
            logger.error(f"Error verifying token: {str(e)}")
            raise InvalidTokenError(f"Error verifying token: {str(e)}")

    @staticmethod
    def refresh_access_token(refresh_token: str) -> tuple[str, str]:
        """
        Generate new access token from refresh token.

        Args:
            refresh_token: Valid refresh token

        Returns:
            Tuple of (new_access_token, new_refresh_token)

        Raises:
            InvalidTokenError: If refresh token is invalid
            TokenExpiredError: If refresh token has expired
        """
        try:
            payload = TokenManager.verify_token(refresh_token, "refresh")

            user_id = payload.get("user_id")
            email = payload.get("email")

            # Create new tokens
            new_access_token = TokenManager.create_access_token(
                user_id=user_id,
                email=email,
                roles=[],  # Will be fetched from database in route
            )

            new_refresh_token = TokenManager.create_refresh_token(
                user_id=user_id,
                email=email,
            )

            logger.info(
                "Tokens refreshed",
                extra={"user_id": user_id},
            )

            return new_access_token, new_refresh_token

        except (InvalidTokenError, TokenExpiredError):
            raise

    @staticmethod
    def extract_user_id(token: str) -> str:
        """
        Extract user ID from token without full verification.

        Args:
            token: JWT token

        Returns:
            User ID from token

        Raises:
            InvalidTokenError: If user_id cannot be extracted
        """
        try:
            payload = TokenManager.verify_token(token)
            user_id = payload.get("user_id")
            if not user_id:
                raise InvalidTokenError("No user_id in token")
            return user_id
        except Exception as e:
            raise InvalidTokenError(f"Failed to extract user_id: {str(e)}")

    @staticmethod
    def extract_roles(token: str) -> list[str]:
        """
        Extract roles from token.

        Args:
            token: JWT token

        Returns:
            List of roles from token

        Raises:
            InvalidTokenError: If roles cannot be extracted
        """
        try:
            payload = TokenManager.verify_token(token)
            roles = payload.get("roles", [])
            return roles
        except Exception as e:
            raise InvalidTokenError(f"Failed to extract roles: {str(e)}")
