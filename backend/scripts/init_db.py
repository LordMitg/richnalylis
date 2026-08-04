#!/usr/bin/env python3
"""
Inicializa o banco de dados (cria todas as tabelas dos models).

Uso:
    python scripts/init_db.py

Funciona tanto com PostgreSQL quanto com SQLite, porque usa o inspector
do SQLAlchemy em vez de consultar information_schema (que so existe no
Postgres). O engine do projeto e SINCRONO (create_engine), por isso este
script tambem e sincrono - a versao anterior usava
`async with engine.begin()` em um engine sincrono e sempre falhava.
"""

import sys
from pathlib import Path

# Permite rodar de qualquer diretorio
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import inspect

from app.config import get_settings
from app.db import Base  # registra os models no metadata
from app.db.connection import DatabaseConnection
from app.monitoring.logger import get_logger

logger = get_logger(__name__)
settings = get_settings()


def init_db() -> None:
    """Cria o schema e lista as tabelas criadas."""
    logger.info("Conectando ao banco de dados...")
    DatabaseConnection.initialize()

    if not DatabaseConnection.health_check():
        raise RuntimeError(
            "Nao foi possivel conectar ao banco. Verifique DATABASE_URL no .env"
        )

    engine = DatabaseConnection.get_engine()

    logger.info("Criando tabelas (create_all)...")
    Base.metadata.create_all(bind=engine)

    tables = sorted(inspect(engine).get_table_names())
    logger.info(f"OK - {len(tables)} tabelas disponiveis: {', '.join(tables)}")
    logger.info("Banco de dados pronto para uso!")


if __name__ == "__main__":
    exit_code = 0
    try:
        init_db()
    except Exception as e:
        logger.error(f"Erro fatal ao inicializar o banco: {e}", exc_info=True)
        exit_code = 1
    finally:
        engine = DatabaseConnection._engine
        if engine is not None:
            engine.dispose()
    sys.exit(exit_code)
