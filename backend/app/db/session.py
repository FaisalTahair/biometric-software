"""Database session factory and FastAPI dependency."""

from __future__ import annotations

import sqlite3
from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.db.base import Base  # noqa: F401  (re-exported for callers)
from app.db import models as _models  # noqa: F401  (register mappers)

settings.ensure_directories()


def _build_engine() -> Engine:
    connect_args: dict[str, object] = {}
    if settings.is_sqlite:
        connect_args = {
            "check_same_thread": False,
            "timeout": settings.sqlite_busy_timeout_ms / 1000,
        }
    engine = create_engine(
        settings.resolved_database_url,
        echo=settings.database_echo,
        future=True,
        pool_pre_ping=True,
        connect_args=connect_args,
    )

    if settings.is_sqlite:

        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_connection, _connection_record) -> None:  # type: ignore[no-untyped-def]
            cursor = dbapi_connection.cursor()
            try:
                # busy_timeout first so later pragmas wait on locks instead of failing fast
                cursor.execute(f"PRAGMA busy_timeout={settings.sqlite_busy_timeout_ms}")
                cursor.execute("PRAGMA foreign_keys=ON")
                cursor.execute("PRAGMA synchronous=NORMAL")
                try:
                    current = cursor.execute("PRAGMA journal_mode").fetchone()
                    if not current or str(current[0]).lower() != "wal":
                        cursor.execute("PRAGMA journal_mode=WAL")
                except sqlite3.OperationalError:
                    pass  # locked database: keep the current journal mode rather than aborting
            finally:
                cursor.close()

    return engine


engine: Engine = _build_engine()
SessionLocal = sessionmaker(
    bind=engine,
    class_=Session,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a request-scoped session."""

    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
