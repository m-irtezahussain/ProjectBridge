from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    ActionOrigin,
    AuditEvent,
    Document,
    DocumentStatus,
    Project,
    ProjectStatus,
    Task,
    TaskPriority,
    TaskSource,
    TaskStatus,
    User,
)


@dataclass(frozen=True)
class DashboardProjectRecord:
    id: int
    name: str
    status: ProjectStatus
    task_total: int
    task_completed: int


@dataclass(frozen=True)
class DashboardTaskRecord:
    id: int
    project_id: int
    project_name: str
    title: str
    status: TaskStatus
    priority: TaskPriority
    created_by: TaskSource
    source_document_id: int | None


@dataclass(frozen=True)
class DashboardActivityRecord:
    id: int
    actor_user_id: int | None
    actor_name: str | None
    interface: ActionOrigin
    action: str
    target_type: str
    target_id: int | None
    outcome: str
    occurred_at: datetime


@dataclass(frozen=True)
class DashboardRecord:
    project_counts: dict[ProjectStatus, int]
    task_counts: dict[TaskStatus, int]
    document_counts: dict[DocumentStatus, int]
    projects: list[DashboardProjectRecord]
    recent_tasks: list[DashboardTaskRecord]
    activity: list[DashboardActivityRecord]


class DashboardRepository:
    """Read-only tenant-scoped dashboard aggregates."""

    async def get_summary(
        self, session: AsyncSession, business_id: int
    ) -> DashboardRecord:
        project_rows = await session.execute(
            select(Project.status, func.count(Project.id))
            .where(Project.business_id == business_id, Project.deleted_at.is_(None))
            .group_by(Project.status)
        )
        task_rows = await session.execute(
            select(Task.status, func.count(Task.id))
            .join(Project, Task.project_id == Project.id)
            .where(
                Project.business_id == business_id,
                Project.deleted_at.is_(None),
                Task.is_deleted.is_(False),
            )
            .group_by(Task.status)
        )
        document_rows = await session.execute(
            select(Document.status, func.count(Document.id))
            .where(Document.business_id == business_id)
            .group_by(Document.status)
        )
        project_health_rows = await session.execute(
            select(
                Project.id,
                Project.name,
                Project.status,
                func.count(Task.id),
                func.coalesce(
                    func.sum(case((Task.status == TaskStatus.DONE, 1), else_=0)),
                    0,
                ),
            )
            .outerjoin(
                Task,
                (Task.project_id == Project.id) & Task.is_deleted.is_(False),
            )
            .where(Project.business_id == business_id, Project.deleted_at.is_(None))
            .group_by(Project.id)
            .order_by(Project.id.desc())
            .limit(5)
        )
        recent_task_rows = await session.execute(
            select(
                Task.id,
                Task.project_id,
                Project.name,
                Task.title,
                Task.status,
                Task.priority,
                Task.created_by,
                Task.source_document_id,
            )
            .join(Project, Task.project_id == Project.id)
            .where(
                Project.business_id == business_id,
                Project.deleted_at.is_(None),
                Task.is_deleted.is_(False),
                Task.status != TaskStatus.DONE,
            )
            .order_by(Task.id.desc())
            .limit(4)
        )
        activity_rows = await session.execute(
            select(AuditEvent, User.full_name)
            .outerjoin(User, AuditEvent.actor_user_id == User.id)
            .where(
                AuditEvent.business_id == business_id,
                AuditEvent.action != "audit.query",
            )
            .order_by(AuditEvent.id.desc())
            .limit(5)
        )
        return DashboardRecord(
            project_counts={status: int(count) for status, count in project_rows},
            task_counts={status: int(count) for status, count in task_rows},
            document_counts={status: int(count) for status, count in document_rows},
            projects=[
                DashboardProjectRecord(
                    id=row[0],
                    name=row[1],
                    status=row[2],
                    task_total=int(row[3]),
                    task_completed=int(row[4]),
                )
                for row in project_health_rows
            ],
            recent_tasks=[DashboardTaskRecord(*row) for row in recent_task_rows],
            activity=[
                DashboardActivityRecord(
                    id=event.id,
                    actor_user_id=event.actor_user_id,
                    actor_name=actor_name,
                    interface=event.interface,
                    action=event.action,
                    target_type=event.target_type,
                    target_id=event.target_id,
                    outcome=event.outcome,
                    occurred_at=event.occurred_at,
                )
                for event, actor_name in activity_rows
            ],
        )
