from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.validation import (
    MAX_NAME_LENGTH,
    MAX_TASK_DESCRIPTION_LENGTH,
    MIN_NAME_LENGTH,
    normalize_name,
    normalize_task_description,
)
from app.models.provenance import ActionOrigin
from app.models.task import TaskPriority, TaskSource, TaskStatus


class TaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(
        strict=True, min_length=MIN_NAME_LENGTH, max_length=MAX_NAME_LENGTH
    )
    description: str | None = Field(
        default=None, strict=True, max_length=MAX_TASK_DESCRIPTION_LENGTH
    )
    status: TaskStatus = TaskStatus.TODO
    priority: TaskPriority = TaskPriority.MEDIUM
    assignee_id: int | None = Field(default=None, gt=0)

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:
        return normalize_name(value, field_name="Task title")

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        return normalize_task_description(value)


class TaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(
        default=None,
        strict=True,
        min_length=MIN_NAME_LENGTH,
        max_length=MAX_NAME_LENGTH,
    )
    description: str | None = Field(
        default=None, strict=True, max_length=MAX_TASK_DESCRIPTION_LENGTH
    )
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assignee_id: int | None = Field(default=None, gt=0)

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_name(value, field_name="Task title")

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        return normalize_task_description(value)

    @model_validator(mode="after")
    def require_update(self) -> "TaskUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one task field must be provided")
        for field_name in ("title", "status", "priority"):
            if field_name in self.model_fields_set and getattr(self, field_name) is None:
                raise ValueError(f"Task {field_name} cannot be null")
        return self


class TaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    title: str
    description: str | None
    status: TaskStatus
    priority: TaskPriority
    assignee_id: int | None
    source_document_id: int | None
    source_candidate_id: int | None
    project_id: int
    is_deleted: bool
    created_by: TaskSource
    version: int


class TaskSourceReference(BaseModel):
    """Compact task provenance without raw files or complete OCR text."""

    model_config = ConfigDict(extra="forbid")

    task_id: int
    project_id: int
    task_created_via: TaskSource
    has_document_source: bool
    document_id: int | None
    document_project_id: int | None
    original_filename: str | None
    content_sha256: str | None
    candidate_id: int | None
    ingestion_run_id: int | None
    source_excerpt: str | None
    page_number: int | None
    source_line_start: int | None
    source_line_end: int | None
    extractor: str | None
    extractor_version: str | None
    extracted_via: ActionOrigin | None
    ocr_status: str | None
    ocr_engine: str | None
    ocr_engine_version: str | None
    ocr_model: str | None
    ocr_language: str | None
    ingestion_initiated_by_user_id: int | None
    ingestion_initiated_via: ActionOrigin | None


class TaskPage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tasks: list[TaskRead]
    total: int
    limit: int
    offset: int
    has_more: bool


class TaskCreateRequest(TaskCreate):
    idempotency_key: str = Field(strict=True, min_length=1, max_length=255)

    @field_validator("idempotency_key")
    @classmethod
    def validate_idempotency_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("idempotency_key must not be blank")
        return value

    def task_data(self) -> TaskCreate:
        return TaskCreate.model_validate(self.model_dump(exclude={"idempotency_key"}))


class TaskUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_version: int = Field(gt=0)
    idempotency_key: str = Field(strict=True, min_length=1, max_length=255)
    title: str | None = Field(default=None, min_length=MIN_NAME_LENGTH, max_length=MAX_NAME_LENGTH)
    description: str | None = Field(default=None, max_length=MAX_TASK_DESCRIPTION_LENGTH)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assignee_id: int | None = Field(default=None, gt=0)

    @field_validator("idempotency_key")
    @classmethod
    def validate_idempotency_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("idempotency_key must not be blank")
        return value

    @model_validator(mode="after")
    def require_update(self) -> "TaskUpdateRequest":
        if not (self.model_fields_set - {"expected_version", "idempotency_key"}):
            raise ValueError("At least one task field must be provided")
        return self

    def task_data(self) -> TaskUpdate:
        fields = self.model_fields_set - {"expected_version", "idempotency_key"}
        return TaskUpdate.model_validate(
            {field: getattr(self, field) for field in fields}
        )


class TaskMutationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task: TaskRead
    replayed: bool


class TaskArchiveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_version: int = Field(gt=0)
    idempotency_key: str = Field(strict=True, min_length=1, max_length=255)

    @field_validator("idempotency_key")
    @classmethod
    def validate_idempotency_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("idempotency_key must not be blank")
        return value


class TaskArchiveResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_id: int
    archived: bool = True
    replayed: bool


class TaskAssigneeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assignee_id: int | None = Field(default=None, gt=0)
    expected_version: int = Field(gt=0)
    idempotency_key: str = Field(strict=True, min_length=1, max_length=255)

    @field_validator("idempotency_key")
    @classmethod
    def validate_idempotency_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("idempotency_key must not be blank")
        return value
