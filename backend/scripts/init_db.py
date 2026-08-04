#!/usr/bin/env python3
"""
Initialize database with tables and seed data.
Run: python scripts/init_db.py
"""

import asyncio
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import text

from app.config import get_settings
from app.db import Base
from app.db.connection import DatabaseConnection
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


async def init_db():
    """Initialize database schema and seed data."""
    db_conn = DatabaseConnection()

    try:
        # Create all tables
        logger.info("Creating database tables...")
        async with db_conn.engine.begin() as conn:
            # Create tables from SQLAlchemy models
            await conn.run_sync(Base.metadata.create_all)

        logger.info("✓ Database tables created successfully")

        # Verify tables exist
        async with db_conn.get_session() as session:
            result = await session.execute(
                text("""
                SELECT table_name 
                FROM information_schema.tables 
                WHERE table_schema = 'public'
                """)
            )
            tables = [row[0] for row in result.fetchall()]
            logger.info(f"✓ Tables in database: {', '.join(sorted(tables))}")

        logger.info("✓ Database initialization completed successfully!")

    except Exception as e:
        logger.error(f"✗ Error initializing database: {str(e)}", exc_info=True)
        raise
    finally:
        await db_conn.close()


if __name__ == "__main__":
    try:
        asyncio.run(init_db())
        logger.info("Database ready for use!")
    except Exception as e:
        logger.error(f"Fatal error: {str(e)}")
        sys.exit(1)
