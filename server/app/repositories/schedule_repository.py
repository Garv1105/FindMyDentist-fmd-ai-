import uuid
from datetime import datetime

from sqlalchemy import Select, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.clinic import Branch
from app.models.schedule import Appointment, Chair


class ScheduleRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_branch(self, clinic_id: uuid.UUID, branch_id: uuid.UUID) -> Branch | None:
        return await self.db.scalar(
            select(Branch).where(Branch.clinic_id == clinic_id, Branch.id == branch_id)
        )

    async def list_chairs(self, branch_id: uuid.UUID) -> list[Chair]:
        result = await self.db.scalars(
            select(Chair)
            .where(Chair.branch_id == branch_id)
            .options(selectinload(Chair.dentist))
            .order_by(Chair.name)
        )
        return list(result)

    async def get_chair(self, clinic_id: uuid.UUID, chair_id: uuid.UUID) -> Chair | None:
        return await self.db.scalar(
            select(Chair)
            .join(Branch, Branch.id == Chair.branch_id)
            .where(Branch.clinic_id == clinic_id, Chair.id == chair_id)
            .options(selectinload(Chair.dentist))
        )

    def _appointments(self) -> Select:
        return select(Appointment).options(
            selectinload(Appointment.patient),
            selectinload(Appointment.chair),
            selectinload(Appointment.dentist),
        )

    async def get(self, clinic_id: uuid.UUID, appointment_id: uuid.UUID) -> Appointment | None:
        return await self.db.scalar(
            self._appointments()
            .where(Appointment.clinic_id == clinic_id, Appointment.id == appointment_id)
            .execution_options(populate_existing=True)
        )

    async def between(
        self,
        clinic_id: uuid.UUID,
        start: datetime,
        end: datetime,
        *,
        branch_id: uuid.UUID | None = None,
        dentist_id: uuid.UUID | None = None,
    ) -> list[Appointment]:
        stmt = self._appointments().where(
            Appointment.clinic_id == clinic_id,
            Appointment.starts_at < end,
            Appointment.ends_at > start,
        )
        if branch_id:
            stmt = stmt.where(Appointment.branch_id == branch_id)
        if dentist_id:
            stmt = stmt.where(Appointment.dentist_id == dentist_id)
        result = await self.db.scalars(stmt.order_by(Appointment.starts_at, Appointment.id))
        return list(result)

    async def clash(
        self, chair_id: uuid.UUID, start: datetime, end: datetime
    ) -> Appointment | None:
        return await self.db.scalar(
            self._appointments()
            .where(
                Appointment.chair_id == chair_id,
                Appointment.status != "cancelled",
                Appointment.starts_at < end,
                Appointment.ends_at > start,
            )
            .limit(1)
        )

    async def add(self, obj: Chair | Appointment) -> None:
        self.db.add(obj)
        await self.db.flush()
