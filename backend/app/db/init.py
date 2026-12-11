"""Database bootstrap: Alembic upgrade plus system reference data."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.core.config import BACKEND_ROOT, settings
from app.core.rbac import ROLE_DEFINITIONS
from app.db.models import Role
from app.db.session import SessionLocal, engine


def _alembic_config() -> Config:
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "migrations"))
    # ConfigParser interpolation requires percent signs to be doubled.
    config.set_main_option("sqlalchemy.url", settings.resolved_database_url.replace("%", "%%"))
    return config


def run_migrations() -> None:
    """Bring the configured database to the latest Alembic revision."""

    settings.ensure_directories()
    try:
        command.upgrade(_alembic_config(), "head")
    finally:
        # drop pooled connections so seeding starts from a clean, unlocked database
        engine.dispose()


def schema_version() -> str | None:
    """Return the current Alembic revision, or ``None`` before first upgrade."""

    inspector = inspect(engine)
    if "alembic_version" not in inspector.get_table_names():
        return None
    with engine.connect() as connection:
        value = connection.execute(text("SELECT version_num FROM alembic_version")).scalar()
    return str(value) if value else None


def ensure_reference_roles(session: Session) -> int:
    """Insert/repair the four bid-defined roles. Returns rows created or fixed."""

    changed = 0
    now = datetime.now(timezone.utc)
    for definition in ROLE_DEFINITIONS:
        role = session.get(Role, definition.slug.value)
        payload = {
            "slug": definition.slug,
            "label": definition.label,
            "description": definition.description,
            "scope": definition.scope,
            "permissions": list(definition.permissions),
            "is_system": True,
        }
        if role is None:
            session.add(
                Role(
                    id=definition.slug.value,
                    created_at=now,
                    updated_at=now,
                    **payload,
                )
            )
            changed += 1
            continue
        dirty = False
        for key, value in payload.items():
            if getattr(role, key) != value:
                setattr(role, key, value)
                dirty = True
        if dirty:
            role.updated_at = now
            changed += 1
    session.commit()
    return changed


def init_database(*, migrate: bool = True) -> None:
    """Create runtime directories, apply migrations and seed reference roles."""

    settings.ensure_directories()
    if migrate:
        run_migrations()
    with SessionLocal() as session:
        ensure_reference_roles(session)


def database_exists() -> bool:
    if settings.is_sqlite:
        path = Path(settings.sqlite_database_path)
        return path.exists() and path.stat().st_size > 0
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return True
