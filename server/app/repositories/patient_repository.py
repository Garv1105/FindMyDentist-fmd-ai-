import re
import uuid

from sqlalchemy import Select, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased, selectinload

from app.models.clinic import Clinic
from app.models.patient import ClinicalNote, NoteAmendment, Patient


class PatientRepository:
    """Every query is scoped to one clinic: another clinic's patient id is simply not found."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def next_number(self, clinic_id: uuid.UUID) -> int:
        # The row lock taken by UPDATE serialises concurrent registrations in the same clinic.
        return await self.db.scalar(
            update(Clinic)
            .where(Clinic.id == clinic_id)
            .values(patient_seq=Clinic.patient_seq + 1)
            .returning(Clinic.patient_seq)
        )

    async def get(self, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> Patient | None:
        return await self.db.scalar(
            select(Patient).where(Patient.clinic_id == clinic_id, Patient.id == patient_id)
        )

    async def search(
        self, clinic_id: uuid.UUID, q: str | None, *, limit: int, offset: int
    ) -> list[Patient]:
        stmt: Select = select(Patient).where(Patient.clinic_id == clinic_id)
        if q:
            # A sequential scan of one clinic's rows; add a pg_trgm index if clinics grow past ~50k.
            terms = [Patient.full_name.icontains(q, autoescape=True)]
            if number := re.fullmatch(r"(?:fmd-?)?0*(\d{1,9})", q, re.IGNORECASE):
                terms.append(Patient.number == int(number[1]))
            if len(digits := re.sub(r"\D", "", q)) >= 4:
                terms.append(Patient.phone.contains(digits))
            stmt = stmt.where(or_(*terms))
        result = await self.db.scalars(
            stmt.order_by(func.lower(Patient.full_name), Patient.number).limit(limit).offset(offset)
        )
        return list(result)

    async def duplicates(self, clinic_id: uuid.UUID) -> list[tuple[Patient, Patient]]:
        other = aliased(Patient)
        rows = await self.db.execute(
            select(Patient, other)
            .join(
                other,
                (other.clinic_id == Patient.clinic_id)
                & (other.phone == Patient.phone)
                & (other.date_of_birth == Patient.date_of_birth)
                & (other.number > Patient.number),
            )
            .where(Patient.clinic_id == clinic_id)
            .order_by(Patient.number, other.number)
        )
        return [(a, b) for a, b in rows.tuples()]

    async def add(self, obj: Patient | ClinicalNote | NoteAmendment) -> None:
        self.db.add(obj)
        await self.db.flush()

    def _notes(self) -> Select:
        return select(ClinicalNote).options(
            selectinload(ClinicalNote.author),
            selectinload(ClinicalNote.amendments).selectinload(NoteAmendment.author),
        )

    async def notes(self, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> list[ClinicalNote]:
        result = await self.db.scalars(
            self._notes()
            .where(ClinicalNote.clinic_id == clinic_id, ClinicalNote.patient_id == patient_id)
            .order_by(ClinicalNote.created_at.desc())
        )
        return list(result)

    async def get_note(
        self, clinic_id: uuid.UUID, patient_id: uuid.UUID, note_id: uuid.UUID
    ) -> ClinicalNote | None:
        return await self.db.scalar(
            self._notes().where(
                ClinicalNote.clinic_id == clinic_id,
                ClinicalNote.patient_id == patient_id,
                ClinicalNote.id == note_id,
            ).execution_options(populate_existing=True)
        )
