from collections.abc import AsyncIterator
from datetime import UTC, datetime
from types import SimpleNamespace

from httpx import ASGITransport, AsyncClient

from app.core.services.mcp_auth import AuthenticatedPrincipal
from app.db import get_session
from app.deps import get_dashboard_manager, get_web_principal
from app.main import create_app
from app.models import (
    ActionOrigin,
    DocumentStatus,
    ProjectStatus,
    TaskPriority,
    TaskSource,
    TaskStatus,
)

WEB_PRINCIPAL = AuthenticatedPrincipal(7, 11, frozenset(), "rest:7", ActionOrigin.REST)


class FakeDashboardManager:
    def __init__(self) -> None:
        self.business_id: int | None = None

    async def get_for_principal(
        self, _session: object, principal: AuthenticatedPrincipal
    ) -> SimpleNamespace:
        self.business_id = principal.business_id
        return SimpleNamespace(
            project_counts={ProjectStatus.ACTIVE: 2, ProjectStatus.COMPLETED: 1},
            task_counts={TaskStatus.TODO: 3, TaskStatus.DONE: 2},
            document_counts={DocumentStatus.AVAILABLE: 4, DocumentStatus.FAILED: 1},
            projects=[
                SimpleNamespace(
                    id=3,
                    name="Launch",
                    status=ProjectStatus.ACTIVE,
                    task_total=5,
                    task_completed=2,
                )
            ],
            recent_tasks=[
                SimpleNamespace(
                    id=8,
                    project_id=3,
                    project_name="Launch",
                    title="Prepare release",
                    status=TaskStatus.TODO,
                    priority=TaskPriority.HIGH,
                    created_by=TaskSource.REST,
                    source_document_id=None,
                )
            ],
            activity=[
                SimpleNamespace(
                    id=10,
                    actor_user_id=7,
                    actor_name="Maya Chen",
                    interface=ActionOrigin.REST,
                    action="project.create",
                    target_type="project",
                    target_id=3,
                    outcome="success",
                    occurred_at=datetime(2026, 11, 28, 12, 0, tzinfo=UTC),
                )
            ],
        )


async def fake_session() -> AsyncIterator[object]:
    yield object()


async def test_dashboard_returns_real_tenant_scoped_aggregates() -> None:
    app = create_app()
    manager = FakeDashboardManager()
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_dashboard_manager] = lambda: manager
    app.dependency_overrides[get_web_principal] = lambda: WEB_PRINCIPAL

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.get("/api/v1/dashboard")

    assert response.status_code == 200
    assert manager.business_id == 11
    assert response.json()["metrics"] == {
        "active_projects": 2,
        "total_projects": 3,
        "open_tasks": 3,
        "total_tasks": 5,
        "completed_tasks": 2,
        "indexed_documents": 4,
        "total_documents": 5,
    }
    assert response.json()["projects"][0]["progress"] == 40
    assert response.json()["recent_tasks"][0]["title"] == "Prepare release"
    assert response.json()["activity"][0]["actor_name"] == "Maya Chen"
