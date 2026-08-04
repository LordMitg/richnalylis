#!/bin/bash

# AuraQuant Backend Setup Script
# Complete setup for development and production environments

set -e

echo "=========================================="
echo "AuraQuant Backend - Setup Script"
echo "=========================================="
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check Python version
echo -e "${YELLOW}Checking Python version...${NC}"
PYTHON_VERSION=$(python3 --version 2>&1 | awk '{print $2}')
REQUIRED_VERSION="3.10"

if ! python3 -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)"; then
    echo -e "${RED}✗ Python 3.10+ is required. Found: $PYTHON_VERSION${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Python $PYTHON_VERSION${NC}"
echo ""

# Create virtual environment
echo -e "${YELLOW}Creating virtual environment...${NC}"
if [ ! -d "venv" ]; then
    python3 -m venv venv
    echo -e "${GREEN}✓ Virtual environment created${NC}"
else
    echo -e "${GREEN}✓ Virtual environment already exists${NC}"
fi
echo ""

# Activate virtual environment
echo -e "${YELLOW}Activating virtual environment...${NC}"
source venv/bin/activate
echo -e "${GREEN}✓ Virtual environment activated${NC}"
echo ""

# Upgrade pip
echo -e "${YELLOW}Upgrading pip...${NC}"
pip install --upgrade pip setuptools wheel -q
echo -e "${GREEN}✓ Pip upgraded${NC}"
echo ""

# Install dependencies
echo -e "${YELLOW}Installing dependencies...${NC}"
pip install -r requirements.txt
echo -e "${GREEN}✓ Dependencies installed${NC}"
echo ""

# Copy .env.example to .env if not exists
echo -e "${YELLOW}Setting up environment variables...${NC}"
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo -e "${GREEN}✓ .env file created from .env.example${NC}"
    echo -e "${YELLOW}⚠ Please update .env with your configuration${NC}"
else
    echo -e "${GREEN}✓ .env file already exists${NC}"
fi
echo ""

# Database setup
echo -e "${YELLOW}Database Setup Options:${NC}"
echo "1) Docker (PostgreSQL + Redis) - Recommended"
echo "2) Existing database (configure in .env)"
read -p "Choose option (1 or 2): " db_option

if [ "$db_option" = "1" ]; then
    echo -e "${YELLOW}Starting Docker containers...${NC}"
    
    if ! command -v docker &> /dev/null; then
        echo -e "${RED}✗ Docker not found. Please install Docker first.${NC}"
        exit 1
    fi
    
    docker-compose up -d
    echo -e "${GREEN}✓ Docker containers started${NC}"
    echo -e "${YELLOW}⏳ Waiting for PostgreSQL to be ready...${NC}"
    sleep 5
fi
echo ""

# Run migrations
echo -e "${YELLOW}Running database migrations...${NC}"
if command -v alembic &> /dev/null; then
    alembic upgrade head
    echo -e "${GREEN}✓ Migrations completed${NC}"
else
    echo -e "${YELLOW}⚠ Alembic not found. Skipping migrations.${NC}"
fi
echo ""

# Run tests
echo -e "${YELLOW}Running tests...${NC}"
pytest tests/ -v --tb=short
echo -e "${GREEN}✓ Tests completed${NC}"
echo ""

# Display next steps
echo -e "${GREEN}=========================================="
echo "Setup Complete!"
echo "==========================================${NC}"
echo ""
echo -e "${YELLOW}Next Steps:${NC}"
echo "1. Update .env with your configuration"
echo "2. Start development server: uvicorn app.main:app --reload"
echo "3. Visit http://localhost:8000/api/docs for API documentation"
echo ""
echo -e "${YELLOW}Useful Commands:${NC}"
echo "- pytest tests/ -v                  # Run all tests"
echo "- pytest tests/ -v -k test_auth     # Run specific tests"
echo "- docker-compose logs -f            # View Docker logs"
echo "- docker-compose down               # Stop containers"
echo ""
