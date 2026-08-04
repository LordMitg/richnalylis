# AuraQuant Backend

Enterprise-grade quantitative trading backend for Polymarket with ML ensemble, risk management, and real-time WebSocket streaming.

## 🚀 Features

### Core Capabilities
- **JWT Authentication** with token refresh and role-based access control
- **Polymarket Trading API** integration with automatic order execution
- **ML Ensemble** with 4 models (XGBoost, Prophet, SciKit, PyTorch) voting ensemble
- **Risk Management** with VaR, CVaR, Sharpe, Sortino ratios
- **Portfolio Optimization** with automatic rebalancing
- **Market Scanning** with anomaly detection and trend analysis
- **Backtesting Engine** with parameter optimization
- **Real-time WebSocket** streaming (<50ms latency)
- **Enterprise Monitoring** with Prometheus and Sentry

### Technical Stack
- **Framework**: FastAPI 0.104+
- **Database**: PostgreSQL 12+ with SQLAlchemy ORM
- **Cache**: Redis 5.0+ for session and data caching
- **ML**: XGBoost, PyTorch, Prophet, SciKit-Learn
- **WebSocket**: Async WebSockets with 10k+ concurrent connections
- **Auth**: JWT with bcrypt hashing
- **Async**: Celery for background tasks
- **Testing**: Pytest with 80%+ coverage

## 📋 Project Structure

```
backend/
├── app/
│   ├── api/                    # REST API routes (v1)
│   ├── auth/                   # Authentication & security
│   ├── core/                   # Business logic
│   │   ├── trading/           # Trading engine
│   │   ├── ml/                # ML ensemble
│   │   ├── risk/              # Risk management
│   │   ├── portfolio/         # Portfolio optimization
│   │   ├── market_scanning/   # Market intelligence
│   │   └── backtesting/       # Backtesting engine
│   ├── db/                     # Database layer
│   ├── cache/                  # Redis caching
│   ├── ws/                     # WebSocket streaming
│   ├── monitoring/             # Logging & observability
│   ├── middleware/             # CORS, error handling
│   ├── schemas/                # Pydantic models
│   ├── tasks/                  # Celery background jobs
│   └── utils/                  # Helpers & decorators
├── tests/                      # Test suite
├── scripts/                    # Setup & maintenance
├── docker/                     # Docker configuration
└── config/                     # Configuration files
```

## 🛠️ Setup

### Prerequisites
- Python 3.11+
- PostgreSQL 12+
- Redis 5.0+
- Docker & Docker Compose (optional)

### Local Development

1. **Clone repository**
   ```bash
   git clone <repo-url>
   cd backend
   ```

2. **Create virtual environment**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

5. **Initialize database**
   ```bash
   python scripts/init_db.py
   ```

6. **Run development server**
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

### Docker Setup

1. **Build and run with Docker Compose**
   ```bash
   docker-compose up -d
   ```

2. **Run database migrations**
   ```bash
   docker-compose exec backend alembic upgrade head
   ```

3. **Access API**
   - API: http://localhost:8000
   - Docs: http://localhost:8000/api/docs
   - ReDoc: http://localhost:8000/api/redoc

## 📡 API Endpoints

### Health & Info
- `GET /api/health` - Health check
- `GET /` - API info

### Authentication (Phase 2)
- `POST /api/v1/auth/register` - Register user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/refresh` - Refresh token

### Trading (Phase 4)
- `GET /api/v1/trading/orders` - List orders
- `POST /api/v1/trading/orders` - Create order
- `DELETE /api/v1/trading/orders/{id}` - Cancel order
- `GET /api/v1/trading/positions` - Get positions

### Predictions (Phase 5)
- `GET /api/v1/predictions/{market_id}` - Get prediction
- `GET /api/v1/predictions/ensemble` - Ensemble predictions

### Portfolio (Phase 6)
- `GET /api/v1/portfolio/analysis` - Portfolio analysis
- `POST /api/v1/portfolio/rebalance` - Rebalance portfolio
- `GET /api/v1/portfolio/metrics` - Performance metrics

### Market Intelligence (Phase 7)
- `GET /api/v1/market/scan` - Scan all markets
- `GET /api/v1/market/opportunities` - Market opportunities
- `GET /api/v1/market/trends/{market_id}` - Market trends

### Risk Management (Phase 6)
- `GET /api/v1/risk/metrics` - Risk metrics
- `GET /api/v1/risk/var` - Value at Risk
- `GET /api/v1/risk/cvar` - Conditional VaR

### Backtesting (Phase 8)
- `POST /api/v1/backtest/run` - Run backtest
- `GET /api/v1/backtest/{id}` - Get backtest results

## 🧪 Testing

### Run all tests
```bash
pytest
```

### Run with coverage
```bash
pytest --cov=app --cov-report=html
```

### Run specific test file
```bash
pytest tests/test_auth.py -v
```

### Run only unit tests
```bash
pytest -m unit
```

## 📊 Monitoring

### Health Checks
- Database connectivity
- Redis connectivity
- Service availability

### Prometheus Metrics
- Request latency
- Error rates
- ML model performance
- Trading metrics

### Logging
- Structured JSON logging
- Request/response logging
- Error tracking with Sentry
- Audit logging for trades

## 🔒 Security

### Authentication
- JWT with RS256 signing
- Token refresh mechanism
- Password hashing with bcrypt

### Authorization
- Role-based access control (RBAC)
- Permission-based decorators
- Resource-level access control

### Data Security
- Encryption at rest
- Encryption in transit (HTTPS)
- SQL injection prevention
- Input validation

### Monitoring
- All trades logged to audit trail
- Error tracking and alerting
- Suspicious activity detection
- Rate limiting (5 req/hour per user)

## 🚀 Deployment

### Production Setup
1. Use environment variables for secrets
2. Enable HTTPS/TLS
3. Setup PostgreSQL replication
4. Configure Redis cluster
5. Enable monitoring and alerting
6. Setup automated backups

### Scaling
- Horizontal scaling with load balancer
- Connection pooling for database
- Redis cluster for caching
- Async background jobs with Celery

## 📚 Documentation

- API Documentation: http://localhost:8000/api/docs (Swagger)
- ReDoc: http://localhost:8000/api/redoc
- OpenAPI Schema: http://localhost:8000/api/openapi.json

## 🤝 Contributing

1. Create feature branch
2. Write tests
3. Follow PEP 8 style guide
4. Submit pull request

## 📝 License

MIT License

## 📧 Support

For issues and support: team@auraquant.io
