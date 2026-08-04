# AuraQuant Backend - Setup & Deployment Guide

Complete guide for setting up and deploying the AuraQuant backend.

## Table of Contents

1. [Local Development](#local-development)
2. [Docker Development](#docker-development)
3. [Production Deployment](#production-deployment)
4. [Environment Variables](#environment-variables)
5. [Database Migrations](#database-migrations)
6. [Testing](#testing)
7. [Troubleshooting](#troubleshooting)

## Local Development

### Prerequisites

- Python 3.11+
- PostgreSQL 12+
- Redis 5.0+
- Git

### Step 1: Clone and Setup

```bash
# Clone repository
git clone <repo-url>
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# On macOS/Linux:
source venv/bin/activate
# On Windows:
venv\Scripts\activate

# Upgrade pip
pip install --upgrade pip

# Install dependencies
pip install -r requirements.txt
```

### Step 2: Configure Environment

```bash
# Copy example environment file
cp .env.example .env

# Edit .env with your settings
nano .env  # or use your preferred editor
```

**Key environment variables to update:**

```env
APP_ENV=development
DATABASE_URL=postgresql://auraquant:auraquant@localhost:5432/auraquant
REDIS_URL=redis://localhost:6379
SECRET_KEY=<generate-with-openssl>
```

Generate a secure SECRET_KEY:

```bash
openssl rand -hex 32
```

### Step 3: Setup Database

```bash
# Ensure PostgreSQL is running
# Option 1: If PostgreSQL is installed locally
psql -U postgres

# Create database
CREATE DATABASE auraquant;
CREATE USER auraquant WITH PASSWORD 'auraquant';
ALTER ROLE auraquant SET client_encoding TO 'utf8';
ALTER ROLE auraquant SET default_transaction_isolation TO 'read committed';
ALTER ROLE auraquant SET default_transaction_deferrable TO on;
ALTER ROLE auraquant SET default_transaction_read_only TO off;
GRANT ALL PRIVILEGES ON DATABASE auraquant TO auraquant;
```

### Step 4: Setup Redis

```bash
# If Redis installed locally, start it:
redis-server

# Or use Docker:
docker run -d -p 6379:6379 redis:7-alpine
```

### Step 5: Run Development Server

```bash
# Start the server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# The server will be available at:
# API: http://localhost:8000
# Docs: http://localhost:8000/api/docs
# ReDoc: http://localhost:8000/api/redoc
```

## Docker Development

### Prerequisites

- Docker
- Docker Compose

### Quick Start

```bash
# Navigate to backend directory
cd backend

# Start all services (PostgreSQL, Redis, Backend)
docker-compose up -d

# View logs
docker-compose logs -f backend

# Stop services
docker-compose down
```

### Services Started

- **PostgreSQL**: Port 5432
- **Redis**: Port 6379
- **Backend**: Port 8000

### Access Services

```bash
# Connect to database
docker-compose exec postgres psql -U auraquant -d auraquant

# Connect to Redis
docker-compose exec redis redis-cli

# View backend logs
docker-compose logs backend

# Execute command in backend container
docker-compose exec backend bash
```

### Development with Auto-Reload

The docker-compose configuration includes:
- Volume mounting for code changes
- Auto-reload enabled
- Debug logging

Changes to Python files automatically reload the server.

## Production Deployment

### Prerequisites

- Docker & Kubernetes OR
- Linux server with Python 3.11+
- PostgreSQL managed service
- Redis managed service

### Option 1: Docker on VPS

```bash
# Build production image
docker build -f Dockerfile -t auraquant-backend:1.0.0 .

# Run with environment variables
docker run -d \
  --name auraquant-backend \
  -p 8000:8000 \
  -e APP_ENV=production \
  -e DATABASE_URL=postgresql://... \
  -e REDIS_URL=redis://... \
  -e SECRET_KEY=<production-secret> \
  auraquant-backend:1.0.0
```

### Option 2: Kubernetes

```yaml
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: auraquant-backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: auraquant-backend
  template:
    metadata:
      labels:
        app: auraquant-backend
    spec:
      containers:
      - name: backend
        image: auraquant-backend:1.0.0
        ports:
        - containerPort: 8000
        env:
        - name: APP_ENV
          value: "production"
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: auraquant-secrets
              key: database-url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: auraquant-secrets
              key: redis-url
        - name: SECRET_KEY
          valueFrom:
            secretKeyRef:
              name: auraquant-secrets
              key: secret-key
        livenessProbe:
          httpGet:
            path: /api/health
            port: 8000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /api/health
            port: 8000
          initialDelaySeconds: 5
          periodSeconds: 5
```

Deploy:

```bash
kubectl apply -f deployment.yaml
kubectl expose deployment auraquant-backend --type=LoadBalancer --port=80 --target-port=8000
```

### Option 3: Vercel Deployment

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel deploy

# Set environment variables
vercel env add DATABASE_URL
vercel env add REDIS_URL
vercel env add SECRET_KEY
```

## Environment Variables

### Core Settings

```env
# Application
APP_ENV=production                    # development, staging, production
APP_DEBUG=false
APP_TITLE=AuraQuant Backend
APP_VERSION=1.0.0
APP_API_V1_PREFIX=/api/v1

# Server
HOST=0.0.0.0
PORT=8000
WORKERS=4                            # Number of Uvicorn workers
```

### Database

```env
DATABASE_URL=postgresql://user:pass@host:5432/dbname
DATABASE_ECHO=false                  # SQL logging
DATABASE_POOL_SIZE=20                # Connection pool size
DATABASE_MAX_OVERFLOW=10             # Max overflow connections
```

### Cache

```env
REDIS_URL=redis://host:6379
REDIS_PASSWORD=
REDIS_DB=0
CACHE_TTL=3600                       # Cache time-to-live in seconds
```

### Security

```env
SECRET_KEY=<generate-with-openssl-rand-hex-32>
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
RATE_LIMIT_ENABLED=true
RATE_LIMIT_REQUESTS=5
RATE_LIMIT_WINDOW_SECONDS=3600
```

### Polymarket Integration

```env
POLYMARKET_BASE_URL=https://clob.polymarket.com
POLYMARKET_API_KEY=your_api_key
POLYMARKET_SECRET_KEY=your_secret_key
```

### Monitoring

```env
LOG_LEVEL=INFO                       # DEBUG, INFO, WARNING, ERROR, CRITICAL
LOG_FORMAT=json                      # json or plain
SENTRY_DSN=https://...              # Error tracking
PROMETHEUS_METRICS_ENABLED=true
PROMETHEUS_PUSH_INTERVAL=60
```

### CORS

```env
CORS_ORIGINS=http://localhost:3000,https://example.com
CORS_ALLOW_CREDENTIALS=true
CORS_ALLOW_METHODS=GET,POST,PUT,DELETE,OPTIONS,PATCH
CORS_ALLOW_HEADERS=*
```

## Database Migrations

### Using Alembic

```bash
# Create migration
alembic revision --autogenerate -m "Add new table"

# Review migration file
nano alembic/versions/001_add_new_table.py

# Apply migration
alembic upgrade head

# Rollback migration
alembic downgrade -1

# See migration history
alembic history
```

### Initial Setup

```bash
# Initialize Alembic (already done)
alembic init alembic

# Create initial migration
alembic revision --autogenerate -m "Initial schema"

# Apply it
alembic upgrade head
```

## Testing

### Run All Tests

```bash
pytest
```

### Run with Coverage

```bash
pytest --cov=app --cov-report=html
```

### Run Specific Test File

```bash
pytest tests/test_auth.py -v
```

### Run Only Unit Tests

```bash
pytest -m unit
```

### Run Only Integration Tests

```bash
pytest -m integration
```

### Generate Coverage Report

```bash
pytest --cov=app --cov-report=term-missing
```

## Troubleshooting

### Database Connection Issues

**Error**: `psycopg2.OperationalError: could not connect to server`

**Solution**:
```bash
# Verify PostgreSQL is running
psql -U postgres -c "SELECT 1"

# Check connection string in .env
DATABASE_URL=postgresql://user:password@localhost:5432/dbname

# Verify database exists
psql -U postgres -l | grep auraquant
```

### Redis Connection Issues

**Error**: `ConnectionError: Error -2 from Redis calling PING`

**Solution**:
```bash
# Verify Redis is running
redis-cli ping

# Check connection string
REDIS_URL=redis://localhost:6379

# If using Docker
docker-compose exec redis redis-cli ping
```

### Port Already in Use

**Error**: `Address already in use`

**Solution**:
```bash
# Find process using port 8000
lsof -i :8000

# Kill process
kill -9 <PID>

# Or use different port
uvicorn app.main:app --port 8001
```

### Module Import Errors

**Error**: `ModuleNotFoundError: No module named 'app'`

**Solution**:
```bash
# Ensure you're in backend directory
cd backend

# Reinstall dependencies
pip install -r requirements.txt

# Verify PYTHONPATH
export PYTHONPATH=/path/to/backend:$PYTHONPATH
```

### Environment Variables Not Loading

**Error**: Settings show default values

**Solution**:
```bash
# Verify .env file exists
ls -la .env

# Check file has correct format
cat .env

# Verify APP_ENV is set
echo $APP_ENV

# Restart server after .env changes
```

## Performance Tuning

### Database Optimization

```python
# app/db/connection.py - adjust settings:
pool_size=20          # Increase for high-concurrency
max_overflow=10       # Increase overflow capacity
pool_recycle=3600     # Recycle stale connections
```

### Worker Configuration

```bash
# Run with multiple workers
uvicorn app.main:app --workers 4 --host 0.0.0.0 --port 8000
```

### Redis Optimization

```env
# Persistence settings (docker-compose.yml)
command: redis-server --appendonly yes --appendfsync everysec
```

## Monitoring

### Health Check

```bash
curl http://localhost:8000/api/health
```

### Logs

```bash
# View application logs
tail -f logs/app.log

# Filter by level
grep "ERROR" logs/app.log

# Real-time with docker
docker-compose logs -f backend
```

### Metrics

Access Prometheus metrics:
```
http://localhost:8000/metrics
```

## Support

For issues or questions:
- Email: team@auraquant.io
- Documentation: See README.md
- API Docs: http://localhost:8000/api/docs
