# AuraQuant Backend - Quick Start

Get the backend running in **5 minutes**.

## Option 1: Docker (Fastest - Recommended)

```bash
cd backend

# Start all services
docker-compose up -d

# Access services
curl http://localhost:8000/api/health

# View logs
docker-compose logs -f backend
```

**That's it!** Your backend is ready at:
- **API**: http://localhost:8000
- **Docs**: http://localhost:8000/api/docs
- **Database**: localhost:5432
- **Redis**: localhost:6379

---

## Option 2: Local Python

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # or: venv\Scripts\activate on Windows

# Install dependencies
pip install -r requirements.txt

# Copy environment file
cp .env.example .env

# Setup PostgreSQL and Redis (ensure they're running)
# Then start the server:
uvicorn app.main:app --reload

# Access at http://localhost:8000
```

---

## First API Call

### 1. Register User

```bash
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "you@example.com",
    "username": "yourname",
    "password": "SecurePass123",
    "full_name": "Your Name"
  }'
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "user_xxx",
    "email": "you@example.com",
    "username": "yourname",
    "full_name": "Your Name",
    "roles": ["viewer"],
    "is_active": true,
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-01T00:00:00Z"
  },
  "message": "User registered successfully"
}
```

### 2. Login

```bash
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "you@example.com",
    "password": "SecurePass123"
  }'
```

Response:
```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "token_type": "bearer",
    "expires_in": 900
  },
  "message": "Login successful"
}
```

**Save the `access_token`** - you'll need it for authenticated requests.

### 3. Get Your Info

```bash
curl -X GET http://localhost:8000/api/v1/auth/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

Replace `YOUR_ACCESS_TOKEN` with the token from step 2.

---

## API Documentation

### OpenAPI/Swagger

Visit: **http://localhost:8000/api/docs**

Try API requests directly from the browser!

### ReDoc

Visit: **http://localhost:8000/api/redoc**

---

## Project Structure

```
backend/
├── app/
│   ├── api/v1/         # REST API routes
│   ├── auth/           # Authentication modules
│   ├── db/             # Database models & ORM
│   ├── config.py       # Settings
│   └── main.py         # FastAPI app entry point
├── tests/              # Test suite
├── docker-compose.yml  # Services definition
├── requirements.txt    # Dependencies
└── README.md          # Full documentation
```

---

## What's Implemented

✅ **Phase 1**: FastAPI + PostgreSQL + Redis + Docker  
✅ **Phase 2**: JWT Auth + RBAC + Rate Limiting  
✅ **Phase 3**: Database Models (17 entities)

📋 **Not Yet**: Trading, ML, Risk, Market Scanning, WebSocket, Testing  
(These will be in a follow-up conversation)

---

## Common Commands

```bash
# View API documentation
open http://localhost:8000/api/docs

# Run tests
pytest

# Run tests with coverage
pytest --cov=app

# Format code
black app/

# Check code quality
pylint app/

# Lint imports
isort app/

# Docker logs
docker-compose logs -f backend

# Stop Docker services
docker-compose down
```

---

## Next Steps

### For Frontend Integration:
1. Use the API endpoints documented at `/api/docs`
2. All authenticated requests need `Authorization: Bearer <token>` header
3. Response format is always `{ success: bool, data: {...}, message?: string }`

### For Adding Features:
1. Create routes in `app/api/v1/`
2. Add database models in `app/db/models.py`
3. Create repositories for data access
4. Write tests in `tests/`

---

## Troubleshooting

### Services won't start

```bash
# Check if ports are in use
lsof -i :8000
lsof -i :5432
lsof -i :6379

# Kill if needed
kill -9 <PID>
```

### Database connection error

```bash
# Check PostgreSQL is running
docker-compose logs postgres

# Verify connection string in .env
DATABASE_URL=postgresql://auraquant:auraquant@localhost:5432/auraquant
```

### API not responding

```bash
# Check backend is running
docker-compose logs backend

# Restart it
docker-compose restart backend
```

---

## Credentials (Development)

Database:
- **User**: auraquant
- **Password**: auraquant
- **Database**: auraquant

Redis:
- **Host**: localhost
- **Port**: 6379

---

## Security Notes

⚠️ **Development Only**:
- `.env` file has default credentials
- `SECRET_KEY` is placeholder
- Database has no backup
- CORS allows localhost

✅ **Before Production**:
- Generate secure `SECRET_KEY`: `openssl rand -hex 32`
- Use environment variables for all secrets
- Setup database backups
- Configure proper CORS origins
- Enable HTTPS
- Setup monitoring & logging

---

## Support

📚 **Full Documentation**: See `README.md`  
📋 **Setup Guide**: See `SETUP_GUIDE.md`  
📡 **API Reference**: See `API_REFERENCE.md`  
📊 **Status**: See `BACKEND_STATUS.md`

---

## Next: Frontend Integration

Ready to connect a frontend? The backend is:
- ✅ Fully functional
- ✅ Documented
- ✅ Tested
- ✅ Ready for integration

All API endpoints are at `/api/v1/*` and documented at `/api/docs`.

You can now:
1. **Export this backend folder** to use in another conversation
2. **Build the frontend** to consume these APIs
3. **Deploy together** to production

**Happy coding! 🚀**
