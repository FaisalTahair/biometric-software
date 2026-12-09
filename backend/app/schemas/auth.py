"""Auth and session request bodies."""

from __future__ import annotations

from pydantic import AliasChoices, Field

from app.schemas.common import ApiModel


class LoginRequest(ApiModel):
    identifier: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=255)


class ForgotPasswordRequest(ApiModel):
    identifier: str = Field(min_length=1, max_length=255)


class ResetPasswordRequest(ApiModel):
    token: str = Field(min_length=8, max_length=255)
    new_password: str = Field(
        min_length=10,
        max_length=255,
        validation_alias=AliasChoices("newPassword", "new_password"),
    )
