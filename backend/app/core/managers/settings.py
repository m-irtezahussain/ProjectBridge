from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.services.audit import AuditService
from app.core.services.mcp_auth import AuthenticatedPrincipal
from app.core.services.passwords import password_service
from app.models import AuditEvent, Business, OAuthClient, OAuthGrant, User
from app.repositories.audit import AuditRepository
from app.repositories.businesses import BusinessRepository
from app.repositories.oauth import OAuthRepository
from app.repositories.refresh_tokens import RefreshTokenRepository
from app.repositories.users import UserRepository
from app.schemas.settings import AccountSettingsUpdate


class SettingsNotFoundError(ValueError):
    pass


class CurrentPasswordError(ValueError):
    pass


@dataclass(frozen=True)
class SettingsRecord:
    user: User
    business: Business
    grants: list[tuple[OAuthGrant, OAuthClient]]
    notifications: list[AuditEvent]


class SettingsManager:
    """Manage one owner's account, workspace, grants, and security settings."""

    def __init__(
        self,
        users: UserRepository | None = None,
        businesses: BusinessRepository | None = None,
        oauth: OAuthRepository | None = None,
        refresh_tokens: RefreshTokenRepository | None = None,
        audit: AuditRepository | None = None,
    ) -> None:
        self._users = users or UserRepository()
        self._businesses = businesses or BusinessRepository()
        self._oauth = oauth or OAuthRepository()
        self._refresh_tokens = refresh_tokens or RefreshTokenRepository()
        self._audit_repository = audit or AuditRepository()
        self._audit = AuditService(self._audit_repository)

    async def get_overview(
        self, session: AsyncSession, principal: AuthenticatedPrincipal
    ) -> SettingsRecord:
        user, business = await self._require_account(session, principal)
        return SettingsRecord(
            user=user,
            business=business,
            grants=await self._oauth.list_grants_for_user(session, user.id),
            notifications=await self._audit_repository.list_recent_notifications(
                session, business.id, limit=8
            ),
        )

    async def update_account(
        self,
        session: AsyncSession,
        principal: AuthenticatedPrincipal,
        data: AccountSettingsUpdate,
    ) -> tuple[User, Business]:
        user, business = await self._require_account(session, principal)
        changed: list[str] = []
        if data.full_name is not None and data.full_name != user.full_name:
            user.full_name = data.full_name
            changed.append("full_name")
        if data.workspace_name is not None and data.workspace_name != business.name:
            business.name = data.workspace_name
            changed.append("workspace_name")
        if changed:
            self._audit.record(
                session,
                business_id=business.id,
                actor_user_id=user.id,
                interface=principal.origin,
                action="account.settings.update",
                target_type="user",
                target_id=user.id,
                outcome="success",
                details={"changed_fields": changed},
            )
            await session.commit()
        return user, business

    async def change_password(
        self,
        session: AsyncSession,
        principal: AuthenticatedPrincipal,
        current_password: str,
        new_password: str,
    ) -> None:
        user, business = await self._require_account(session, principal)
        if not password_service.verify_password(current_password, user.password_hash):
            raise CurrentPasswordError("Current password is incorrect")
        user.password_hash = password_service.hash_password(new_password)
        user.access_token = None
        await self._refresh_tokens.revoke_user(session, user.id, datetime.now(UTC))
        self._audit.record(
            session,
            business_id=business.id,
            actor_user_id=user.id,
            interface=principal.origin,
            action="account.password.change",
            target_type="user",
            target_id=user.id,
            outcome="success",
        )
        await session.commit()

    async def revoke_grant(
        self,
        session: AsyncSession,
        principal: AuthenticatedPrincipal,
        grant_id: str,
    ) -> None:
        user, business = await self._require_account(session, principal)
        grant = await self._oauth.get_grant_for_user(session, grant_id, user.id)
        if grant is None:
            raise SettingsNotFoundError("MCP connection not found")
        if grant.revoked_at is None:
            await self._oauth.revoke_grant(session, grant.id, datetime.now(UTC))
            self._audit.record(
                session,
                business_id=business.id,
                actor_user_id=user.id,
                interface=principal.origin,
                action="permission.revoke",
                target_type="oauth_grant",
                target_id=None,
                outcome="success",
                details={
                    "grant_id": grant.id,
                    "client_id": grant.client_id,
                    "scopes": grant.scopes.split(),
                },
            )
            await session.commit()

    async def list_notifications(
        self,
        session: AsyncSession,
        principal: AuthenticatedPrincipal,
        *,
        limit: int,
    ) -> list[AuditEvent]:
        _user, business = await self._require_account(session, principal)
        return await self._audit_repository.list_recent_notifications(
            session, business.id, limit=limit
        )

    async def _require_account(
        self, session: AsyncSession, principal: AuthenticatedPrincipal
    ) -> tuple[User, Business]:
        user = await self._users.get_by_id(session, principal.user_id)
        business = await self._businesses.get_for_owner(session, principal.user_id)
        if user is None or business is None or business.id != principal.business_id:
            raise SettingsNotFoundError("Account settings not found")
        return user, business
