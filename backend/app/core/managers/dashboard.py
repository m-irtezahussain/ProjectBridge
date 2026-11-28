from sqlalchemy.ext.asyncio import AsyncSession

from app.core.services.mcp_auth import AuthenticatedPrincipal
from app.repositories.dashboard import DashboardRecord, DashboardRepository


class DashboardManager:
    """Serve tenant-scoped workspace aggregates to authenticated web users."""

    def __init__(self, repository: DashboardRepository | None = None) -> None:
        self._repository = repository or DashboardRepository()

    async def get_for_principal(
        self, session: AsyncSession, principal: AuthenticatedPrincipal
    ) -> DashboardRecord:
        return await self._repository.get_summary(session, principal.business_id)
