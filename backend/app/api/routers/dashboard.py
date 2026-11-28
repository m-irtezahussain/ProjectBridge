from fastapi import APIRouter

from app.deps import DashboardManagerDep, SessionDep, WebPrincipalDep
from app.models import DocumentStatus, ProjectStatus, TaskStatus
from app.schemas.dashboard import (
    DashboardActivity,
    DashboardMetrics,
    DashboardProject,
    DashboardSummary,
    DashboardTask,
    DashboardTaskBreakdown,
)

router = APIRouter()


@router.get("", response_model=DashboardSummary)
async def get_dashboard(
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: DashboardManagerDep,
) -> DashboardSummary:
    record = await manager.get_for_principal(session, principal)
    total_projects = sum(record.project_counts.values())
    completed_tasks = record.task_counts.get(TaskStatus.DONE, 0)
    total_tasks = sum(record.task_counts.values())
    return DashboardSummary(
        metrics=DashboardMetrics(
            active_projects=(
                record.project_counts.get(ProjectStatus.ACTIVE, 0)
                + record.project_counts.get(ProjectStatus.AT_RISK, 0)
            ),
            total_projects=total_projects,
            open_tasks=total_tasks - completed_tasks,
            total_tasks=total_tasks,
            completed_tasks=completed_tasks,
            indexed_documents=(
                record.document_counts.get(DocumentStatus.AVAILABLE, 0)
                + record.document_counts.get(DocumentStatus.DUPLICATE, 0)
            ),
            total_documents=sum(record.document_counts.values()),
        ),
        task_breakdown=DashboardTaskBreakdown(
            todo=record.task_counts.get(TaskStatus.TODO, 0),
            in_process=record.task_counts.get(TaskStatus.IN_PROCESS, 0),
            in_review=record.task_counts.get(TaskStatus.IN_REVIEW, 0),
            done=completed_tasks,
        ),
        projects=[
            DashboardProject(
                id=item.id,
                name=item.name,
                status=item.status,
                task_total=item.task_total,
                task_completed=item.task_completed,
                progress=(
                    round(item.task_completed / item.task_total * 100)
                    if item.task_total
                    else 0
                ),
            )
            for item in record.projects
        ],
        recent_tasks=[
            DashboardTask.model_validate(item, from_attributes=True)
            for item in record.recent_tasks
        ],
        activity=[
            DashboardActivity.model_validate(item, from_attributes=True)
            for item in record.activity
        ],
    )
