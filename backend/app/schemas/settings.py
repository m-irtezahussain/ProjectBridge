from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.validation import (
    MAX_NAME_LENGTH,
    MAX_PASSWORD_LENGTH,
    MIN_NAME_LENGTH,
    MIN_PASSWORD_LENGTH,
    normalize_name,
    validate_password,
)
from app.models import ActionOrigin


class AccountSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: int
    full_name: str
    email: str
    workspace_id: int
    workspace_name: str


class MCPGrantSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    client_id: str
    client_name: str
    resource: str
    scopes: list[str]
    created_at: datetime
    revoked_at: datetime | None


class NotificationSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int
    action: str
    outcome: str
    interface: ActionOrigin
    target_type: str
    target_id: int | None
    occurred_at: datetime


class SettingsOverview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    account: AccountSettings
    grants: list[MCPGrantSettings]
    notifications: list[NotificationSettings]


class AccountSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(
        default=None, strict=True, min_length=MIN_NAME_LENGTH, max_length=MAX_NAME_LENGTH
    )
    workspace_name: str | None = Field(
        default=None, strict=True, min_length=MIN_NAME_LENGTH, max_length=MAX_NAME_LENGTH
    )

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str | None) -> str | None:
        return normalize_name(value, field_name="Full name") if value is not None else None

    @field_validator("workspace_name")
    @classmethod
    def normalize_workspace_name(cls, value: str | None) -> str | None:
        return normalize_name(value, field_name="Workspace name") if value is not None else None

    @model_validator(mode="after")
    def require_change(self) -> "AccountSettingsUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one account field must be provided")
        return self


class PasswordChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(
        strict=True, min_length=1, max_length=MAX_PASSWORD_LENGTH
    )
    new_password: str = Field(
        strict=True, min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH
    )

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return validate_password(value)


class GrantRevocationResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    grant_id: str
    revoked: bool = True


class NotificationListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    notifications: list[NotificationSettings]
