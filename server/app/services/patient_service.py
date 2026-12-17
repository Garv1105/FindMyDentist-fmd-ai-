import uuid
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, NotFoundError
from app.models.patient import ClinicalNote, NoteAmendment, Patient
from app.models.user import User
from app.repositories.patient_repository import PatientRepository
from app.schemas.patient import (
    ADULT_AGE,
    AmendmentCreate,
    DuplicatePair,
    NoteCreate,
    PatientCreate,
    PatientRead,
    PatientUpdate,
    age_on,
)

REQUIRED_PATIENT_FIELDS = {"full_name", "phone", "date_of_birth", "gender", "alerts"}


class PatientService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.patients = PatientRepository(db)

    async def register(self, clinic_id: uuid.UUID, user: User, data: PatientCreate) -> Patient:
        patient = Patient(
            clinic_id=clinic_id,
            number=await self.patients.next_number(clinic_id),
            created_by=user.id,
            **data.model_dump(),
        )
        await self.patients.add(patient)
        await self.db.refresh(patient)
        return patient

    async def get(self, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> Patient:
        patient = await self.patients.get(clinic_id, patient_id)
        if patient is None:
            raise NotFoundError("Patient not found")
        return patient

    async def search(
        self, clinic_id: uuid.UUID, q: str | None, *, limit: int, offset: int
    ) -> list[Patient]:
        return await self.patients.search(clinic_id, q, limit=limit, offset=offset)

    async def update(
        self, clinic_id: uuid.UUID, patient_id: uuid.UUID, data: PatientUpdate
    ) -> Patient:
        patient = await self.get(clinic_id, patient_id)
        for field, value in data.model_dump(exclude_unset=True).items():
            if value is None and field in REQUIRED_PATIENT_FIELDS:
                continue
            setattr(patient, field, value)
        if age_on(patient.date_of_birth, date.today()) < ADULT_AGE and not patient.guardian_name:
            raise AppError("A patient under 18 needs a parent or guardian on the record")
        await self.db.flush()
        await self.db.refresh(patient)
        return patient

    async def duplicates(self, clinic_id: uuid.UUID) -> list[DuplicatePair]:
        return [
            DuplicatePair(first=PatientRead.model_validate(a), second=PatientRead.model_validate(b))
            for a, b in await self.patients.duplicates(clinic_id)
        ]

    async def notes(self, clinic_id: uuid.UUID, patient_id: uuid.UUID) -> list[ClinicalNote]:
        await self.get(clinic_id, patient_id)
        return await self.patients.notes(clinic_id, patient_id)

    async def add_note(
        self, clinic_id: uuid.UUID, patient_id: uuid.UUID, user: User, data: NoteCreate
    ) -> ClinicalNote:
        await self.get(clinic_id, patient_id)
        note = ClinicalNote(
            clinic_id=clinic_id, patient_id=patient_id, author_id=user.id, body=data.body
        )
        await self.patients.add(note)
        return await self._note(clinic_id, patient_id, note.id)

    async def amend_note(
        self,
        clinic_id: uuid.UUID,
        patient_id: uuid.UUID,
        note_id: uuid.UUID,
        user: User,
        data: AmendmentCreate,
    ) -> ClinicalNote:
        await self._note(clinic_id, patient_id, note_id)
        await self.patients.add(
            NoteAmendment(note_id=note_id, author_id=user.id, reason=data.reason, body=data.body)
        )
        return await self._note(clinic_id, patient_id, note_id)

    async def _note(
        self, clinic_id: uuid.UUID, patient_id: uuid.UUID, note_id: uuid.UUID
    ) -> ClinicalNote:
        note = await self.patients.get_note(clinic_id, patient_id, note_id)
        if note is None:
            raise NotFoundError("Note not found")
        return note
