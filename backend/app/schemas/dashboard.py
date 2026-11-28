from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models import ActionOrigin, ProjectStatus, TaskPriority, TaskSource, TaskStatus


class DashboardMetrics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    active_projects: int = Field(ge=0)
    total_projects: int = Field(ge=0)
    open_tasks: int = Field(ge=0)
    total_tasks: int = Field(ge=0)
    completed_tasks: int = Field(ge=0)
    indexed_documents: int = Field(ge=0)
    total_documents: int = Field(ge=0)


class DashboardTaskBreakdown(BaseModel):
    model_config = ConfigDict(extra="forbid")

    todo: int = Field(ge=0)
    in_process: int = Field(ge=0)
    in_review: int = Field(ge=0)
    done: int = Field(ge=0)


class DashboardProject(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int
    name: str
    status: ProjectStatus
    task_total: int = Field(ge=0)
    task_completed: int = Field(ge=0)
    progress: int = Field(ge=0, le=100)


class DashboardTask(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int
    project_id: int
    project_name: str
    title: str
    status: TaskStatus
    priority: TaskPriority
    created_by: TaskSource
    source_document_id: int | None


class DashboardActivity(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: int
    actor_user_id: int | None
    actor_name: str | None
    interface: ActionOrigin
    action: str
    target_type: str
    target_id: int | None
    outcome: str
    occurred_at: datetime


class DashboardSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    metrics: DashboardMetrics
    task_breakdown: DashboardTaskBreakdown
    projects: list[DashboardProject]
    recent_tasks: list[DashboardTask]
    activity: list[DashboardActivity]
