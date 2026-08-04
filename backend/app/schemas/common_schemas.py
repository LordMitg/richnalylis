"""Common Pydantic schemas used across API responses."""

from typing import Any, Generic, Optional, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ErrorDetail(BaseModel):
    """Error response detail."""

    code: str = Field(..., description="Error code")
    message: str = Field(..., description="Error message")
    details: Optional[dict[str, Any]] = Field(default=None, description="Additional error details")


class ErrorResponse(BaseModel):
    """Standard error response."""

    error: ErrorDetail


class PaginationParams(BaseModel):
    """Pagination parameters for list endpoints."""

    skip: int = Field(default=0, ge=0, description="Number of items to skip")
    limit: int = Field(default=100, ge=1, le=1000, description="Number of items to return")


class PaginatedResponse(BaseModel, Generic[T]):
    """Paginated response wrapper."""

    items: list[T] = Field(..., description="List of items")
    total: int = Field(..., ge=0, description="Total number of items")
    skip: int = Field(..., ge=0, description="Items skipped")
    limit: int = Field(..., ge=1, description="Items per page")
    pages: int = Field(..., ge=0, description="Total number of pages")

    @staticmethod
    def create(items: list[T], total: int, skip: int, limit: int) -> "PaginatedResponse[T]":
        """Create paginated response from items."""
        pages = (total + limit - 1) // limit
        return PaginatedResponse(
            items=items,
            total=total,
            skip=skip,
            limit=limit,
            pages=pages,
        )


class SuccessResponse(BaseModel, Generic[T]):
    """Generic success response wrapper."""

    success: bool = True
    data: T = Field(..., description="Response data")
    message: Optional[str] = Field(default=None, description="Optional message")


class HealthCheckResponse(BaseModel):
    """Health check response."""

    status: str = Field(..., description="Service status")
    version: str = Field(..., description="Application version")
    database: bool = Field(..., description="Database connectivity")
    cache: bool = Field(..., description="Cache connectivity")
    timestamp: str = Field(..., description="Check timestamp")


class APIMetadata(BaseModel):
    """API metadata response."""

    title: str = Field(..., description="API title")
    version: str = Field(..., description="API version")
    environment: str = Field(..., description="Environment name")
    timestamp: str = Field(..., description="Response timestamp")
