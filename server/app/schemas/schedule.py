import uuid
from datetime import datetime
from typing import Literal, Self

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from app.schemas.patient import Author

AppointmentStatus = Literal[
    "booked", "unconfirmed", "confirmed", "checked_in", "completed", "no_show", "cancelled"
]
StatusAction = Literal["confirm", "check_in", "complete", "no_show", "cancel"]


class ChairCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=50)
    dentist_id: uuid.UUID | None = None


class ChairRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    branch_id: uuid.UUID
    name: str
    dentist: Author | None


class AppointmentCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    patient_id: uuid.UUID
    chair_id: uuid.UUID
    starts_at: AwareDatetime
    minutes: int = Field(ge=10, le=240, multiple_of=5)
    treatment: str = Field(min_length=1, max_length=100)
    dentist_id: uuid.UUID | None = None
    via_fmd: bool = False


class StatusChange(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    action: StatusAction
    # Why the visit was missed or cancelled, for the no-show report.
    reason: str | None = Field(default=None, max_length=200)
    cancelled_by: Literal["patient", "clinic"] | None = None

    @model_validator(mode="after")
    def cancellations_say_who(self) -> Self:
        if self.action == "cancel" and self.cancelled_by is None:
            raise ValueError("Say whether the patient or the clinic cancelled")
        return self


class PatientRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    pid: str
    full_name: str


class ChairRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str


class AppointmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    branch_id: uuid.UUID
    chair: ChairRef
    patient: PatientRef
    dentist: Author | None
    starts_at: datetime
    ends_at: datetime
    minutes: int
    treatment: str
    status: AppointmentStatus
    via_fmd: bool
    missed_reason: str | None
    cancelled_by: str | None
    created_at: datetime


class FreeSlot(BaseModel):
    chair: ChairRef
    starts_at: datetime
    minutes: int
