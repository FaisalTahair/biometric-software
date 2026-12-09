"""Environment-driven application settings.

All mutable runtime artifacts are resolved under ``var_data/`` by default.  The
database can be moved to PostgreSQL without touching code by exporting
``DATABASE_URL`` (for example ``postgresql+psycopg://user:pass@host/db``).
"""

from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/app/core/config.py -> project root is three parents above this file.
BACKEND_ROOT: Path = Path(__file__).resolve().parents[2]
PROJECT_ROOT: Path = BACKEND_ROOT.parent

RUNTIME_SUBDIRECTORIES: tuple[str, ...] = (
    "db",
    "photos",
    "exports",
    "updates",
    "backups",
    "keys",
    "logs",
)

# Directories created eagerly so the first write never races a missing parent.
NESTED_RUNTIME_DIRECTORIES: tuple[str, ...] = (
    "photos/punch",
    "exports/artifacts",
    "updates/packages",
    "backups/snapshots",
    "logs/app",
)


class Settings(BaseSettings):
    """Typed settings loaded from environment variables and ``.env`` files."""

    model_config = SettingsConfigDict(
        env_file=(str(PROJECT_ROOT / ".env"), str(BACKEND_ROOT / ".env")),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application metadata -------------------------------------------------
    app_name: str = "Off-Device LAN Web Console API"
    app_version: str = "0.2.0"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    docs_enabled: bool = True
    console_host: str = "10.20.4.12"

    # Runtime storage ------------------------------------------------------
    var_data_dir: Path = Field(default_factory=lambda: PROJECT_ROOT / "var_data")
    database_url: str | None = None
    database_echo: bool = False
    sqlite_busy_timeout_ms: int = 5000

    # Security -------------------------------------------------------------
    secret_key: str | None = None
    access_token_expire_minutes: int = 480
    password_reset_expire_minutes: int = 30
    password_hash_iterations: int = 600_000

    # Domain ---------------------------------------------------------------
    time_zone: str = "Asia/Kolkata"
    ntp_server: str = "10.20.4.1"
    ntp_timeout_seconds: float = 1.25
    ntp_check_enabled: bool = True
    ntp_tolerance_ms: int = 500

    # HTTP -----------------------------------------------------------------
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:4173,http://127.0.0.1:4173"
    )
    cors_allow_credentials: bool = True

    @field_validator("var_data_dir", mode="before")
    @classmethod
    def _expand_var_data_dir(cls, value: object) -> object:
        if isinstance(value, str):
            return Path(value).expanduser()
        return value

    @field_validator("database_url", mode="before")
    @classmethod
    def _blank_database_url_to_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    # Derived paths --------------------------------------------------------
    @property
    def db_dir(self) -> Path:
        return self.var_data_dir / "db"

    @property
    def photos_dir(self) -> Path:
        return self.var_data_dir / "photos"

    @property
    def exports_dir(self) -> Path:
        return self.var_data_dir / "exports"

    @property
    def updates_dir(self) -> Path:
        return self.var_data_dir / "updates"

    @property
    def backups_dir(self) -> Path:
        return self.var_data_dir / "backups"

    @property
    def keys_dir(self) -> Path:
        return self.var_data_dir / "keys"

    @property
    def logs_dir(self) -> Path:
        return self.var_data_dir / "logs"

    @property
    def sqlite_database_path(self) -> Path:
        return self.db_dir / "biometric_lan.db"

    @property
    def secret_key_path(self) -> Path:
        return self.keys_dir / "app_secret.key"

    @property
    def resolved_database_url(self) -> str:
        """Return the effective SQLAlchemy URL, defaulting to var_data SQLite."""

        if self.database_url:
            return self.database_url
        # Three slashes + drive letter (C:/...) is the portable Windows form.
        return f"sqlite+pysqlite:///{self.sqlite_database_path.as_posix()}"

    @property
    def is_sqlite(self) -> bool:
        return self.resolved_database_url.startswith("sqlite")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    # Runtime helpers ------------------------------------------------------
    def ensure_directories(self) -> list[Path]:
        """Create every required ``var_data/`` directory and return the paths."""

        created: list[Path] = []
        self.var_data_dir.mkdir(parents=True, exist_ok=True)
        for relative in RUNTIME_SUBDIRECTORIES:
            path = self.var_data_dir / relative
            path.mkdir(parents=True, exist_ok=True)
            created.append(path)
        for relative in NESTED_RUNTIME_DIRECTORIES:
            path = self.var_data_dir / relative
            path.mkdir(parents=True, exist_ok=True)
            created.append(path)
        return created

    def load_secret_key(self) -> str:
        """Return the signing secret, creating a persistent key when unset."""

        if self.secret_key:
            return self.secret_key
        self.keys_dir.mkdir(parents=True, exist_ok=True)
        if self.secret_key_path.exists():
            value = self.secret_key_path.read_text(encoding="utf-8").strip()
            if value:
                return value
        value = secrets.token_urlsafe(48)
        self.secret_key_path.write_text(value, encoding="utf-8")
        try:  # Best effort POSIX permissions; Windows ACLs are managed by the OS.
            self.secret_key_path.chmod(0o600)
        except OSError:  # pragma: no cover - platform dependent
            pass
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
