# AuraQuant Backend - Deployment Guide

## Production Deployment

### Prerequisites

- Docker & Docker Compose
- PostgreSQL 14+
- Redis 7+
- Python 3.10+
- Min 2 CPU cores, 4GB RAM

### Environment Setup

```bash
# Copy production environment file
cp .env.example .env.prod

# Edit with production values
nano .env.prod
```

### Key Production Variables

```env
APP_ENV=production
APP_DEBUG=false
JWT_EXPIRATION_MINUTES=15
JWT_REFRESH_EXPIRATION_DAYS=7
DATABASE_URL=postgresql://user:password@postgres:5432/auraquant
REDIS_URL=redis://redis:6379
LOG_LEVEL=INFO
WORKERS=4
POLYMARKET_API_KEY=your_key_here
POLYMARKET_PRIVATE_KEY=your_private_key_here
```

### Docker Deployment

```bash
# Build production image
docker build -f Dockerfile.prod -t auraquant-backend:latest .

# Run with production compose
docker-compose -f docker-compose.prod.yml up -d

# Initialize database
docker-compose -f docker-compose.prod.yml exec web python scripts/init_db.py
docker-compose -f docker-compose.prod.yml exec web python scripts/seed_data.py

# View logs
docker-compose -f docker-compose.prod.yml logs -f web
```

### Kubernetes Deployment

```bash
# Build and push image
docker build -f Dockerfile.prod -t your-registry/auraquant:v1.0 .
docker push your-registry/auraquant:v1.0

# Apply Kubernetes manifests
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/postgres-pvc.yaml
kubectl apply -f k8s/redis-deployment.yaml
kubectl apply -f k8s/backend-deployment.yaml
kubectl apply -f k8s/backend-service.yaml

# Scale workers
kubectl scale deployment/auraquant-backend --replicas=3

# Check status
kubectl get pods -l app=auraquant-backend
kubectl logs -f deployment/auraquant-backend
```

### Vercel Deployment

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --cwd backend

# Set environment variables in Vercel dashboard
# Points to managed PostgreSQL and Redis services

# View logs
vercel logs backend
```

### Database Migrations

```bash
# Inside container
docker-compose -f docker-compose.prod.yml exec web bash

# Run migrations
alembic upgrade head

# Check status
alembic current
```

### Health Checks

```bash
# API Health
curl http://localhost:8000/api/health

# Database
curl http://localhost:8000/api/health | jq '.database'

# Cache
curl http://localhost:8000/api/health | jq '.cache'
```

### Monitoring & Logging

```bash
# View application logs
docker-compose -f docker-compose.prod.yml logs web

# View database logs
docker-compose -f docker-compose.prod.yml logs postgres

# View Redis logs
docker-compose -f docker-compose.prod.yml logs redis

# Export logs
docker-compose logs web > backend.log
```

### Security Checklist

- [ ] JWT_SECRET is strong (32+ characters)
- [ ] Database passwords are strong
- [ ] Redis has AUTH enabled
- [ ] CORS origins are restricted
- [ ] Rate limiting is configured
- [ ] HTTPS is enabled
- [ ] Database backups are scheduled
- [ ] Monitoring is set up
- [ ] Error logging is configured
- [ ] API keys are in secrets manager

### Performance Tuning

```bash
# Database connection pooling
DATABASE_POOL_SIZE=20
DATABASE_MAX_OVERFLOW=10

# Worker processes
WORKERS=4  # 2x CPU cores for sync, 1x for async

# Cache settings
CACHE_TTL_SECONDS=3600
SESSION_TIMEOUT_MINUTES=60

# WebSocket settings
WS_HEARTBEAT_INTERVAL=30
WS_PING_INTERVAL=30
```

### Rollback Procedure

```bash
# Keep previous version tagged
docker tag auraquant-backend:current auraquant-backend:previous

# Tag new version
docker tag auraquant-backend:new auraquant-backend:current

# If issues occur, rollback
docker-compose -f docker-compose.prod.yml down
docker image rm auraquant-backend:current
docker tag auraquant-backend:previous auraquant-backend:current
docker-compose -f docker-compose.prod.yml up -d
```

### Troubleshooting

**Database Connection Issues**
```bash
# Check connection
docker-compose -f docker-compose.prod.yml exec web python -c \
  "from app.db import DatabaseConnection; print(DatabaseConnection.health_check())"
```

**High Memory Usage**
```bash
# Reduce worker processes
# Increase database pool size
# Enable connection pooling
```

**Slow API Responses**
```bash
# Check database queries with EXPLAIN
# Enable query caching
# Add database indexes
# Scale horizontally with load balancing
```

### Support & Monitoring

- **Error Tracking**: Sentry integration
- **Performance**: DataDog APM
- **Logs**: CloudWatch/ELK Stack
- **Metrics**: Prometheus + Grafana
- **Alerts**: PagerDuty

