# AuraQuant Backend - API Reference

Complete API documentation for AuraQuant Backend.

## Base URL

```
http://localhost:8000/api/v1
```

Production:

```
https://api.auraquant.io/api/v1
```

## Authentication

All endpoints (except `/auth/login` and `/auth/register`) require JWT authentication.

### Header Format

```
Authorization: Bearer <access_token>
```

### Example

```bash
curl -H "Authorization: Bearer eyJhbGc..." http://localhost:8000/api/v1/portfolio/analysis
```

## Response Format

### Success Response

All successful responses follow this format:

```json
{
  "success": true,
  "data": {
    // Response data here
  },
  "message": "Optional message"
}
```

### Error Response

All error responses follow this format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": {
      // Optional additional details
    }
  }
}
```

## Endpoints

### Authentication Endpoints

#### Register User

```http
POST /auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "username": "john_doe",
  "password": "SecurePassword123",
  "full_name": "John Doe"
}
```

**Response (201)**:

```json
{
  "success": true,
  "data": {
    "id": "user_123",
    "email": "user@example.com",
    "username": "john_doe",
    "full_name": "John Doe",
    "roles": ["viewer"],
    "is_active": true,
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-01T00:00:00Z"
  },
  "message": "User registered successfully"
}
```

**Errors**:
- `409`: User already exists
- `422`: Validation error

---

#### Login

```http
POST /auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123"
}
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIs...",
    "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
    "token_type": "bearer",
    "expires_in": 900
  },
  "message": "Login successful"
}
```

**Errors**:
- `401`: Invalid credentials
- `422`: Validation error

---

#### Refresh Token

```http
POST /auth/refresh
Content-Type: application/json

{
  "refresh_token": "eyJhbGciOiJIUzI1NiIs..."
}
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIs...",
    "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
    "token_type": "bearer",
    "expires_in": 900
  },
  "message": "Tokens refreshed"
}
```

**Errors**:
- `401`: Invalid refresh token

---

#### Get Current User

```http
GET /auth/me
Authorization: Bearer <access_token>
```

**Response (200)**:

```json
{
  "success": true,
  "data": {
    "id": "user_123",
    "email": "user@example.com",
    "username": "john_doe",
    "full_name": "John Doe",
    "roles": ["trader"],
    "is_active": true,
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-01T00:00:00Z"
  }
}
```

**Errors**:
- `401`: Unauthorized
- `400`: Failed to get user info

---

#### Change Password

```http
POST /auth/change-password
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "old_password": "OldPass123",
  "new_password": "NewPass456",
  "confirm_password": "NewPass456"
}
```

**Response (200)**:

```json
{
  "success": true,
  "data": {},
  "message": "Password changed successfully"
}
```

**Errors**:
- `401`: Unauthorized or wrong password
- `400`: Password change failed
- `422`: Validation error

---

### Health Check

```http
GET /health
```

**Response (200)**:

```json
{
  "status": "healthy",
  "version": "1.0.0",
  "database": true,
  "cache": true,
  "timestamp": "2024-01-01T12:00:00Z"
}
```

---

## Future Endpoints (Phases 4-10)

### Trading Endpoints (Phase 4)

```
POST   /trading/orders           # Create order
GET    /trading/orders           # List orders
GET    /trading/orders/{id}      # Get order details
DELETE /trading/orders/{id}      # Cancel order
GET    /trading/positions        # Get positions
```

### Predictions (Phase 5)

```
GET    /predictions/{market_id}  # Get market prediction
GET    /predictions/ensemble     # Get ensemble predictions
```

### Portfolio (Phase 6)

```
GET    /portfolio/analysis       # Portfolio analysis
POST   /portfolio/rebalance      # Rebalance portfolio
GET    /portfolio/metrics        # Performance metrics
```

### Market Intelligence (Phase 7)

```
GET    /market/scan              # Scan all markets
GET    /market/opportunities     # Market opportunities
GET    /market/trends/{market_id} # Market trends
```

### Risk Management (Phase 6)

```
GET    /risk/metrics             # Risk metrics
GET    /risk/var                 # Value at Risk
GET    /risk/cvar                # Conditional VaR
```

### Backtesting (Phase 8)

```
POST   /backtest/run             # Run backtest
GET    /backtest/{id}            # Get backtest results
GET    /backtest                 # List backtests
```

---

## Error Codes

| Code | HTTP Status | Description |
|------|------------|-------------|
| `INVALID_CREDENTIALS` | 401 | Login credentials incorrect |
| `UNAUTHORIZED` | 401 | Missing or invalid authentication |
| `FORBIDDEN` | 403 | User lacks required permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `VALIDATION_ERROR` | 422 | Invalid input data |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests |
| `INTERNAL_SERVER_ERROR` | 500 | Server error |
| `DATABASE_ERROR` | 500 | Database connection error |
| `EXTERNAL_SERVICE_ERROR` | 500 | External service error |

---

## Rate Limiting

All endpoints are rate limited:

- **5 requests per hour** per user
- **Retry-After header** indicates wait time in seconds

Example:

```
HTTP/1.1 429 Too Many Requests
Retry-After: 3600
```

---

## CORS

Allowed origins (configurable via `CORS_ORIGINS` env var):

- `http://localhost:3000`
- `http://localhost:8080`
- `http://localhost:5173`

