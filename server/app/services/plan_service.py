import uuid
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ConflictError, NotFoundError
from app.models.billing import PlanItem, TreatmentPlan
from app.models.user import User
from app.repositories.billing_repository import BillingRepository
from app.repositories.patient_repository import PatientRepository
from app.schemas.billing import PlanCreate, PlanDecision

DECISIONS = {"accept": "accepted", "decline": "declined", "defer": "deferred"}


class PlanService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.billing = BillingRepository(db)

    async def _patient(self, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> None:
        if await PatientRepository(self.db).get(clinic_id, patient_id) is None:
            raise NotFoundError("Patient not found")

    async def list(self, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> list[TreatmentPlan]:
        await self._patient(clinic_id, patient_id)
        return await self.billing.plans(clinic_id, patient_id)

    async def get(
        self, clinic_id: uuid.UUID, patient_id: uuid.UUID, plan_id: uuid.UUID
    ) -> TreatmentPlan:
        plan = await self.billing.get_plan(clinic_id, patient_id, plan_id)
        if plan is None:
            raise NotFoundError("Treatment plan not found")
        return plan

    async def propose(
        self, clinic_id: uuid.UUID, patient_id: uuid.UUID, user: User, data: PlanCreate
    ) -> TreatmentPlan:
        """A new version of the patient's plan; one still awaiting a decision is superseded."""
        await self._patient(clinic_id, patient_id)
        prices = {
            t.id: t
            for t in (await self.billing.treatments_by_id(
                clinic_id, (i.treatment_id for i in data.items)
            )).values()
            if t.active
        }
        if {i.treatment_id for i in data.items} - prices.keys():
            raise NotFoundError("Treatment not found on the price list")
        items = [
            PlanItem(
                position=n,
                treatment_id=item.treatment_id,
                treatment=prices[item.treatment_id].name,
                tooth=item.tooth,
                qty=item.qty,
                fee_paise=prices[item.treatment_id].fee_paise if item.fee_paise is None
                else item.fee_paise,
            )
            for n, item in enumerate(data.items)
        ]
        if data.discount_paise > sum(i.qty * i.fee_paise for i in items):
            raise AppError("The discount can't be more than the plan's total")

        await self.billing.supersede_open_plans(patient_id)
        plan = TreatmentPlan(
            clinic_id=clinic_id,
            patient_id=patient_id,
            version=await self.billing.next_plan_version(patient_id),
            discount_paise=data.discount_paise,
            discount_note=data.discount_note,
            created_by=user.id,
        )
        await self.billing.add(plan)
        for item in items:
            item.plan_id = plan.id
        await self.billing.add_all(items)
        return await self.get(clinic_id, patient_id, plan.id)

    async def decide(
        self,
        clinic_id: uuid.UUID,
        patient_id: uuid.UUID,
        plan_id: uuid.UUID,
        user: User,
        data: PlanDecision,
    ) -> TreatmentPlan:
        plan = await self.get(clinic_id, patient_id, plan_id)
        # A deferred plan can still be accepted or declined later; other decisions are final.
        if plan.status not in ("proposed", "deferred"):
            raise ConflictError(f"This plan is already {plan.status}")
        plan.status = DECISIONS[data.decision]
        plan.decline_reason = data.reason
        plan.decided_at = datetime.now(UTC)
        plan.decided_by = user.id
        await self.db.flush()
        return await self.get(clinic_id, patient_id, plan_id)
