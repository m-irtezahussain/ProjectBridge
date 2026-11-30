from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import PasswordResetToken


class PasswordResetRepository:
    async def invalidate_for_user(
        self, session: AsyncSession, user_id: int, used_at: datetime
    ) -> None:
        await session.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user_id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=used_at)
        )

    def add(self, session: AsyncSession, token: PasswordResetToken) -> None:
        session.add(token)

    async def get_for_update(
        self, session: AsyncSession, token_hash: str
    ) -> PasswordResetToken | None:
        return await session.scalar(
            select(PasswordResetToken)
            .where(PasswordResetToken.token_hash == token_hash)
            .with_for_update()
        )
