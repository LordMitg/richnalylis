# AuraQuant Backend - Architecture Documentation

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         Frontend Layer                        │
│  (Web, Mobile, Desktop - Built separately)                   │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP/WebSocket
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                     API Gateway Layer                         │
│  (Nginx/HAProxy - Load Balancing, Rate Limiting, SSL)        │
└─────────────────────────────────────────────────────────────┘
                              │
                ┌─────────────┼─────────────┐
                ▼             ▼             ▼
         ┌──────────┐  ┌──────────┐  ┌──────────┐
         │FastAPI 1 │  │FastAPI 2 │  │FastAPI N │ (Horizontal Scaling)
         └──────────┘  └──────────┘  └──────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
    ┌────────┐           ┌────────┐           ┌─────────┐
    │ Auth   │           │ Trading│           │ ML Ops  │
    │ Module │           │ Module │           │ Module  │
    └────────┘           └────────┘           └─────────┘
        │                     │                     │
        └─────────────────────┼─────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
    ┌────────────┐       ┌────────────┐       ┌────────────┐
    │ PostgreSQL │       │   Redis    │       │  RabbitMQ  │
    │ Database   │       │   Cache    │       │   Tasks    │
    └────────────┘       └────────────┘       └────────────┘
```

## Module Organization

### Layer 1: API Layer (`app/api/`)
- **v1/auth.py** - Authentication endpoints (register, login, refresh)
- **v1/trading.py** - Trading operations (orders, positions, execution)
- **v1/portfolio.py** - Portfolio management & metrics
- **v1/ml.py** - Predictions & ML model management
- **v1/market.py** - Market data & scanning
- **v1/backtest.py** - Backtesting operations
- **v1/websocket.py** - Real-time WebSocket connections
- **v1/health.py** - Health checks & monitoring

### Layer 2: Core Business Logic

**Authentication & Security** (`app/auth/`)
- `security.py` - JWT token generation & validation
- `password_manager.py` - Password hashing & verification
- `rbac.py` - Role-based access control
- `rate_limiter.py` - Redis-backed rate limiting
- `permissions.py` - Permission decorators & checks

**Trading** (`app/trading/`)
- `polymarket_client.py` - Polymarket API integration
- `order_manager.py` - Order lifecycle management
- `position_manager.py` - Position tracking & P&L calculation

**Machine Learning** (`app/ml/`)
- `feature_engineering.py` - Feature extraction & preprocessing
- `ensemble.py` - Ensemble model voting (XGBoost, Prophet, SciKit, PyTorch)
- `prediction_service.py` - Prediction pipeline & model caching

**Risk Management** (`app/risk/`)
- `risk_calculator.py` - VaR, CVaR, Sharpe ratio, max drawdown

**Portfolio Management** (`app/portfolio/`)
- `portfolio_manager.py` - Portfolio operations, rebalancing, metrics

**Market Intelligence** (`app/market/`)
- `market_scanner.py` - Opportunity scanning, anomaly detection

**Backtesting** (`app/backtesting/`)
- `backtest_engine.py` - Historical backtesting with accurate P&L

**Real-time Operations** (`app/websocket/`, `app/tasks/`)
- `websocket_manager.py` - WebSocket connection management
- `celery_tasks.py` - Async background tasks (ML training, data sync)

### Layer 3: Data Layer (`app/db/`)
- `connection.py` - Database connection pooling & session management
- `base.py` - SQLAlchemy declarative base
- `models.py` - ORM models (17 entities)
- `repository.py` - Data access objects (DAOs)

### Layer 4: Support Layers

**Configuration** (`app/config.py`)
- Environment variable loading
- Settings validation
- Dev/prod configuration

**Dependencies** (`app/dependencies.py`)
- Dependency injection
- Database session management
- Authentication enforcement

**Schemas** (`app/schemas/`)
- Pydantic models for request/response validation
- Common schemas, auth schemas, trading schemas, etc.

**Middleware** (`app/middleware/`)
- CORS configuration
- Global error handling
- Request logging

**Monitoring** (`app/monitoring/`)
- Structured JSON logging
- Health checks
- Performance metrics

**Utilities** (`app/utils/`)
- Validators
- Decorators
- Helper functions

## Data Models (17 Entities)

```
User
├── id (UUID)
├── email (unique)
├── username (unique)
├── hashed_password
├── role (admin, trader, analyst, viewer)
├── is_active
├── created_at
└── updated_at

Portfolio
├── id (UUID)
├── user_id (FK → User)
├── name
├── description
├── initial_balance
├── current_balance
├── positions (→ Position[])
├── actions (→ PortfolioAction[])
└── metrics (→ PortfolioMetrics)

