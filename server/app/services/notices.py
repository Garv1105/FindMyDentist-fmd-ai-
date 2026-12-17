import uuid
from collections.abc import Iterable

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.operations import Notice
from app.repositories.operations_repository import OperationsRepository


async def notify(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    user_ids: Iterable[uuid.UUID],
    text: str,
    href: str,
    *,
    skip: uuid.UUID | None = None,
) -> None:
    """Add a notice for each person, except `skip` (whoever did the thing doesn't need telling)."""
    db.add_all(
        Notice(clinic_id=clinic_id, user_id=uid, text=text[:300], href=href)
        for uid in dict.fromkeys(user_ids)
        if uid != skip
    )
    await db.flush()


async def notify_roles(
    db: AsyncSession,
    clinic_id: uuid.UUID,
    roles: Iterable[str],
    text: str,
    href: str,
    *,
    skip: uuid.UUID | None = None,
) -> None:
    users = await OperationsRepository(db).members_with_roles(clinic_id, roles)
    await notify(db, clinic_id, users, text, href, skip=skip)
