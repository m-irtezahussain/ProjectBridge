from collections.abc import AsyncIterator
from types import SimpleNamespace

from httpx import ASGITransport, AsyncClient

from app.core.services.mcp_auth import AuthenticatedPrincipal
from app.core.services.mcp_mutations import MCPMutationResult
from app.db import get_session
from app.deps import get_task_manager, get_web_principal
from app.main import create_app
from app.models import ActionOrigin, Task, TaskPriority, TaskSource, TaskStatus

WEB_PRINCIPAL = AuthenticatedPrincipal(1, 7, frozenset(), "rest:1", ActionOrigin.REST)


class FakeTaskManager:
    def __init__(self) -> None:
        self.list_options: dict[str, object] = {}
        self.task = Task(
            id=5,
            title="Prepare release",
            description=None,
            status=TaskStatus.TODO,
            priority=TaskPriority.MEDIUM,
            project_id=4,
            is_deleted=False,
            created_by=TaskSource.API,
            version=1,
        )

    async def list_tasks_page_for_principal(
        self,
        _session: object,
        _principal: object,
        _project_id: int,
        **options: object,
    ) -> tuple[list[Task], int]:
        self.list_options = options
        return [self.task], 1

    async def get_task_for_principal(
        self,
        _session: object,
        _principal: object,
        _project_id: int,
        _task_id: int,
    ) -> Task:
        return self.task

    async def get_source_reference_for_principal(
        self, *_args: object
    ) -> SimpleNamespace:
        return SimpleNamespace(
            task=self.task,
            document=SimpleNamespace(
                id=9,
                project_id=4,
                original_filename="release-notes.png",
                content_sha256="a" * 64,
            ),
            candidate=SimpleNamespace(
                id=12,
                source_excerpt="TODO: Prepare release",
                page_number=1,
                source_line_start=4,
                source_line_end=4,
                extractor="safe_marker_extractor",
                extractor_version="1.0",
                extracted_via=ActionOrigin.WORKER,
            ),
            document_text=SimpleNamespace(
                status=SimpleNamespace(value="completed"),
                engine="paddleocr",
                engine_version="3.7.0",
                model="PP-OCRv6_small",
                language="en",
            ),
            ingestion_run=SimpleNamespace(
                id=18,
                requested_by_user_id=7,
                initiated_via=ActionOrigin.MCP,
                ocr_status=SimpleNamespace(value="completed"),
            ),
        )

    async def create_task_for_principal(
        self,
        _session: object,
        _principal: object,
        _project_id: int,
        data: object,
        _key: str,
    ) -> MCPMutationResult[Task]:
        self.task.title = data.title  # type: ignore[attr-defined]
        self.task.description = data.description  # type: ignore[attr-defined]
        self.task.status = data.status  # type: ignore[attr-defined]
        self.task.priority = data.priority  # type: ignore[attr-defined]
        return MCPMutationResult(self.task, False)

    async def update_task_for_principal(
        self,
        _session: object,
        _principal: object,
        _project_id: int,
        _task_id: int,
        data: object,
        _expected_version: int,
        _key: str,
    ) -> MCPMutationResult[Task]:
        for field in ("title", "description", "status", "priority"):
            if field in data.model_fields_set:  # type: ignore[attr-defined]
                setattr(self.task, field, getattr(data, field))
        return MCPMutationResult(self.task, False)

    async def archive_task_for_principal(self, *_args: object) -> bool:
        return False


async def fake_session() -> AsyncIterator[object]:
    yield object()


async def test_tasks_crud_contract_and_validation() -> None:
    app = create_app()
    manager = FakeTaskManager()
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_task_manager] = lambda: manager
    app.dependency_overrides[get_web_principal] = lambda: WEB_PRINCIPAL

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        listed = await client.get(
            "/api/v1/projects/4/tasks?priority=medium&query=release&limit=10&sort_by=title&sort_order=asc"
        )
        fetched = await client.get("/api/v1/projects/4/tasks/5")
        source = await client.get("/api/v1/projects/4/tasks/5/source")
        created = await client.post(
            "/api/v1/projects/4/tasks",
            json={
                "title": "  Prepare   launch ",
                "description": "  Confirm   every dependency. ",
                "status": "in process",
                "priority": "high",
                "idempotency_key": "create-task",
            },
        )
        updated = await client.patch(
            "/api/v1/projects/4/tasks/5",
            json={
                "status": "in review",
                "expected_version": 1,
                "idempotency_key": "update-task",
            },
        )
        dismissed = await client.request(
            "DELETE",
            "/api/v1/projects/4/tasks/5",
            json={"expected_version": 1, "idempotency_key": "archive-task"},
        )
        invalid = await client.post(
            "/api/v1/projects/4/tasks",
            json={
                "title": "A",
                "status": "blocked",
                "project_id": 999,
                "created_by": "mcp",
            },
        )

    assert listed.status_code == 200
    assert listed.json()["tasks"][0]["id"] == 5
    assert listed.json()["total"] == 1
    assert manager.list_options == {
        "status": None,
        "priority": TaskPriority.MEDIUM,
        "assignee_id": None,
        "query": "release",
        "limit": 10,
        "offset": 0,
        "sort_by": "title",
        "descending": False,
    }
    assert fetched.status_code == 200
    assert source.status_code == 200
    assert source.json() == {
        "task_id": 5,
        "project_id": 4,
        "task_created_via": "api",
        "has_document_source": True,
        "document_id": 9,
        "document_project_id": 4,
        "original_filename": "release-notes.png",
        "content_sha256": "a" * 64,
        "candidate_id": 12,
        "ingestion_run_id": 18,
        "source_excerpt": "TODO: Prepare release",
        "page_number": 1,
        "source_line_start": 4,
        "source_line_end": 4,
        "extractor": "safe_marker_extractor",
        "extractor_version": "1.0",
        "extracted_via": "worker",
        "ocr_status": "completed",
        "ocr_engine": "paddleocr",
        "ocr_engine_version": "3.7.0",
        "ocr_model": "PP-OCRv6_small",
        "ocr_language": "en",
        "ingestion_initiated_by_user_id": 7,
        "ingestion_initiated_via": "mcp",
    }
    assert created.status_code == 201
    assert created.json()["task"] == {
        "id": 5,
        "title": "Prepare launch",
        "description": "Confirm every dependency.",
        "status": "in process",
        "priority": "high",
        "assignee_id": None,
        "source_document_id": None,
        "source_candidate_id": None,
        "project_id": 4,
        "is_deleted": False,
        "created_by": "api",
        "version": 1,
    }
    assert updated.status_code == 200
    assert updated.json()["task"]["status"] == "in review"
    assert dismissed.status_code == 200
    assert invalid.status_code == 422


async def test_tasks_api_requires_authentication() -> None:
    app = create_app()
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_task_manager] = FakeTaskManager

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.get("/api/v1/projects/4/tasks")

    assert response.status_code == 401
    assert response.json() == {"detail": "Authentication required"}
