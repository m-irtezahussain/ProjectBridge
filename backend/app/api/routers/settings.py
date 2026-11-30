from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, Response, status

from app.api.auth_cookies import (
    ACCESS_COOKIE,
    ONBOARDING_COOKIE,
    REFRESH_COOKIE,
    REFRESH_COOKIE_PATH,
)
from app.core.managers.settings import CurrentPasswordError, SettingsNotFoundError
from app.deps import SessionDep, SettingsManagerDep, WebPrincipalDep
from app.models import AuditEvent, Business, OAuthClient, OAuthGrant, User
from app.schemas.settings import (
    AccountSettings,
    AccountSettingsUpdate,
    GrantRevocationResponse,
    MCPGrantSettings,
    NotificationListResponse,
    NotificationSettings,
    PasswordChangeRequest,
    SettingsOverview,
)

router = APIRouter()


def _account_settings(user: User, business: Business) -> AccountSettings:
    return AccountSettings(
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        workspace_id=business.id,
        workspace_name=business.name,
    )


def _grant_settings(grant: OAuthGrant, client: OAuthClient) -> MCPGrantSettings:
    return MCPGrantSettings(
        id=grant.id,
        client_id=grant.client_id,
        client_name=client.client_name,
        resource=grant.resource,
        scopes=grant.scopes.split(),
        created_at=grant.created_at,
        revoked_at=grant.revoked_at,
    )


def _notification_settings(event: AuditEvent) -> NotificationSettings:
    return NotificationSettings.model_validate(event, from_attributes=True)


@router.get("", response_model=SettingsOverview)
async def get_settings(
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: SettingsManagerDep,
) -> SettingsOverview:
    record = await manager.get_overview(session, principal)
    return SettingsOverview(
        account=_account_settings(record.user, record.business),
        grants=[_grant_settings(grant, client) for grant, client in record.grants],
        notifications=[_notification_settings(event) for event in record.notifications],
    )


@router.patch("/account", response_model=AccountSettings)
async def update_account(
    data: AccountSettingsUpdate,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: SettingsManagerDep,
) -> AccountSettings:
    user, business = await manager.update_account(session, principal, data)
    return _account_settings(user, business)


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    data: PasswordChangeRequest,
    response: Response,
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: SettingsManagerDep,
) -> None:
    try:
        await manager.change_password(
            session,
            principal,
            data.current_password,
            data.new_password,
        )
    except CurrentPasswordError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error
    response.delete_cookie(ACCESS_COOKIE, path="/", samesite="lax")
    response.delete_cookie(ONBOARDING_COOKIE, path="/", samesite="lax")
    response.delete_cookie(
        REFRESH_COOKIE, path=REFRESH_COOKIE_PATH, samesite="strict"
    )


@router.delete(
    "/mcp-grants/{grant_id}", response_model=GrantRevocationResponse
)
async def revoke_mcp_grant(
    grant_id: Annotated[str, Path(min_length=1, max_length=36)],
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: SettingsManagerDep,
) -> GrantRevocationResponse:
    try:
        await manager.revoke_grant(session, principal, grant_id)
    except SettingsNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
    return GrantRevocationResponse(grant_id=grant_id)


@router.get("/notifications", response_model=NotificationListResponse)
async def list_notifications(
    session: SessionDep,
    principal: WebPrincipalDep,
    manager: SettingsManagerDep,
    limit: Annotated[int, Query(ge=1, le=20)] = 8,
) -> NotificationListResponse:
    events = await manager.list_notifications(
        session, principal, limit=limit
    )
    return NotificationListResponse(
        notifications=[_notification_settings(event) for event in events]
    )
