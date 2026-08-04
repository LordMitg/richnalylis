#!/usr/bin/env python3
"""
Seed database with initial data for development and testing.
Run: python scripts/seed_data.py
"""

import asyncio
import sys
from datetime import datetime, timedelta
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import select

from app.auth.password_manager import PasswordManager
from app.config import get_settings
from app.db import User, Market
from app.db.connection import DatabaseConnection
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


async def seed_users():
    """Create demo users."""
    db_conn = DatabaseConnection()
    password_manager = PasswordManager()

    try:
        async with db_conn.get_session() as session:
            # Check if admin user exists
            result = await session.execute(
                select(User).where(User.email == "admin@auraquant.io")
            )
            existing_admin = result.scalars().first()

            if existing_admin:
                logger.info("✓ Admin user already exists")
                return

            # Create admin user
            admin_user = User(
                email="admin@auraquant.io",
                username="admin",
                hashed_password=password_manager.hash_password("admin123"),
                full_name="Admin User",
                is_active=True,
                role="admin",
            )

            # Create trader user
            trader_user = User(
                email="trader@auraquant.io",
                username="trader",
                hashed_password=password_manager.hash_password("trader123"),
                full_name="Trader User",
                is_active=True,
                role="trader",
            )

            # Create analyst user
            analyst_user = User(
                email="analyst@auraquant.io",
                username="analyst",
                hashed_password=password_manager.hash_password("analyst123"),
                full_name="Analyst User",
                is_active=True,
                role="analyst",
            )

            session.add(admin_user)
            session.add(trader_user)
            session.add(analyst_user)

            await session.commit()
            logger.info("✓ Demo users created:")
            logger.info("  - admin@auraquant.io / admin123")
            logger.info("  - trader@auraquant.io / trader123")
            logger.info("  - analyst@auraquant.io / analyst123")

    except Exception as e:
        logger.error(f"Error seeding users: {str(e)}", exc_info=True)
        raise
    finally:
        await db_conn.close()


async def seed_markets():
    """Create demo markets."""
    db_conn = DatabaseConnection()

    try:
        async with db_conn.get_session() as session:
            # Check if markets exist
            result = await session.execute(select(Market))
            existing_markets = result.scalars().all()

            if existing_markets:
                logger.info(f"✓ Markets already exist ({len(existing_markets)} markets)")
                return

            # Create sample markets
            markets = [
                Market(
                    symbol="TRUMP-2024",
                    name="Trump 2024 Election",
                    market_type="binary",
                    description="Will Donald Trump win the 2024 presidential election?",
                    current_price=0.55,
                    liquidity=1000000.0,
                    volume_24h=500000.0,
                    created_at=datetime.utcnow(),
                ),
                Market(
                    symbol="BTC-PRICE",
                    name="Bitcoin Price",
                    market_type="continuous",
                    description="Bitcoin price prediction markets",
                    current_price=42500.0,
                    liquidity=5000000.0,
                    volume_24h=2000000.0,
                    created_at=datetime.utcnow(),
                ),
                Market(
                    symbol="ETH-PRICE",
                    name="Ethereum Price",
                    market_type="continuous",
                    description="Ethereum price prediction markets",
                    current_price=2250.0,
                    liquidity=3000000.0,
                    volume_24h=1000000.0,
                    created_at=datetime.utcnow(),
                ),
                Market(
                    symbol="RECESSION-2024",
                    name="US Recession 2024",
                    market_type="binary",
                    description="Will the US experience a recession in 2024?",
                    current_price=0.35,
                    liquidity=2000000.0,
                    volume_24h=800000.0,
                    created_at=datetime.utcnow(),
                ),
            ]

            for market in markets:
                session.add(market)

            await session.commit()
            logger.info(f"✓ Created {len(markets)} sample markets")

    except Exception as e:
        logger.error(f"Error seeding markets: {str(e)}", exc_info=True)
        raise
    finally:
        await db_conn.close()


async def main():
    """Run all seed operations."""
    logger.info("Starting database seeding...")
    try:
        await seed_users()
        await seed_markets()
        logger.info("✓ Database seeding completed successfully!")
    except Exception as e:
        logger.error(f"Fatal error during seeding: {str(e)}")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
