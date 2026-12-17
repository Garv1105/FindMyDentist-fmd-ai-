import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import ClinicMember, ClinicOwner, CurrentUser, DbSession
from app.models.schedule import Appointment, Chair
from app.schemas.schedule import (
    AppointmentCreate,
    AppointmentRead,
    ChairCreate,
    ChairRead,
    FreeSlot,
    StatusChange,
)
from app.services.schedule_service import ScheduleService

router = APIRouter(prefix="/clinics/{clinic_id}", tags=["schedule"])


@router.get("/branches/{branch_id}/chairs", response_model=list[ChairRead])
async def list_chairs(
    branch_id: uuid.UUID, membership: ClinicMember, db: DbSession
) -> list[Chair]:
    return await ScheduleService(db).chairs(membership.clinic_id, branch_id)


@router.post(
    "/branches/{branch_id}/chairs", response_model=ChairRead, status_code=status.HTTP_201_CREATED
)
async def add_chair(
    branch_id: uuid.UUID, data: ChairCreate, owner: ClinicOwner, db: DbSession
) -> Chair:
    return await ScheduleService(db).add_chair(owner.clinic_id, branch_id, data)


@router.get("/appointments", response_model=list[AppointmentRead])
async def list_appointments(
    membership: ClinicMember,
    db: DbSession,
    start: Annotated[date, Query(alias="from")],
    days: Annotated[int, Query(ge=1, le=31)] = 1,
    branch_id: uuid.UUID | None = None,
) -> list[Appointment]:
    """Visits overlapping `from` and the following days, in the clinic's time zone."""
    return await ScheduleService(db).appointments(membership, start, days, branch_id)


@router.post("/appointments", response_model=AppointmentRead, status_code=status.HTTP_201_CREATED)
async def book_appointment(
    data: AppointmentCreate, membership: ClinicMember, user: CurrentUser, db: DbSession
) -> Appointment:
    return await ScheduleService(db).book(membership.clinic_id, user, data)


@router.get("/appointments/{appointment_id}", response_model=AppointmentRead)
async def get_appointment(
    appointment_id: uuid.UUID, membership: ClinicMember, db: DbSession
) -> Appointment:
    return await ScheduleService(db).get(membership.clinic_id, appointment_id)


@router.post("/appointments/{appointment_id}/status", response_model=AppointmentRead)
async def change_status(
    appointment_id: uuid.UUID, data: StatusChange, membership: ClinicMember, db: DbSession
) -> Appointment:
    """Move a visit along booked → confirmed → checked in → completed, or to no-show / cancelled."""
    return await ScheduleService(db).change_status(membership.clinic_id, appointment_id, data)


@router.get("/branches/{branch_id}/free-slots", response_model=list[FreeSlot])
async def free_slots(
    branch_id: uuid.UUID,
    membership: ClinicMember,
    db: DbSession,
    day: Annotated[date, Query(alias="date")],
) -> list[FreeSlot]:
    return await ScheduleService(db).free_slots(membership.clinic_id, branch_id, day)
