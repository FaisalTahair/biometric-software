"""Password, token and clock helpers.

Password hashing uses the standard-library PBKDF2-HMAC-SHA256 implementation so
the foundation installs without a native crypto wheel.  The stored format is
``pbkdf2_sha256$<iterations>$<salt_hex>$<digest_hex>`` and is upgradeable later
without changing the ``password_hash`` column type.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timezone

from app.core.config import settings

_ALGORITHM = "pbkdf2_sha256"
_SALT_BYTES = 16


def utcnow() -> datetime:
    """Timezone-aware UTC now (stored with ``DateTime(timezone=True)``)."""

    return datetime.now(timezone.utc)


def hash_password(password: str, *, iterations: int | None = None) -> str:
    if not password:
        raise ValueError("Password must not be empty.")
    rounds = iterations or settings.password_hash_iterations
    salt = secrets.token_bytes(_SALT_BYTES)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds)
    return f"{_ALGORITHM}${rounds}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, rounds_raw, salt_hex, digest_hex = stored_hash.split("$", 3)
        if algorithm != _ALGORITHM:
            return False
        rounds = int(rounds_raw)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except (ValueError, TypeError):
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds)
    return hmac.compare_digest(candidate, expected)


def password_needs_rehash(stored_hash: str) -> bool:
    try:
        algorithm, rounds_raw, _, _ = stored_hash.split("$", 3)
        return algorithm != _ALGORITHM or int(rounds_raw) < settings.password_hash_iterations
    except (ValueError, TypeError):
        return True


def hash_token(raw_token: str) -> str:
    """Hash a bearer/reset token before persisting it."""

    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_token(prefix: str, *, nbytes: int = 32) -> tuple[str, str, str]:
    """Return ``(raw_token, token_hash, masked_token)``.

    Only the raw token is ever shown to the caller; the database stores the
    digest and a masked display value.
    """

    raw = f"{prefix}_{secrets.token_urlsafe(nbytes)}"
    masked = f"{prefix}_••••••••{raw[-4:]}"
    return raw, hash_token(raw), masked


def constant_time_compare(left: str, right: str) -> bool:
    return hmac.compare_digest(left, right)
