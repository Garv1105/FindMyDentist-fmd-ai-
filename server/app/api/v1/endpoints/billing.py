import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import ClinicClinician, ClinicMember, ClinicOwner, CurrentUser, DbSession
from app.models.billing import Bill, Treatment, TreatmentPlan
from app.schemas.billing import (
    BillCreate,
    BillRead,
    DaySheet,
    PlanCreate,
    PlanDecision,
    PlanRead,
    TreatmentCreate,
    TreatmentRead,
    TreatmentUpdate,
    VoidBill,
)
from app.services.billing_service import BillingService
from app.services.plan_service import PlanService

router = APIRouter(prefix="/clinics/{clinic_id}", tags=["billing"])


# Price list


@router.get("/treatments", response_model=list[TreatmentRead])
async def list_treatments(membership: ClinicMember, db: DbSession) -> list[Treatment]:
    return await BillingService(db).treatments(membership.clinic_id)


@router.post("/treatments", response_model=TreatmentRead, status_code=status.HTTP_201_CREATED)
async def add_treatment(data: TreatmentCreate, owner: ClinicOwner, db: DbSession) -> Treatment:
    return await BillingService(db).add_treatment(owner.clinic_id, data)


@router.patch("/treatments/{treatment_id}", response_model=TreatmentRead)
async def update_treatment(
    treatment_id: uuid.UUID, data: TreatmentUpdate, owner: ClinicOwner, db: DbSession
) -> Treatment:
    return await BillingService(db).update_treatment(owner.clinic_id, treatment_id, data)


# Treatment plans


@router.get("/patients/{patient_id}/plans", response_model=list[PlanRead])
async def list_plans(
    patient_id: uuid.UUID, membership: ClinicMember, db: DbSession
) -> list[TreatmentPlan]:
    return await PlanService(db).list(membership.clinic_id, patient_id)


@router.post(
    "/patients/{patient_id}/plans", response_model=PlanRead, status_code=status.HTTP_201_CREATED
)
async def propose_plan(
    patient_id: uuid.UUID,
    data: PlanCreate,
    clinician: ClinicClinician,
    user: CurrentUser,
    db: DbSession,
) -> TreatmentPlan:
    return await PlanService(db).propose(clinician.clinic_id, patient_id, user, data)


@router.post("/patients/{patient_id}/plans/{plan_id}/decision", response_model=PlanRead)
async def decide_plan(
    patient_id: uuid.UUID,
    plan_id: uuid.UUID,
    data: PlanDecision,
    membership: ClinicMember,
    user: CurrentUser,
    db: DbSession,
) -> TreatmentPlan:
    """Record the patient's answer: accept, decline (with a reason) or defer."""
    return await PlanService(db).decide(membership.clinic_id, patient_id, plan_id, user, data)


# Bills


@router.get("/bills", response_model=list[BillRead])
async def list_bills(
    membership: ClinicMember,
    db: DbSession,
    start: Annotated[date, Query(alias="from")],
    days: Annotated[int, Query(ge=1, le=31)] = 1,
    branch_id: uuid.UUID | None = None,
    patient_id: uuid.UUID | None = None,
) -> list[Bill]:
    return await BillingService(db).list(
        membership.clinic_id, start, days, branch_id=branch_id, patient_id=patient_id
    )


@router.post("/bills", response_model=BillRead, status_code=status.HTTP_201_CREATED)
async def raise_bill(
    data: BillCreate, membership: ClinicMember, user: CurrentUser, db: DbSession
) -> Bill:
    return await BillingService(db).raise_bill(membership, user, data)


@router.get("/bills/day-sheet", response_model=DaySheet)
async def day_sheet(
    membership: ClinicMember,
    db: DbSession,
    day: Annotated[date, Query(alias="date")],
    branch_id: uuid.UUID | None = None,
) -> DaySheet:
    return await BillingService(db).day_sheet(membership.clinic_id, day, branch_id)


@router.get("/bills/{bill_id}", response_model=BillRead)
async def get_bill(bill_id: uuid.UUID, membership: ClinicMember, db: DbSession) -> Bill:
    return await BillingService(db).get(membership.clinic_id, bill_id)


@router.post("/bills/{bill_id}/void", response_model=BillRead)
async def void_bill(
    bill_id: uuid.UUID, data: VoidBill, owner: ClinicOwner, user: CurrentUser, db: DbSession
) -> Bill:
    return await BillingService(db).void(owner.clinic_id, bill_id, user, data)
