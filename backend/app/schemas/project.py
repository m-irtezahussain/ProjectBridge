from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.validation import (
    MAX_NAME_LENGTH,
    MAX_PROJECT_DESCRIPTION_LENGTH,
    MIN_NAME_LENGTH,
    normalize_name,
    normalize_project_description,
)
from app.models.project import ProjectStatus


class ProjectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(
        strict=True, min_length=MIN_NAME_LENGTH, max_length=MAX_NAME_LENGTH
    )
    description: str | None = Field(
        default=None,
        strict=True,
        max_length=MAX_PROJECT_DESCRIPTION_LENGTH,
    )
    status: ProjectStatus = ProjectStatus.PLANNING

    @field_validator("name")
    @classmethod
    def normalize_project_name(cls, value: str) -> str:
        return normalize_name(value, field_name="Project name")

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        return normalize_project_description(value)


class ProjectUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(
        default=None,
        strict=True,
        min_length=MIN_NAME_LENGTH,
        max_length=MAX_NAME_LENGTH,
    )
    status: ProjectStatus | None = None
    description: str | None = Field(
        default=None,
        strict=True,
        max_length=MAX_PROJECT_DESCRIPTION_LENGTH,
    )

    @field_validator("name")
    @classmethod
    def normalize_project_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_name(value, field_name="Project name")

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        return normalize_project_description(value)

    @model_validator(mode="after")
    def require_update(self) -> "ProjectUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one project field must be provided")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("Project name cannot be null")
        if "status" in self.model_fields_set and self.status is None:
            raise ValueError("Project status cannot be null")
        return self


class ProjectRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    name: str
    description: str | None
    business_id: int
    status: ProjectStatus
    version: int


class ProjectPage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projects: list[ProjectRead]
    total: int
    limit: int
    offset: int
    has_more: bool


class ProjectCreateRequest(ProjectCreate):
    idempotency_key: str = Field(strict=True, min_length=1, max_length=255)

    @field_validator("idempotency_key")
    @classmethod
    def validate_idempotency_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("idempotency_key must not be blank")
        return value

    def project_data(self) -> ProjectCreate:
        return ProjectCreate.model_validate(
            self.model_dump(exclude={"idempotency_key"})
        )


class ProjectUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_version: int = Field(gt=0)
    idempotency_key: str = Field(strict=True, min_length=1, max_length=255)
    name: str | None = Field(default=None, min_length=MIN_NAME_LENGTH, max_length=MAX_NAME_LENGTH)
    description: str | None = Field(default=None, max_length=MAX_PROJECT_DESCRIPTION_LENGTH)
    status: ProjectStatus | None = None

    @field_validator("idempotency_key")
    @classmethod
    def validate_idempotency_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("idempotency_key must not be blank")
        return value

    @model_validator(mode="after")
    def require_update(self) -> "ProjectUpdateRequest":
        if not (self.model_fields_set - {"expected_version", "idempotency_key"}):
            raise ValueError("At least one project field must be provided")
        return self

    def project_data(self) -> ProjectUpdate:
        fields = self.model_fields_set - {"expected_version", "idempotency_key"}
        return ProjectUpdate.model_validate(
            {field: getattr(self, field) for field in fields}
        )


class ProjectMutationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project: ProjectRead
    replayed: bool


class ProjectArchiveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_version: int = Field(gt=0)
    idempotency_key: str = Field(strict=True, min_length=1, max_length=255)

    @field_validator("idempotency_key")
    @classmethod
    def validate_idempotency_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("idempotency_key must not be blank")
        return value


class ProjectArchiveResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_id: int
    archived: bool = True
    replayed: bool
