"""Filesystem path guards for artifacts stored under ``var_data/``."""

from __future__ import annotations

from pathlib import Path

from app.core.exceptions import ValidationError


def safe_artifact_path(base: Path, file_name: str) -> Path:
    """Resolve ``file_name`` under ``base`` or reject any escape attempt."""

    if not file_name or Path(file_name).is_absolute():
        raise ValidationError("Invalid artifact file name.")
    candidate = (base / file_name).resolve()
    root = base.resolve()
    if candidate == root or not candidate.is_relative_to(root):
        raise ValidationError("Artifact file name escapes its storage directory.")
    return candidate