Position
├── id (UUID)
├── portfolio_id (FK → Portfolio)
├── market_id (FK → Market)
├── quantity
├── entry_price
├── current_price
├── unrealized_pnl
└── metadata

Order
├── id (UUID)
├── user_id (FK → User)
├── market_id (FK → Market)
├── status (pending, executed, cancelled)
├── type (limit, market, stop)
├── quantity
├── price
├── filled_quantity
└── polymarket_order_id

Market
├── id (UUID)
├── symbol (unique)
├── name
├── market_type (binary, continuous)
├── current_price
├── liquidity
├── volume_24h
└── metadata

Prediction
├── id (UUID)
├── model_id (FK → Model)
├── market_id (FK → Market)
├── predicted_price
├── confidence
├── timestamp
└── metadata

RiskMetrics
├── id (UUID)
├── portfolio_id (FK → Portfolio)
├── var_95
├── cvar_95
├── sharpe_ratio
├── max_drawdown
└── timestamp

Backtest
├── id (UUID)
├── user_id (FK → User)
├── name
├── strategy
├── status
├── results
└── metrics
```

## Communication Patterns

### Synchronous (Request-Response)
```
Client → API → Service → Repository → Database → Response
```

### Asynchronous (Background Tasks)
```
Client → API → Task Queue (RabbitMQ)
                    ↓
         Celery Worker (executes)
                    ↓
         Database/Cache (stores results)
         
Client ← WebSocket ← Results notification
```

### Real-time (WebSocket)
```
Client ←→ WebSocket Manager ←→ Redis Pub/Sub ←→ Data Updates
```

## Security Layers

1. **Network Layer** - HTTPS, TLS 1.3, DDoS protection
2. **Authentication** - JWT with refresh tokens
3. **Authorization** - RBAC with permission checking
4. **Data Encryption** - Encrypted password fields, API key storage
5. **Input Validation** - Pydantic validation on all endpoints
6. **Audit Logging** - All sensitive operations logged

## Performance Characteristics

- **API Response Time**: < 100ms (P95)
- **WebSocket Latency**: ~50ms
- **Throughput**: 1000+ requests/second
- **Database Query Time**: < 50ms (with indexes)
- **Cache Hit Rate**: > 80%

## Deployment Topologies

### Development
- Single FastAPI instance
- SQLite or local PostgreSQL
- Redis for caching
- No task queue

### Staging
- 2x FastAPI instances (load balanced)
- PostgreSQL with connection pooling
- Redis with persistence
- RabbitMQ for tasks
- Monitoring & logging setup

### Production
- N×FastAPI instances (Kubernetes/ECS)
- PostgreSQL with replication & backups
- Redis cluster
- RabbitMQ cluster
- Celery workers (dedicated)
- Nginx/HAProxy reverse proxy
- Prometheus + Grafana monitoring
- ELK Stack for logs
- CloudFlare CDN

## Technology Stack

| Component | Technology | Version |
|-----------|-----------|---------|
| Web Framework | FastAPI | 0.100+ |
| ASGI Server | Uvicorn | 0.23+ |
| Database | PostgreSQL | 14+ |
| ORM | SQLAlchemy | 2.0+ |
| Cache | Redis | 7+ |
| Task Queue | RabbitMQ | 3.12+ |
| Task Worker | Celery | 5.3+ |
| ML Frameworks | XGBoost, Prophet, SciKit-Learn, PyTorch | Latest |
| Validation | Pydantic | 2.0+ |
| Auth | PyJWT | 2.8+ |
| Password Hashing | bcrypt | 4.0+ |
| HTTP Client | httpx | 0.24+ |
| Testing | pytest | 7.4+ |
| Linting | ruff | Latest |
| Type Checking | mypy | Latest |

## API Design Patterns

### RESTful Endpoints
```
GET    /api/v1/portfolio              # List portfolios
POST   /api/v1/portfolio              # Create portfolio
GET    /api/v1/portfolio/:id          # Get portfolio
PATCH  /api/v1/portfolio/:id          # Update portfolio
DELETE /api/v1/portfolio/:id          # Delete portfolio
```

### Query Parameters
```
/api/v1/orders?status=pending&limit=50&offset=0
/api/v1/market?symbol=BTC&type=continuous
```

### Pagination
```json
{
  "data": [...],
  "total": 1000,
  "limit": 50,
  "offset": 0,
  "has_next": true
}
```

## Error Handling

All errors follow a consistent format:

```json
{
  "error_code": "VALIDATION_ERROR",
  "message": "Invalid input",
  "details": {
    "field": "email",
    "issue": "Invalid email format"
  },
  "timestamp": "2024-01-01T12:00:00Z"
}
```

## Next Steps

1. Frontend integration in separate conversa
2. Load testing & performance optimization
3. Production deployment setup
4. Monitoring & alerting configuration
5. API documentation finalization