---

## Pagination

List endpoints support pagination:

```http
GET /endpoint?skip=0&limit=100
```

**Query Parameters**:

| Parameter | Type | Default | Max |
|-----------|------|---------|-----|
| `skip` | integer | 0 | - |
| `limit` | integer | 100 | 1000 |

**Response**:

```json
{
  "items": [...],
  "total": 250,
  "skip": 0,
  "limit": 100,
  "pages": 3
}
```

---

## WebSocket Endpoints (Phase 9)

```
ws://localhost:8000/ws/market/{market_id}
ws://localhost:8000/ws/portfolio/{portfolio_id}
ws://localhost:8000/ws/alerts
```

---

## Testing Endpoints

### Using cURL

```bash
# Register
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "username": "testuser",
    "password": "TestPass123",
    "full_name": "Test User"
  }'

# Login
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPass123"
  }'

# Get current user
curl -X GET http://localhost:8000/api/v1/auth/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Using Postman

1. Import collection from OpenAPI schema:
   - Open Postman
   - Click "Import"
   - Enter URL: `http://localhost:8000/api/openapi.json`
   - Click "Import"

2. Create environment with variables:
   - `base_url`: http://localhost:8000
   - `access_token`: (empty, will be set after login)

3. Get token:
   - Run `/auth/login` endpoint
   - Copy `access_token` from response
   - Set in environment variable

---

## API Documentation

### Swagger UI

```
http://localhost:8000/api/docs
```

### ReDoc

```
http://localhost:8000/api/redoc
```

### OpenAPI Schema

```
http://localhost:8000/api/openapi.json
```

---

## Rate Limit Headers

All responses include rate limit information:

```
X-RateLimit-Limit: 5
X-RateLimit-Remaining: 2
X-RateLimit-Reset: 1704110400
```

---

## Webhook Support (Future)

Planned webhook events:
- `order.created`
- `order.filled`
- `order.cancelled`
- `portfolio.rebalanced`
- `prediction.updated`
- `risk_alert.triggered`

---

## API Versioning

Current version: `v1` (in `/api/v1` prefix)

Future versions will be at `/api/v2`, etc.

---

## Best Practices

1. **Always use HTTPS in production**
2. **Store tokens securely** (httpOnly cookies recommended)
3. **Refresh tokens before expiration** (15 min default)
4. **Handle rate limiting gracefully** (check Retry-After header)
5. **Use pagination** for list endpoints
6. **Implement exponential backoff** for retries

---

## Support

For API issues:
- Check Swagger docs: `/api/docs`
- Email: team@auraquant.io
- GitHub Issues: (if applicable)
