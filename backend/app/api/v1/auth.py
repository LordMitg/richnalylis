"""Authentication routes (register, login, token refresh)."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import TokenManager, PasswordManager, get_current_user_id
from app.db import get_db
from app.monitoring.logger import get_logger
from app.schemas.auth_schemas import (
    ChangePasswordRequest,
    MeResponse,
    RefreshTokenRequest,
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.schemas.common_schemas import ErrorResponse, SuccessResponse

logger = get_logger(__name__)
router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=SuccessResponse[UserResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Register new user",
    responses={
        201: {"description": "User created successfully"},
        409: {"model": ErrorResponse, "description": "User already exists"},
        422: {"model": ErrorResponse, "description": "Validation error"},
    },
)
async def register(
    request: UserRegisterRequest,
    db: Session = Depends(get_db),
):
    """
    Register a new user account.

    - **email**: User email address (must be unique)
    - **username**: Username for login (must be unique)
    - **password**: Password (min 8 chars, needs uppercase, lowercase, digit)
    - **full_name**: Optional full name
    """
    try:
        # TODO: Check if user already exists in database
        # TODO: Hash password using PasswordManager
        # TODO: Create user in database
        # TODO: Return user response with tokens

        logger.info(f"User registered: {request.email}")

        # Placeholder response
        return SuccessResponse(
            data=UserResponse(
                id="user_123",
                email=request.email,
                username=request.username,
                full_name=request.full_name,
                roles=["viewer"],
                is_active=True,
                created_at=datetime.utcnow().isoformat(),
                updated_at=datetime.utcnow().isoformat(),
            ),
            message="User registered successfully",
        )

    except Exception as e:
        logger.error(f"Registration failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registration failed",
        )


@router.post(
    "/login",
    response_model=SuccessResponse[TokenResponse],
    status_code=status.HTTP_200_OK,
    summary="Login user",
    responses={
        200: {"description": "Login successful"},
        401: {"model": ErrorResponse, "description": "Invalid credentials"},
        422: {"model": ErrorResponse, "description": "Validation error"},
    },
)
async def login(
    request: UserLoginRequest,
    db: Session = Depends(get_db),
):
    """
    Authenticate user and return access/refresh tokens.

    - **email**: User email address
    - **password**: User password
    """
    try:
        # TODO: Find user by email in database
        # TODO: Verify password using PasswordManager
        # TODO: Generate tokens using TokenManager
        # TODO: Return tokens

        logger.info(f"User login attempt: {request.email}")

        # Placeholder response
        access_token = TokenManager.create_access_token(
            user_id="user_123",
            email=request.email,
            roles=["viewer"],
        )

        refresh_token = TokenManager.create_refresh_token(
            user_id="user_123",
            email=request.email,
        )

        return SuccessResponse(
            data=TokenResponse(
                access_token=access_token,
                refresh_token=refresh_token,
                expires_in=900,  # 15 minutes
            ),
            message="Login successful",
        )

    except Exception as e:
        logger.error(f"Login failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )


@router.post(
    "/refresh",
    response_model=SuccessResponse[TokenResponse],
    status_code=status.HTTP_200_OK,
    summary="Refresh access token",
    responses={
        200: {"description": "Token refreshed"},
        401: {"model": ErrorResponse, "description": "Invalid refresh token"},
    },
)
async def refresh(request: RefreshTokenRequest):
    """
    Generate new access token using refresh token.

    - **refresh_token**: Valid refresh token
    """
    try:
        new_access_token, new_refresh_token = TokenManager.refresh_access_token(
            request.refresh_token
        )

        logger.info("Tokens refreshed successfully")

        return SuccessResponse(
            data=TokenResponse(
                access_token=new_access_token,
                refresh_token=new_refresh_token,
                expires_in=900,
            ),
            message="Tokens refreshed",
        )

    except Exception as e:
        logger.error(f"Token refresh failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )


@router.get(
    "/me",
    response_model=SuccessResponse[MeResponse],
    status_code=status.HTTP_200_OK,
    summary="Get current user info",
    responses={
        200: {"description": "User info retrieved"},
        401: {"model": ErrorResponse, "description": "Unauthorized"},
    },
)
async def get_me(
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    Get information about current authenticated user.

    Requires valid JWT access token in Authorization header.
    """
    try:
        # TODO: Fetch user from database by user_id
        # TODO: Return user info

        logger.info(f"User info retrieved: {user_id}")

        return SuccessResponse(
            data=MeResponse(
                id=user_id,
                email="user@example.com",
                username="john_doe",
                full_name="John Doe",
                roles=["trader"],
                is_active=True,
                created_at="2024-01-01T00:00:00Z",
                updated_at="2024-01-01T00:00:00Z",
            )
        )

    except Exception as e:
        logger.error(f"Failed to get user info: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to get user info",
        )


@router.post(
    "/change-password",
    response_model=SuccessResponse,
    status_code=status.HTTP_200_OK,
    summary="Change user password",
    responses={
        200: {"description": "Password changed"},
        401: {"model": ErrorResponse, "description": "Unauthorized or wrong password"},
        422: {"model": ErrorResponse, "description": "Validation error"},
    },
)
async def change_password(
    request: ChangePasswordRequest,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    Change password for current authenticated user.

    - **old_password**: Current password
    - **new_password**: New password (must be different from old)
    - **confirm_password**: Confirm new password (must match)
    """
    try:
        # TODO: Fetch user from database
        # TODO: Verify old password
        # TODO: Validate new passwords match
        # TODO: Hash and update password
        # TODO: Return success response

        logger.info(f"Password changed for user: {user_id}")

        return SuccessResponse(
            data={},
            message="Password changed successfully",
        )

    except Exception as e:
        logger.error(f"Password change failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password change failed",
        )
