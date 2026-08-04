"""Input validation utilities for request data."""

import re
from typing import Any, Optional

from app.constants import (
    MAX_ORDER_SIZE,
    MAX_PRICE,
    MIN_ORDER_SIZE,
    MIN_PRICE,
)
from app.exceptions import ValidationError


def validate_email(email: str) -> bool:
    """
    Validate email format.

    Args:
        email: Email address to validate

    Returns:
        True if valid email format

    Raises:
        ValidationError: If email is invalid
    """
    pattern = r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$"
    if not re.match(pattern, email):
        raise ValidationError("Invalid email format", field="email")
    return True


def validate_password(password: str) -> bool:
    """
    Validate password strength.

    Args:
        password: Password to validate

    Returns:
        True if password meets requirements

    Raises:
        ValidationError: If password is too weak
    """
    if len(password) < 8:
        raise ValidationError("Password must be at least 8 characters", field="password")

    if not re.search(r"[A-Z]", password):
        raise ValidationError(
            "Password must contain uppercase letter",
            field="password",
        )

    if not re.search(r"[a-z]", password):
        raise ValidationError(
            "Password must contain lowercase letter",
            field="password",
        )

    if not re.search(r"[0-9]", password):
        raise ValidationError(
            "Password must contain digit",
            field="password",
        )

    return True


def validate_order_amount(amount: float) -> bool:
    """
    Validate order amount is within acceptable range.

    Args:
        amount: Order amount to validate

    Returns:
        True if amount is valid

    Raises:
        ValidationError: If amount is invalid
    """
    if amount < MIN_ORDER_SIZE or amount > MAX_ORDER_SIZE:
        raise ValidationError(
            f"Order amount must be between {MIN_ORDER_SIZE} and {MAX_ORDER_SIZE}",
            field="amount",
            details={"min": MIN_ORDER_SIZE, "max": MAX_ORDER_SIZE},
        )
    return True


def validate_price(price: float) -> bool:
    """
    Validate price is within acceptable range [0.0001, 0.9999].

    Args:
        price: Price to validate

    Returns:
        True if price is valid

    Raises:
        ValidationError: If price is invalid
    """
    if price < MIN_PRICE or price > MAX_PRICE:
        raise ValidationError(
            f"Price must be between {MIN_PRICE} and {MAX_PRICE}",
            field="price",
            details={"min": MIN_PRICE, "max": MAX_PRICE},
        )
    return True


def validate_positive_number(value: float, field_name: str = "value") -> bool:
    """
    Validate number is positive.

    Args:
        value: Number to validate
        field_name: Field name for error message

    Returns:
        True if number is positive

    Raises:
        ValidationError: If number is not positive
    """
    if value <= 0:
        raise ValidationError(f"{field_name} must be positive", field=field_name)
    return True


def validate_percentage(value: float, field_name: str = "percentage") -> bool:
    """
    Validate value is between 0 and 100.

    Args:
        value: Percentage value to validate
        field_name: Field name for error message

    Returns:
        True if value is valid percentage

    Raises:
        ValidationError: If value is not valid percentage
    """
    if value < 0 or value > 100:
        raise ValidationError(
            f"{field_name} must be between 0 and 100",
            field=field_name,
        )
    return True


def validate_dict_not_empty(data: dict[str, Any], field_name: str = "data") -> bool:
    """
    Validate dictionary is not empty.

    Args:
        data: Dictionary to validate
        field_name: Field name for error message

    Returns:
        True if dictionary is not empty

    Raises:
        ValidationError: If dictionary is empty
    """
    if not data:
        raise ValidationError(f"{field_name} cannot be empty", field=field_name)
    return True


def validate_list_not_empty(data: list, field_name: str = "data") -> bool:
    """
    Validate list is not empty.

    Args:
        data: List to validate
        field_name: Field name for error message

    Returns:
        True if list is not empty

    Raises:
        ValidationError: If list is empty
    """
    if not data:
        raise ValidationError(f"{field_name} cannot be empty", field=field_name)
    return True


def validate_string_not_empty(value: str, field_name: str = "value", min_length: Optional[int] = None) -> bool:
    """
    Validate string is not empty and meets minimum length.

    Args:
        value: String to validate
        field_name: Field name for error message
        min_length: Minimum string length

    Returns:
        True if string is valid

    Raises:
        ValidationError: If string is invalid
    """
    if not value or not value.strip():
        raise ValidationError(f"{field_name} cannot be empty", field=field_name)

    if min_length and len(value) < min_length:
        raise ValidationError(
            f"{field_name} must be at least {min_length} characters",
            field=field_name,
        )

    return True
