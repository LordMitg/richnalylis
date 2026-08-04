"""
Password hashing and verification using bcrypt.
Provides secure password management with salt generation.
"""

import bcrypt

from app.monitoring.logger import get_logger

logger = get_logger(__name__)


class PasswordManager:
    """Manages password hashing and verification."""

    # Bcrypt rounds for password hashing
    ROUNDS = 12

    @staticmethod
    def hash_password(password: str) -> str:
        """
        Hash password using bcrypt.

        Args:
            password: Plain text password

        Returns:
            Hashed password

        Raises:
            Exception: If hashing fails
        """
        try:
            salt = bcrypt.gensalt(rounds=PasswordManager.ROUNDS)
            hashed = bcrypt.hashpw(password.encode("utf-8"), salt)
            logger.debug("Password hashed successfully")
            return hashed.decode("utf-8")
        except Exception as e:
            logger.error(f"Failed to hash password: {str(e)}")
            raise

    @staticmethod
    def verify_password(password: str, hashed_password: str) -> bool:
        """
        Verify plain text password against hashed password.

        Args:
            password: Plain text password to verify
            hashed_password: Hashed password from database

        Returns:
            True if password matches, False otherwise

        Raises:
            Exception: If verification fails
        """
        try:
            return bcrypt.checkpw(
                password.encode("utf-8"),
                hashed_password.encode("utf-8"),
            )
        except Exception as e:
            logger.error(f"Failed to verify password: {str(e)}")
            raise

    @staticmethod
    def needs_rehashing(hashed_password: str) -> bool:
        """
        Check if password hash needs to be updated (rounds changed).

        Args:
            hashed_password: Hashed password from database

        Returns:
            True if rehashing is needed
        """
        try:
            # Extract rounds from bcrypt hash
            salt = hashed_password.split("$")[2]
            rounds = int(salt[:2])
            return rounds < PasswordManager.ROUNDS
        except Exception as e:
            logger.warning(f"Failed to check if rehashing needed: {str(e)}")
            return False
