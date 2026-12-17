import uuid
from datetime import UTC, date, datetime, time, timedelta
from typing import get_args
from zoneinfo import ZoneInfo

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ConflictError, ForbiddenError, NotFoundError
from app.models.billing import Bill, BillLine, Treatment
from app.models.clinic import ClinicMembership
from app.models.user import User
from app.repositories.billing_repository import BillingRepository
from app.repositories.clinic_repository import ClinicRepository
from app.repositories.patient_repository import PatientRepository
from app.repositories.schedule_repository import ScheduleRepository
from app.schemas.billing import (
    BillCreate,
    DaySheet,
    ModeTotal,
    PaymentMode,
    SheetDiscount,
    TreatmentCreate,
    TreatmentUpdate,
    VoidBill,
)


def price_line(unit_fee: int, qty: int, discount: int, gst_rate: int) -> tuple[int, int, int]:
    """(list fee, GST, amount) in paise. Discount comes off first; GST is charged on the rest,
    rounded half up to the paisa."""
    list_fee = unit_fee * qty
    if discount > list_fee:
        raise AppError("A discount can't be more than the line's fee")
    gst = ((list_fee - discount) * gst_rate + 50) // 100
    return list_fee, gst, list_fee - discount + gst


class BillingService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.billing = BillingRepository(db)

    # Price list

    async def treatments(self, clinic_id: uuid.UUID) -> list[Treatment]:
        return await self.billing.treatments(clinic_id)

    async def add_treatment(self, clinic_id: uuid.UUID, data: TreatmentCreate) -> Treatment:
        treatment = Treatment(clinic_id=clinic_id, **data.model_dump())
        try:
            await self.billing.add(treatment)
        except IntegrityError:
            raise ConflictError("The price list already has a treatment with that name") from None
        await self.db.refresh(treatment)
        return treatment

    async def update_treatment(
        self, clinic_id: uuid.UUID, treatment_id: uuid.UUID, data: TreatmentUpdate
    ) -> Treatment:
        treatment = await self.billing.get_treatment(clinic_id, treatment_id)
        if treatment is None:
            raise NotFoundError("Treatment not found")
        for field, value in data.model_dump(exclude_unset=True, exclude_none=True).items():
            setattr(treatment, field, value)
        await self.db.flush()
        await self.db.refresh(treatment)
        return treatment

    # Bills

    async def get(self, clinic_id: uuid.UUID, bill_id: uuid.UUID) -> Bill:
        bill = await self.billing.get_bill(clinic_id, bill_id)
        if bill is None:
            raise NotFoundError("Bill not found")
        return bill

    async def raise_bill(
        self, membership: ClinicMembership, user: User, data: BillCreate
    ) -> Bill:
        """A payment taken at the desk: always the full amount, with the bill as its receipt."""
        clinic_id = membership.clinic_id
        if await PatientRepository(self.db).get(clinic_id, data.patient_id) is None:
            raise NotFoundError("Patient not found")
        if await ScheduleRepository(self.db).get_branch(clinic_id, data.branch_id) is None:
            raise NotFoundError("Branch not found")
        if data.appointment_id:
            visit = await ScheduleRepository(self.db).get(clinic_id, data.appointment_id)
            if visit is None or visit.patient_id != data.patient_id:
                raise NotFoundError("Appointment not found")
            if visit.status != "completed":
                raise AppError("Only a completed visit can be billed")
        if membership.role != "owner" and any(line.fee_paise is not None for line in data.lines):
            raise ForbiddenError("Only the owner can charge a fee different from the price list")

        prices = await self.billing.treatments_by_id(
            clinic_id, (line.treatment_id for line in data.lines)
        )
        lines = []
        for n, line in enumerate(data.lines):
            treatment = prices.get(line.treatment_id)
            if treatment is None or not treatment.active:
                raise NotFoundError("Treatment not found on the price list")
            unit_fee = treatment.fee_paise if line.fee_paise is None else line.fee_paise
            list_fee, gst, amount = price_line(
                unit_fee, line.qty, line.discount_paise, treatment.gst_rate
            )
            lines.append(BillLine(
                position=n,
                treatment_id=treatment.id,
                description=treatment.name,
                qty=line.qty,
                list_fee_paise=list_fee,
                discount_paise=line.discount_paise,
                gst_rate=treatment.gst_rate,
                gst_paise=gst,
                amount_paise=amount,
            ))

        bill = Bill(
            clinic_id=clinic_id,
            branch_id=data.branch_id,
            number=await self.billing.next_bill_number(clinic_id),
            patient_id=data.patient_id,
            appointment_id=data.appointment_id,
            payment_mode=data.payment_mode,
            payment_ref=data.payment_ref,
            discount_reason=data.discount_reason
            if any(line.discount_paise for line in lines) else None,
            total_paise=sum(line.amount_paise for line in lines),
            created_by=user.id,
        )
        try:
            await self.billing.add(bill)
        except IntegrityError:
            raise ConflictError("This visit has already been billed") from None
        for line in lines:
            line.bill_id = bill.id
        await self.billing.add_all(lines)
        return await self.get(clinic_id, bill.id)

    async def void(
        self, clinic_id: uuid.UUID, bill_id: uuid.UUID, user: User, data: VoidBill
    ) -> Bill:
        """For a bill raised by mistake. It stays on record, struck through, with the reason."""
        bill = await self.get(clinic_id, bill_id)
        if bill.status == "void":
            raise ConflictError("This bill is already void")
        bill.status = "void"
        bill.void_reason = data.reason
        bill.voided_by = user.id
        bill.voided_at = datetime.now(UTC)
        await self.db.flush()
        return await self.get(clinic_id, bill_id)

    async def _day(self, clinic_id: uuid.UUID, start: date, days: int) -> tuple[datetime, datetime]:
        clinic = await ClinicRepository(self.db).get(clinic_id)
        if clinic is None:
            raise NotFoundError("Clinic not found")
        first = datetime.combine(start, time(), ZoneInfo(clinic.timezone))
        return first, first + timedelta(days=days)

    async def list(
        self,
        clinic_id: uuid.UUID,
        start: date,
        days: int,
        *,
        branch_id: uuid.UUID | None,
        patient_id: uuid.UUID | None,
    ) -> list[Bill]:
        first, end = await self._day(clinic_id, start, days)
        return await self.billing.bills_between(
            clinic_id, first, end, branch_id=branch_id, patient_id=patient_id
        )

    async def day_sheet(
        self, clinic_id: uuid.UUID, day: date, branch_id: uuid.UUID | None
    ) -> DaySheet:
        first, end = await self._day(clinic_id, day, 1)
        bills = await self.billing.bills_between(clinic_id, first, end, branch_id=branch_id)
        paid = [b for b in bills if b.status == "paid"]
        by_mode = {mode: ModeTotal() for mode in get_args(PaymentMode)}
        for bill in paid:
            by_mode[bill.payment_mode].total_paise += bill.total_paise
            by_mode[bill.payment_mode].count += 1
        return DaySheet(
            date=day,
            total_paise=sum(b.total_paise for b in paid),
            count=len(paid),
            by_mode=by_mode,
            discounts=[
                SheetDiscount(
                    bill_no=b.bill_no,
                    patient_name=b.patient.full_name,
                    amount_paise=b.discount_paise,
                    reason=b.discount_reason or "",
                    given_by=b.author.full_name,
                )
                for b in paid
                if b.discount_paise
            ],
            voided=len(bills) - len(paid),
        )
