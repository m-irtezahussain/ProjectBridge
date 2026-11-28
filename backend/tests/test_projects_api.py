from collections.abc import AsyncIterator

from httpx import ASGITransport, AsyncClient

from app.core.services.mcp_auth import AuthenticatedPrincipal
from app.core.services.mcp_mutations import MCPMutationResult, MutationVersionConflictError
from app.db import get_session
from app.deps import get_project_manager, get_web_principal
from app.main import create_app
from app.models import ActionOrigin, Project, ProjectStatus

WEB_PRINCIPAL = AuthenticatedPrincipal(1, 7, frozenset(), "rest:1", ActionOrigin.REST)


class FakeProjectManager:
    def __init__(self) -> None:
        self.list_options: dict[str, object] = {}
        self.project = Project(
            id=4,
            name="Client Portal",
            description=None,
            business_id=7,
            status=ProjectStatus.PLANNING,
            version=1,
        )

    async def list_projects_page_for_principal(
        self, _session: object, _principal: object, **options: object
    ) -> tuple[list[Project], int]:
        self.list_options = options
        return [self.project], 1

    async def get_project_for_principal(
        self, _session: object, _principal: object, _project_id: int
    ) -> Project:
        return self.project

    async def create_project_for_principal(
        self, _session: object, _principal: object, data: object, _key: str
    ) -> MCPMutationResult[Project]:
        self.project.name = data.name  # type: ignore[attr-defined]
        self.project.description = data.description  # type: ignore[attr-defined]
        self.project.status = data.status  # type: ignore[attr-defined]
        return MCPMutationResult(self.project, False)

    async def update_project_for_principal(
        self,
        _session: object,
        _principal: object,
        _project_id: int,
        data: object,
        _expected_version: int,
        _key: str,
    ) -> MCPMutationResult[Project]:
        if data.name is not None:  # type: ignore[attr-defined]
            self.project.name = data.name  # type: ignore[attr-defined]
        if data.status is not None:  # type: ignore[attr-defined]
            self.project.status = data.status  # type: ignore[attr-defined]
        if "description" in data.model_fields_set:  # type: ignore[attr-defined]
            self.project.description = data.description  # type: ignore[attr-defined]
        return MCPMutationResult(self.project, False)

    async def archive_project_for_principal(self, *_args: object) -> bool:
        return False


async def fake_session() -> AsyncIterator[object]:
    yield object()


async def test_projects_crud_contract_and_validation() -> None:
    app = create_app()
    manager = FakeProjectManager()
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_project_manager] = lambda: manager
    app.dependency_overrides[get_web_principal] = lambda: WEB_PRINCIPAL

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        listed = await client.get(
            "/api/v1/projects?status=Planning&query=portal&limit=10&offset=0&sort_by=name&sort_order=asc"
        )
        created = await client.post(
            "/api/v1/projects",
            json={
                "name": "  Launch   Site ",
                "description": "  Coordinate   the public launch. ",
                "status": "Active",
                "idempotency_key": "create-project",
            },
        )
        updated = await client.patch(
            "/api/v1/projects/4",
            json={
                "status": "Completed",
                "expected_version": 1,
                "idempotency_key": "update-project",
            },
        )
        dismissed = await client.request(
            "DELETE",
            "/api/v1/projects/4",
            json={"expected_version": 1, "idempotency_key": "archive-project"},
        )
        invalid = await client.post(
            "/api/v1/projects",
            json={"name": "A", "status": "Paused", "business_id": 999},
        )

    assert listed.status_code == 200
    assert listed.json()["projects"][0]["business_id"] == 7
    assert listed.json()["total"] == 1
    assert listed.json()["has_more"] is False
    assert manager.list_options == {
        "status": ProjectStatus.PLANNING,
        "query": "portal",
        "limit": 10,
        "offset": 0,
        "sort_by": "name",
        "descending": False,
    }
    assert created.status_code == 201
    assert created.json()["project"]["name"] == "Launch Site"
    assert created.json()["project"]["description"] == "Coordinate the public launch."
    assert created.json()["project"]["status"] == "Active"
    assert updated.status_code == 200
    assert updated.json()["project"]["status"] == "Completed"
    assert dismissed.status_code == 200
    assert dismissed.json()["archived"] is True
    assert invalid.status_code == 422


async def test_project_update_returns_structured_version_conflict() -> None:
    class ConflictingProjectManager(FakeProjectManager):
        async def update_project_for_principal(self, *_args: object) -> MCPMutationResult[Project]:
            raise MutationVersionConflictError("stale", current_version=4)

    app = create_app()
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_project_manager] = ConflictingProjectManager
    app.dependency_overrides[get_web_principal] = lambda: WEB_PRINCIPAL

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.patch(
            "/api/v1/projects/4",
            json={
                "status": "Active",
                "expected_version": 3,
                "idempotency_key": "update-conflict",
            },
        )

    assert response.status_code == 409
    assert response.json()["detail"] == {
        "code": "conflict",
        "message": (
            "This project changed elsewhere. Reload the latest version before saving again."
        ),
        "current_version": 4,
    }
