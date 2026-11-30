from collections.abc import AsyncIterator
from datetime import UTC, datetime

from httpx import ASGITransport, AsyncClient

from app.core.managers.settings import SettingsRecord
from app.core.services.mcp_auth import AuthenticatedPrincipal
from app.db import get_session
from app.deps import get_settings_manager, get_web_principal
from app.main import create_app
from app.models import ActionOrigin, AuditEvent, Business, OAuthClient, OAuthGrant, User

PRINCIPAL = AuthenticatedPrincipal(7, 11, frozenset(), "rest:7", ActionOrigin.REST)


class FakeSettingsManager:
    def __init__(self) -> None:
        now = datetime(2026, 11, 30, 10, 0, tzinfo=UTC)
        self.user = User(
            id=7,
            full_name="Maya Chen",
            email="maya@example.com",
            password_hash="$argon2id$valid-test-password-hash",
        )
        self.business = Business(id=11, name="Acme Studio", owned_by=7)
        self.client = OAuthClient(
            client_id="mcp-client",
            client_name="Trusted Assistant",
            redirect_uris=["https://assistant.example/callback"],
            created_at=now,
        )
        self.grant = OAuthGrant(
            id="grant-1",
            user_id=7,
            client_id="mcp-client",
            resource="https://api.example/mcp/",
            scopes="projects:read tasks:write",
            created_at=now,
        )
        self.event = AuditEvent(
            id=3,
            business_id=11,
            actor_user_id=7,
            interface=ActionOrigin.REST,
            action="project.update",
            target_type="project",
            target_id=9,
            outcome="success",
            occurred_at=now,
        )
        self.revoked: str | None = None

    async def get_overview(
        self, _session: object, principal: AuthenticatedPrincipal
    ) -> SettingsRecord:
        assert principal.business_id == 11
        return SettingsRecord(
            self.user,
            self.business,
            [(self.grant, self.client)],
            [self.event],
        )

    async def revoke_grant(
        self,
        _session: object,
        _principal: AuthenticatedPrincipal,
        grant_id: str,
    ) -> None:
        self.revoked = grant_id


async def fake_session() -> AsyncIterator[object]:
    yield object()


async def test_settings_exposes_single_workspace_scopes_and_notifications() -> None:
    app = create_app()
    manager = FakeSettingsManager()
    app.dependency_overrides[get_session] = fake_session
    app.dependency_overrides[get_settings_manager] = lambda: manager
    app.dependency_overrides[get_web_principal] = lambda: PRINCIPAL

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.get("/api/v1/settings")
        revoked = await client.delete("/api/v1/settings/mcp-grants/grant-1")

    assert response.status_code == 200
    assert response.json()["account"]["workspace_name"] == "Acme Studio"
    assert response.json()["grants"][0]["scopes"] == [
        "projects:read",
        "tasks:write",
    ]
    assert response.json()["notifications"][0]["action"] == "project.update"
    assert revoked.json() == {"grant_id": "grant-1", "revoked": True}
    assert manager.revoked == "grant-1"
