import uuid
from collections.abc import Iterable
from datetime import date, datetime

from sqlalchemy import Select, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.clinic import ClinicMembership
from app.models.operations import ChecklistItem, ChecklistTick, Handover, Notice, Task


class OperationsRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # Tasks

    def _tasks(self) -> Select:
        return select(Task).options(selectinload(Task.patient), selectinload(Task.assignee))

    async def get_task(self, clinic_id: uuid.UUID, task_id: uuid.UUID) -> Task | None:
        return await self.db.scalar(
            self._tasks()
            .where(Task.clinic_id == clinic_id, Task.id == task_id)
            .execution_options(populate_existing=True)
        )

    async def tasks(
        self,
        clinic_id: uuid.UUID,
        *,
        status: str,
        assignee_id: uuid.UUID | None,
        patient_id: uuid.UUID | None,
        limit: int,
    ) -> list[Task]:
        stmt = self._tasks().where(Task.clinic_id == clinic_id)
        if status == "open":
            stmt = stmt.where(Task.done_at.is_(None))
        elif status == "done":
            stmt = stmt.where(Task.done_at.is_not(None))
        if assignee_id:
            stmt = stmt.where(Task.assignee_id == assignee_id)
        if patient_id:
            stmt = stmt.where(Task.patient_id == patient_id)
        # most urgent first; tasks with no date after dated ones
        stmt = stmt.order_by(Task.due_on.asc().nulls_last(), Task.created_at.desc()).limit(limit)
        return list(await self.db.scalars(stmt))

    # Checklists

    async def checklist_items(
        self, clinic_id: uuid.UUID, name: str | None = None, *, active_only: bool = False
    ) -> list[ChecklistItem]:
        stmt = select(ChecklistItem).where(ChecklistItem.clinic_id == clinic_id)
        if name:
            stmt = stmt.where(ChecklistItem.list == name)
        if active_only:
            stmt = stmt.where(ChecklistItem.active)
        stmt = stmt.order_by(ChecklistItem.list, ChecklistItem.position, ChecklistItem.created_at)
        return list(await self.db.scalars(stmt))

    async def get_checklist_item(
        self, clinic_id: uuid.UUID, item_id: uuid.UUID
    ) -> ChecklistItem | None:
        return await self.db.scalar(
            select(ChecklistItem).where(
                ChecklistItem.clinic_id == clinic_id, ChecklistItem.id == item_id
            )
        )

    async def next_checklist_position(self, clinic_id: uuid.UUID, name: str) -> int:
        current = await self.db.scalar(
            select(func.max(ChecklistItem.position)).where(
                ChecklistItem.clinic_id == clinic_id, ChecklistItem.list == name
            )
        )
        return -1 if current is None else current + 1

    async def ticks(
        self, item_ids: Iterable[uuid.UUID], branch_id: uuid.UUID, day: date
    ) -> dict[uuid.UUID, ChecklistTick]:
        result = await self.db.scalars(
            select(ChecklistTick)
            .where(
                ChecklistTick.item_id.in_(list(item_ids)),
                ChecklistTick.branch_id == branch_id,
                ChecklistTick.day == day,
            )
            .options(selectinload(ChecklistTick.by))
        )
        return {t.item_id: t for t in result}

    async def get_tick(
        self, item_id: uuid.UUID, branch_id: uuid.UUID, day: date
    ) -> ChecklistTick | None:
        return await self.db.scalar(
            select(ChecklistTick).where(
                ChecklistTick.item_id == item_id,
                ChecklistTick.branch_id == branch_id,
                ChecklistTick.day == day,
            )
        )

    # Handovers

    async def handovers(
        self, clinic_id: uuid.UUID, branch_id: uuid.UUID | None, limit: int
    ) -> list[Handover]:
        stmt = select(Handover).where(Handover.clinic_id == clinic_id)
        if branch_id:
            # a note for the whole clinic shows at every branch
            stmt = stmt.where((Handover.branch_id == branch_id) | Handover.branch_id.is_(None))
        stmt = stmt.options(selectinload(Handover.author)).order_by(Handover.created_at.desc())
        return list(await self.db.scalars(stmt.limit(limit)))

    # Notices

    async def notices(self, clinic_id: uuid.UUID, user_id: uuid.UUID, limit: int) -> list[Notice]:
        result = await self.db.scalars(
            select(Notice)
            .where(Notice.clinic_id == clinic_id, Notice.user_id == user_id)
            .order_by(Notice.created_at.desc(), Notice.id.desc())
            .limit(limit)
        )
        return list(result)

    async def unread_count(self, clinic_id: uuid.UUID, user_id: uuid.UUID) -> int:
        return await self.db.scalar(
            select(func.count()).where(
                Notice.clinic_id == clinic_id, Notice.user_id == user_id, Notice.read_at.is_(None)
            )
        )

    async def mark_read(self, clinic_id: uuid.UUID, user_id: uuid.UUID, now: datetime) -> None:
        await self.db.execute(
            update(Notice)
            .where(
                Notice.clinic_id == clinic_id, Notice.user_id == user_id, Notice.read_at.is_(None)
            )
            .values(read_at=now)
        )

    async def members_with_roles(
        self, clinic_id: uuid.UUID, roles: Iterable[str]
    ) -> list[uuid.UUID]:
        result = await self.db.scalars(
            select(ClinicMembership.user_id).where(
                ClinicMembership.clinic_id == clinic_id,
                ClinicMembership.status == "active",
                ClinicMembership.role.in_(list(roles)),
            )
        )
        return list(result)

    async def add(self, obj: Task | ChecklistItem | ChecklistTick | Handover | Notice) -> None:
        self.db.add(obj)
        await self.db.flush()
