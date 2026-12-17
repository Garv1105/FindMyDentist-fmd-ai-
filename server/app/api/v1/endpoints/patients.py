import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import ClinicClinician, ClinicMember, CurrentUser, DbSession
from app.models.patient import ClinicalNote, Patient
from app.schemas.patient import (
    AmendmentCreate,
    DuplicatePair,
    NoteCreate,
    NoteRead,
    PatientCreate,
    PatientRead,
    PatientUpdate,
)
from app.services.patient_service import PatientService

router = APIRouter(prefix="/clinics/{clinic_id}/patients", tags=["patients"])


@router.get("", response_model=list[PatientRead])
async def list_patients(
    membership: ClinicMember,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Patient]:
    """Search by name, patient number (FMD-00412 or 412) or at least four digits of the mobile."""
    q = q.strip() if q else None
    return await PatientService(db).search(membership.clinic_id, q, limit=limit, offset=offset)


@router.post("", response_model=PatientRead, status_code=status.HTTP_201_CREATED)
async def register_patient(
    data: PatientCreate, membership: ClinicMember, user: CurrentUser, db: DbSession
) -> Patient:
    return await PatientService(db).register(membership.clinic_id, user, data)


@router.get("/duplicates", response_model=list[DuplicatePair])
async def list_duplicates(membership: ClinicMember, db: DbSession) -> list[DuplicatePair]:
    return await PatientService(db).duplicates(membership.clinic_id)


@router.get("/{patient_id}", response_model=PatientRead)
async def get_patient(patient_id: uuid.UUID, membership: ClinicMember, db: DbSession) -> Patient:
    return await PatientService(db).get(membership.clinic_id, patient_id)


@router.patch("/{patient_id}", response_model=PatientRead)
async def update_patient(
    patient_id: uuid.UUID, data: PatientUpdate, membership: ClinicMember, db: DbSession
) -> Patient:
    return await PatientService(db).update(membership.clinic_id, patient_id, data)


@router.get("/{patient_id}/notes", response_model=list[NoteRead])
async def list_notes(
    patient_id: uuid.UUID, clinician: ClinicClinician, db: DbSession
) -> list[ClinicalNote]:
    return await PatientService(db).notes(clinician.clinic_id, patient_id)


@router.post(
    "/{patient_id}/notes", response_model=NoteRead, status_code=status.HTTP_201_CREATED
)
async def add_note(
    patient_id: uuid.UUID,
    data: NoteCreate,
    clinician: ClinicClinician,
    user: CurrentUser,
    db: DbSession,
) -> ClinicalNote:
    return await PatientService(db).add_note(clinician.clinic_id, patient_id, user, data)


@router.post(
    "/{patient_id}/notes/{note_id}/amendments",
    response_model=NoteRead,
    status_code=status.HTTP_201_CREATED,
)
async def amend_note(
    patient_id: uuid.UUID,
    note_id: uuid.UUID,
    data: AmendmentCreate,
    clinician: ClinicClinician,
    user: CurrentUser,
    db: DbSession,
) -> ClinicalNote:
    """Signed notes are never edited: the correction is added beneath, with a reason."""
    return await PatientService(db).amend_note(clinician.clinic_id, patient_id, note_id, user, data)
