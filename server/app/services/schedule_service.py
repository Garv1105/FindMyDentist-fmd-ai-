import uuid
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ConflictError, NotFoundError
from app.models.clinic import Branch, ClinicMembership
from app.models.schedule import Appointment, Chair
from app.models.user import User
from app.repositories.clinic_repository import ClinicRepository
from app.repositories.patient_repository import PatientRepository
from app.repositories.schedule_repository import ScheduleRepository
from app.schemas.schedule import (
    AppointmentCreate,
    ChairCreate,
    ChairRef,
    FreeSlot,
    StatusAction,
    StatusChange,
)
from app.services.notices import notify_roles

# Opening hours as the clinic app shows them; every clinic uses these until branches set their own.
OPEN, CLOSE, SATURDAY_CLOSE = time(9), time(19), time(13)
LUNCH = (time(13), time(14))
MIN_FREE_SLOT = timedelta(minutes=30)

OPEN_STATUSES = ("booked", "unconfirmed", "confirmed")
TRANSITIONS: dict[StatusAction, tuple[tuple[str, ...], str]] = {
    "confirm": (("booked", "unconfirmed"), "confirmed"),
    "check_in": (OPEN_STATUSES, "checked_in"),
    "complete": (("checked_in",), "completed"),
    "no_show": (OPEN_STATUSES, "no_show"),
    "cancel": ((*OPEN_STATUSES, "checked_in"), "cancelled"),
}


def open_windows(day: date) -> list[tuple[time, time]]:
    """The bookable stretches of a day: none on Sundays, mornings only on Saturdays."""
    match day.weekday():
        case 6:
            return []
        case 5:
            return [(OPEN, SATURDAY_CLOSE)]
        case _:
            return [(OPEN, LUNCH[0]), (LUNCH[1], CLOSE)]


def booking_problem(start: datetime, end: datetime, now: datetime) -> str | None:
    """Why a visit can't go in this slot, or None. Times are in the clinic's time zone."""
    day = start.date()
    if day.weekday() == 6:
        return "The clinic is closed on Sundays."
    if start < now:
        return "That time has already passed."
    if start.time() < OPEN or end.date() != day or end.time() > CLOSE:
        return f"Outside opening hours ({OPEN:%H:%M}–{CLOSE:%H:%M})."
    if day.weekday() == 5 and end.time() > SATURDAY_CLOSE:
        return f"Saturdays close at {SATURDAY_CLOSE:%H:%M}."
    if start.time() < LUNCH[1] and end.time() > LUNCH[0]:
        return f"Overlaps the lunch break ({LUNCH[0]:%H:%M}–{LUNCH[1]:%H:%M})."
    return None


