from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, status

from app.core.managers.projects import BusinessRequiredError, ProjectNotFoundError
from app.core.managers.tasks import AssigneeNotFoundError, TaskNotFoundError
from app.core.services.mcp_mutations import (
    IdempotencyConflictError,
    IdempotencyInProgressError,
    MutationVersionConflictError,
)
from app.deps import SessionDep, TaskManagerDep, WebPrincipalDep
from app.models import TaskPriority, TaskStatus
from app.schemas.task import (
    TaskArchiveRequest,
    TaskArchiveResult,
    TaskAssigneeRequest,
    TaskCreateRequest,
    TaskMutationResult,
    TaskPage,
    TaskRead,
    TaskSourceReference,
    TaskUpdateRequest,
)

router = APIRouter()
ProjectId = Annotated[int, Path(gt=0)]
TaskId = Annotated[int, Path(gt=0)]


def _raise_http_error(error: ValueError) -> None:
    if isinstance(error, BusinessRequiredError):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=str(error)
        ) from error
    if isinstance(error, (ProjectNotFoundError, TaskNotFoundError)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(error)
        ) from error
    if isinstance(error, AssigneeNotFoundError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)
        ) from error
    if isinstance(error, MutationVersionConflictError):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "conflict",
                "message": (
                    "This task changed elsewhere. Reload the latest version "
                    "before saving again."
                ),
                "current_version": error.current_version,
            },
        ) from error
    if isinstance(error, IdempotencyInProgressError):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "request_in_progress", "message": str(error), "retryable": True},
            headers={"Retry-After": "1"},
        ) from error
    if isinstance(error, IdempotencyConflictError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "idempotency_key_reused", "message": str(error)},
        ) from error
    raise error


