import uuid
from collections.abc import Iterable
from datetime import datetime

from sqlalchemy import Select, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.billing import Bill, BillLine, PlanItem, Treatment, TreatmentPlan
from app.models.clinic import Clinic


class BillingRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # Price list

    async def treatments(self, clinic_id: uuid.UUID) -> list[Treatment]:
        result = await self.db.scalars(
            select(Treatment)
            .where(Treatment.clinic_id == clinic_id)
            .order_by(Treatment.category, Treatment.name)
        )
        return list(result)

    async def treatments_by_id(
        self, clinic_id: uuid.UUID, ids: Iterable[uuid.UUID]
    ) -> dict[uuid.UUID, Treatment]:
        result = await self.db.scalars(
            select(Treatment).where(Treatment.clinic_id == clinic_id, Treatment.id.in_(set(ids)))
        )
        return {t.id: t for t in result}

    async def get_treatment(
        self, clinic_id: uuid.UUID, treatment_id: uuid.UUID
    ) -> Treatment | None:
        return await self.db.scalar(
            select(Treatment).where(Treatment.clinic_id == clinic_id, Treatment.id == treatment_id)
        )

    # Plans

    def _plans(self) -> Select:
        return select(TreatmentPlan).options(
            selectinload(TreatmentPlan.items), selectinload(TreatmentPlan.author)
        )

    async def plans(self, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> list[TreatmentPlan]:
        result = await self.db.scalars(
            self._plans()
            .where(TreatmentPlan.clinic_id == clinic_id, TreatmentPlan.patient_id == patient_id)
            .order_by(TreatmentPlan.version.desc())
        )
        return list(result)

    async def get_plan(
        self, clinic_id: uuid.UUID, patient_id: uuid.UUID, plan_id: uuid.UUID
    ) -> TreatmentPlan | None:
        return await self.db.scalar(
            self._plans()
            .where(
                TreatmentPlan.clinic_id == clinic_id,
                TreatmentPlan.patient_id == patient_id,
                TreatmentPlan.id == plan_id,
            )
            .execution_options(populate_existing=True)
        )

    async def next_plan_version(self, patient_id: uuid.UUID) -> int:
        current = await self.db.scalar(
            select(func.max(TreatmentPlan.version)).where(TreatmentPlan.patient_id == patient_id)
        )
        return (current or 0) + 1

    async def supersede_open_plans(self, patient_id: uuid.UUID) -> None:
        await self.db.execute(
            update(TreatmentPlan)
            .where(TreatmentPlan.patient_id == patient_id, TreatmentPlan.status == "proposed")
            .values(status="superseded")
        )

    # Bills

    async def next_bill_number(self, clinic_id: uuid.UUID) -> int:
        # Same pattern as patient numbers: the UPDATE's row lock keeps invoice numbers unique.
        return await self.db.scalar(
            update(Clinic)
            .where(Clinic.id == clinic_id)
            .values(bill_seq=Clinic.bill_seq + 1)
            .returning(Clinic.bill_seq)
        )

    def _bills(self) -> Select:
        return select(Bill).options(
            selectinload(Bill.lines), selectinload(Bill.patient), selectinload(Bill.author)
        )

    async def get_bill(self, clinic_id: uuid.UUID, bill_id: uuid.UUID) -> Bill | None:
        return await self.db.scalar(
            self._bills()
            .where(Bill.clinic_id == clinic_id, Bill.id == bill_id)
            .execution_options(populate_existing=True)
        )

    async def bills_between(
        self,
        clinic_id: uuid.UUID,
        start: datetime,
        end: datetime,
        *,
        branch_id: uuid.UUID | None = None,
        patient_id: uuid.UUID | None = None,
    ) -> list[Bill]:
        stmt = self._bills().where(
            Bill.clinic_id == clinic_id, Bill.created_at >= start, Bill.created_at < end
        )
        if branch_id:
            stmt = stmt.where(Bill.branch_id == branch_id)
        if patient_id:
            stmt = stmt.where(Bill.patient_id == patient_id)
        result = await self.db.scalars(stmt.order_by(Bill.number))
        return list(result)

    async def add(self, obj: Treatment | TreatmentPlan | PlanItem | Bill | BillLine) -> None:
        self.db.add(obj)
        await self.db.flush()

    async def add_all(self, objs: Iterable[PlanItem | BillLine]) -> None:
        self.db.add_all(objs)
        await self.db.flush()
