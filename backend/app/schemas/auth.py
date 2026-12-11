"""Auth and session request bodies."""

from __future__ import annotations

from typing import Any

from pydantic import AliasChoices, Field, field_validator

from app.schemas.common import ApiModel, stripped


def _trim_required(value: Any, label: str) -> Any:
    if not isinstance(value, str):
        return value
    cleaned = stripped(value)
    if not cleaned:
        raise ValueError(f"{label} must not be blank.")
    return cleaned


class LoginRequest(ApiModel):
    identifier: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=255)

    @field_validator("identifier", mode="before")
    @classmethod
    def _strip_identifier(cls, value: Any) -> Any:
        return _trim_required(value, "Identifier")

    @field_validator("password")
    @classmethod
    def _require_password(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Password must not be blank.")
        return value


class ForgotPasswordRequest(ApiModel):
    identifier: str = Field(min_length=1, max_length=255)

    @field_validator("identifier", mode="before")
    @classmethod
    def _strip_identifier(cls, value: Any) -> Any:
        return _trim_required(value, "Identifier")


class ResetPasswordRequest(ApiModel):
    token: str = Field(min_length=8, max_length=255)
    new_password: str = Field(
        min_length=10,
        max_length=255,
        validation_alias=AliasChoices("newPassword", "new_password"),
    )

    @field_validator("token", mode="before")
    @classmethod
    def _strip_token(cls, value: Any) -> Any:
        return _trim_required(value, "Token")

    @field_validator("new_password")
    @classmethod
    def _require_new_password(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("New password must not be blank.")
        return value