@router.get("", response_model=TaskPage)
async def list_tasks(
    project_id: ProjectId,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: TaskManagerDep,
    task_status: Annotated[TaskStatus | None, Query(alias="status")] = None,
    priority: TaskPriority | None = None,
    assignee_id: Annotated[int | None, Query(gt=0)] = None,
    query: Annotated[str | None, Query(max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    sort_by: Literal["id", "title", "status", "priority"] = "id",
    sort_order: Literal["asc", "desc"] = "desc",
) -> TaskPage:
    try:
        tasks, total = await manager.list_tasks_page_for_principal(
            session,
            principal,
            project_id,
            status=task_status,
            priority=priority,
            assignee_id=assignee_id,
            query=query.strip() if query and query.strip() else None,
            limit=limit,
            offset=offset,
            sort_by=sort_by,
            descending=sort_order == "desc",
        )
    except (BusinessRequiredError, ProjectNotFoundError, AssigneeNotFoundError) as error:
        _raise_http_error(error)
    return TaskPage(
        tasks=[TaskRead.model_validate(task) for task in tasks],
        total=total,
        limit=limit,
        offset=offset,
        has_more=offset + len(tasks) < total,
    )


@router.post("", response_model=TaskMutationResult, status_code=status.HTTP_201_CREATED)
async def create_task(
    project_id: ProjectId,
    data: TaskCreateRequest,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: TaskManagerDep,
) -> TaskMutationResult:
    try:
        result = await manager.create_task_for_principal(
            session, principal, project_id, data.task_data(), data.idempotency_key
        )
    except (
        BusinessRequiredError,
        ProjectNotFoundError,
        AssigneeNotFoundError,
        IdempotencyConflictError,
        IdempotencyInProgressError,
    ) as error:
        _raise_http_error(error)
    return TaskMutationResult(
        task=TaskRead.model_validate(result.entity), replayed=result.replayed
    )


@router.get("/{task_id}", response_model=TaskRead)
async def get_task(
    project_id: ProjectId,
    task_id: TaskId,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: TaskManagerDep,
) -> TaskRead:
    try:
        task = await manager.get_task_for_principal(
            session, principal, project_id, task_id
        )
    except (
        BusinessRequiredError,
        TaskNotFoundError,
    ) as error:
        _raise_http_error(error)
    return TaskRead.model_validate(task)


@router.get("/{task_id}/source", response_model=TaskSourceReference)
async def get_task_source(
    project_id: ProjectId,
    task_id: TaskId,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: TaskManagerDep,
) -> TaskSourceReference:
    try:
        reference = await manager.get_source_reference_for_principal(
            session, principal, project_id, task_id
        )
    except (BusinessRequiredError, TaskNotFoundError) as error:
        _raise_http_error(error)
    document = reference.document
    candidate = reference.candidate
    text = reference.document_text
    run = reference.ingestion_run
    return TaskSourceReference(
        task_id=reference.task.id,
        project_id=reference.task.project_id,
        task_created_via=reference.task.created_by,
        has_document_source=document is not None,
        document_id=document.id if document else None,
        document_project_id=document.project_id if document else None,
        original_filename=document.original_filename if document else None,
        content_sha256=document.content_sha256 if document else None,
        candidate_id=candidate.id if candidate else None,
        ingestion_run_id=run.id if run else None,
        source_excerpt=candidate.source_excerpt if candidate else None,
        page_number=candidate.page_number if candidate else None,
        source_line_start=candidate.source_line_start if candidate else None,
        source_line_end=candidate.source_line_end if candidate else None,
        extractor=candidate.extractor if candidate else None,
        extractor_version=candidate.extractor_version if candidate else None,
        extracted_via=candidate.extracted_via if candidate else None,
        ocr_status=(text.status.value if text else run.ocr_status.value if run else None),
        ocr_engine=text.engine if text else None,
        ocr_engine_version=text.engine_version if text else None,
        ocr_model=text.model if text else None,
        ocr_language=text.language if text else None,
        ingestion_initiated_by_user_id=run.requested_by_user_id if run else None,
        ingestion_initiated_via=run.initiated_via if run else None,
    )


@router.patch("/{task_id}", response_model=TaskMutationResult)
async def update_task(
    project_id: ProjectId,
    task_id: TaskId,
    data: TaskUpdateRequest,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: TaskManagerDep,
) -> TaskMutationResult:
    try:
        result = await manager.update_task_for_principal(
            session,
            principal,
            project_id,
            task_id,
            data.task_data(),
            data.expected_version,
            data.idempotency_key,
        )
    except (
        BusinessRequiredError,
        TaskNotFoundError,
        AssigneeNotFoundError,
        MutationVersionConflictError,
        IdempotencyConflictError,
        IdempotencyInProgressError,
    ) as error:
        _raise_http_error(error)
    return TaskMutationResult(
        task=TaskRead.model_validate(result.entity), replayed=result.replayed
    )


@router.delete("/{task_id}", response_model=TaskArchiveResult)
async def dismiss_task(
    project_id: ProjectId,
    task_id: TaskId,
    data: TaskArchiveRequest,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: TaskManagerDep,
) -> TaskArchiveResult:
    try:
        replayed = await manager.archive_task_for_principal(
            session,
            principal,
            project_id,
            task_id,
            data.expected_version,
            data.idempotency_key,
        )
    except (
        BusinessRequiredError,
        TaskNotFoundError,
        MutationVersionConflictError,
        IdempotencyConflictError,
        IdempotencyInProgressError,
    ) as error:
        _raise_http_error(error)
    return TaskArchiveResult(task_id=task_id, replayed=replayed)


@router.put("/{task_id}/assignee", response_model=TaskMutationResult)
async def assign_task(
    project_id: ProjectId,
    task_id: TaskId,
    data: TaskAssigneeRequest,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: TaskManagerDep,
) -> TaskMutationResult:
    try:
        result = await manager.assign_task_for_principal(
            session,
            principal,
            project_id,
            task_id,
            data.assignee_id,
            data.expected_version,
            data.idempotency_key,
        )
    except (
        BusinessRequiredError,
        TaskNotFoundError,
        AssigneeNotFoundError,
        MutationVersionConflictError,
        IdempotencyConflictError,
        IdempotencyInProgressError,
    ) as error:
        _raise_http_error(error)
    return TaskMutationResult(
        task=TaskRead.model_validate(result.entity), replayed=result.replayed
    )