def _next_quarter_hour(moment: datetime) -> datetime:
    floored = moment.replace(second=0, microsecond=0, minute=moment.minute // 15 * 15)
    return floored if floored == moment else floored + timedelta(minutes=15)


class ScheduleService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.schedule = ScheduleRepository(db)
        self.clinics = ClinicRepository(db)

    async def _zone(self, clinic_id: uuid.UUID) -> ZoneInfo:
        clinic = await self.clinics.get(clinic_id)
        if clinic is None:
            raise NotFoundError("Clinic not found")
        return ZoneInfo(clinic.timezone)

    async def _branch(self, clinic_id: uuid.UUID, branch_id: uuid.UUID) -> Branch:
        branch = await self.schedule.get_branch(clinic_id, branch_id)
        if branch is None:
            raise NotFoundError("Branch not found")
        return branch

    async def _clinician(self, clinic_id: uuid.UUID, user_id: uuid.UUID) -> None:
        membership = await self.clinics.get_membership(clinic_id, user_id)
        if membership is None or membership.status != "active" or membership.role == "receptionist":
            raise AppError("Pick a dentist who works at this clinic")

    async def chairs(self, clinic_id: uuid.UUID, branch_id: uuid.UUID) -> list[Chair]:
        await self._branch(clinic_id, branch_id)
        return await self.schedule.list_chairs(branch_id)

    async def add_chair(
        self, clinic_id: uuid.UUID, branch_id: uuid.UUID, data: ChairCreate
    ) -> Chair:
        await self._branch(clinic_id, branch_id)
        if data.dentist_id:
            await self._clinician(clinic_id, data.dentist_id)
        chair = Chair(branch_id=branch_id, **data.model_dump())
        try:
            await self.schedule.add(chair)
        except IntegrityError:
            raise ConflictError("This branch already has a chair with that name") from None
        await self.db.refresh(chair, ["dentist"])
        return chair

    async def appointments(
        self,
        membership: ClinicMembership,
        start: date,
        days: int,
        branch_id: uuid.UUID | None,
    ) -> list[Appointment]:
        zone = await self._zone(membership.clinic_id)
        first = datetime.combine(start, time(), zone)
        # Associate dentists see their own calendar; owners and front desk see everyone's.
        dentist_id = membership.user_id if membership.role == "dentist" else None
        return await self.schedule.between(
            membership.clinic_id,
            first,
            first + timedelta(days=days),
            branch_id=branch_id,
            dentist_id=dentist_id,
        )

    async def get(self, clinic_id: uuid.UUID, appointment_id: uuid.UUID) -> Appointment:
        appointment = await self.schedule.get(clinic_id, appointment_id)
        if appointment is None:
            raise NotFoundError("Appointment not found")
        return appointment

    async def book(
        self, clinic_id: uuid.UUID, user: User, data: AppointmentCreate
    ) -> Appointment:
        zone = await self._zone(clinic_id)
        chair = await self.schedule.get_chair(clinic_id, data.chair_id)
        if chair is None:
            raise NotFoundError("Chair not found")
        if await PatientRepository(self.db).get(clinic_id, data.patient_id) is None:
            raise NotFoundError("Patient not found")
        if data.dentist_id:
            await self._clinician(clinic_id, data.dentist_id)

        start = data.starts_at.astimezone(zone)
        end = start + timedelta(minutes=data.minutes)
        if problem := booking_problem(start, end, datetime.now(zone)):
            raise AppError(problem)
        if clash := await self.schedule.clash(chair.id, start, end):
            raise ConflictError(
                f"Clashes with {clash.patient.full_name} at "
                f"{clash.starts_at.astimezone(zone):%H:%M} in {chair.name}."
            )

        appointment = Appointment(
            clinic_id=clinic_id,
            branch_id=chair.branch_id,
            chair_id=chair.id,
            patient_id=data.patient_id,
            dentist_id=data.dentist_id or chair.dentist_id,
            starts_at=start,
            ends_at=end,
            treatment=data.treatment,
            # The desk books with the patient in front of them; online bookings wait for a confirm.
            status="booked" if data.via_fmd else "confirmed",
            via_fmd=data.via_fmd,
            created_by=user.id,
        )
        try:
            await self.schedule.add(appointment)
        except IntegrityError:
            # The exclusion constraint caught a booking that raced ours into the same chair.
            raise ConflictError(
                "That chair was just booked for this time. Pick another slot."
            ) from None
        booked = await self.get(clinic_id, appointment.id)
        if data.via_fmd:
            # nobody at the desk saw an online booking arrive: tell the owner and front desk
            await notify_roles(
                self.db,
                clinic_id,
                ("owner", "receptionist"),
                f"New booking via FMD: {booked.patient.full_name}, "
                f"{start:%d %b %H:%M}, {booked.treatment}",
                f"calendar?date={start.date().isoformat()}",
                skip=user.id,
            )
        return booked

    async def change_status(
        self, clinic_id: uuid.UUID, appointment_id: uuid.UUID, data: StatusChange
    ) -> Appointment:
        appointment = await self.get(clinic_id, appointment_id)
        allowed_from, to = TRANSITIONS[data.action]
        if appointment.status not in allowed_from:
            raise ConflictError(
                f"Can't {data.action.replace('_', ' ')} an appointment that is "
                f"{appointment.status.replace('_', ' ')}"
            )
        now = datetime.now(UTC)
        if data.action == "no_show" and appointment.starts_at > now:
            raise AppError("A visit can only be marked as a no-show once its start time has passed")
        appointment.status = to
        if data.action in ("no_show", "cancel"):
            appointment.missed_reason = data.reason
        if data.action == "cancel":
            appointment.cancelled_by = data.cancelled_by
            appointment.cancelled_at = now
        await self.db.flush()
        return await self.get(clinic_id, appointment_id)

    async def free_slots(
        self, clinic_id: uuid.UUID, branch_id: uuid.UUID, day: date
    ) -> list[FreeSlot]:
        """Gaps of 30 minutes or more in each chair: opening hours minus bookings and the past."""
        zone = await self._zone(clinic_id)
        now = datetime.now(zone)
        chairs = await self.chairs(clinic_id, branch_id)
        if day < now.date() or not open_windows(day):
            return []
        start = datetime.combine(day, time(), zone)
        booked = [
            a
            for a in await self.schedule.between(
                clinic_id, start, start + timedelta(days=1), branch_id=branch_id
            )
            if a.status != "cancelled"
        ]
        floor = _next_quarter_hour(now) if day == now.date() else start

        slots: list[FreeSlot] = []
        for chair in chairs:
            busy = [(a.starts_at, a.ends_at) for a in booked if a.chair_id == chair.id]
            for opens, closes in open_windows(day):
                window_start = datetime.combine(day, opens, zone)
                window_end = datetime.combine(day, closes, zone)
                cursor = max(window_start, floor)
                for busy_start, busy_end in [*busy, (window_end, window_end)]:
                    gap_end = min(busy_start, window_end)
                    if gap_end - cursor >= MIN_FREE_SLOT:
                        slots.append(FreeSlot(
                            chair=ChairRef.model_validate(chair),
                            starts_at=cursor,
                            minutes=int((gap_end - cursor).total_seconds() // 60),
                        ))
                    cursor = max(cursor, busy_end)
                    if cursor >= window_end:
                        break
        return sorted(slots, key=lambda s: (s.starts_at, s.chair.name))
