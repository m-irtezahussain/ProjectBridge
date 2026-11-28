from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, status

from app.core.managers.projects import BusinessRequiredError, ProjectNotFoundError
from app.core.services.mcp_mutations import (
    IdempotencyConflictError,
    IdempotencyInProgressError,
    MutationVersionConflictError,
)
from app.deps import ProjectManagerDep, SessionDep, WebPrincipalDep
from app.models import ProjectStatus
from app.schemas.project import (
    ProjectArchiveRequest,
    ProjectArchiveResult,
    ProjectCreateRequest,
    ProjectMutationResult,
    ProjectPage,
    ProjectRead,
    ProjectUpdateRequest,
)

router = APIRouter()
ProjectId = Annotated[int, Path(gt=0)]


def _raise_http_error(error: ValueError) -> None:
    if isinstance(error, BusinessRequiredError):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(error),
        ) from error
    if isinstance(error, ProjectNotFoundError):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(error),
        ) from error
    if isinstance(error, MutationVersionConflictError):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "conflict",
                "message": (
                    "This project changed elsewhere. Reload the latest version "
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


@router.get("", response_model=ProjectPage)
async def list_projects(
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: ProjectManagerDep,
    project_status: Annotated[ProjectStatus | None, Query(alias="status")] = None,
    query: Annotated[str | None, Query(max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 24,
    offset: Annotated[int, Query(ge=0)] = 0,
    sort_by: Literal["id", "name", "status"] = "id",
    sort_order: Literal["asc", "desc"] = "desc",
) -> ProjectPage:
    try:
        projects, total = await manager.list_projects_page_for_principal(
            session,
            principal,
            status=project_status,
            query=query.strip() if query and query.strip() else None,
            limit=limit,
            offset=offset,
            sort_by=sort_by,
            descending=sort_order == "desc",
        )
    except BusinessRequiredError as error:
        _raise_http_error(error)
    return ProjectPage(
        projects=[ProjectRead.model_validate(project) for project in projects],
        total=total,
        limit=limit,
        offset=offset,
        has_more=offset + len(projects) < total,
    )


@router.post("", response_model=ProjectMutationResult, status_code=status.HTTP_201_CREATED)
async def create_project(
    data: ProjectCreateRequest,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: ProjectManagerDep,
) -> ProjectMutationResult:
    try:
        result = await manager.create_project_for_principal(
            session, principal, data.project_data(), data.idempotency_key
        )
    except (BusinessRequiredError, IdempotencyConflictError, IdempotencyInProgressError) as error:
        _raise_http_error(error)
    return ProjectMutationResult(
        project=ProjectRead.model_validate(result.entity), replayed=result.replayed
    )


@router.get("/{project_id}", response_model=ProjectRead)
async def get_project(
    project_id: ProjectId,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: ProjectManagerDep,
) -> ProjectRead:
    try:
        project = await manager.get_project_for_principal(session, principal, project_id)
    except (BusinessRequiredError, ProjectNotFoundError) as error:
        _raise_http_error(error)
    return ProjectRead.model_validate(project)


@router.patch("/{project_id}", response_model=ProjectMutationResult)
async def update_project(
    project_id: ProjectId,
    data: ProjectUpdateRequest,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: ProjectManagerDep,
) -> ProjectMutationResult:
    try:
        result = await manager.update_project_for_principal(
            session,
            principal,
            project_id,
            data.project_data(),
            data.expected_version,
            data.idempotency_key,
        )
    except (
        BusinessRequiredError,
        ProjectNotFoundError,
        MutationVersionConflictError,
        IdempotencyConflictError,
        IdempotencyInProgressError,
    ) as error:
        _raise_http_error(error)
    return ProjectMutationResult(
        project=ProjectRead.model_validate(result.entity), replayed=result.replayed
    )


@router.delete("/{project_id}", response_model=ProjectArchiveResult)
async def dismiss_project(
    project_id: ProjectId,
    data: ProjectArchiveRequest,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: ProjectManagerDep,
) -> ProjectArchiveResult:
    try:
        replayed = await manager.archive_project_for_principal(
            session,
            principal,
            project_id,
            data.expected_version,
            data.idempotency_key,
        )
    except (
        BusinessRequiredError,
        ProjectNotFoundError,
        MutationVersionConflictError,
        IdempotencyConflictError,
        IdempotencyInProgressError,
    ) as error:
        _raise_http_error(error)
    return ProjectArchiveResult(project_id=project_id, replayed=replayed)
