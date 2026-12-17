import uuid
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import OptionalText, Role
from app.schemas.dentist_profile import DentistProfileRead

Language = Annotated[str, Field(min_length=1, max_length=40)]
Service = Annotated[str, Field(min_length=1, max_length=100)]


class DentistProfileUpdate(BaseModel):
    """A dentist's own changes; anything left out stays as it is. A new council or registration
    number sends the profile back to unverified until FMD checks it again."""

    model_config = ConfigDict(str_strip_whitespace=True)

    council: str | None = Field(default=None, min_length=2, max_length=100)
    registration_no: str | None = Field(default=None, min_length=1, max_length=50)
    qualifications: OptionalText = Field(default=None, max_length=200)
    specialisation: OptionalText = Field(default=None, max_length=100)
    display_name: OptionalText = Field(default=None, max_length=200)
    bio: OptionalText = Field(default=None, max_length=600)
    languages: list[Language] | None = Field(default=None, max_length=10)
    experience_years: int | None = Field(default=None, ge=0, le=70)
    consultation_fee_paise: int | None = Field(default=None, ge=0, le=10_000_000)
    timings: OptionalText = Field(default=None, max_length=200)
    services: list[Service] | None = Field(default=None, max_length=20)
    visible_on_fmd: bool | None = None


class DentistProfileFull(DentistProfileRead):
    """The dentist's own view of their profile, public page fields included."""

    display_name: str | None
    bio: str | None
    languages: list[str]
    experience_years: int | None
    consultation_fee_paise: int | None
    timings: str | None
    services: list[str]
    visible_on_fmd: bool


class PracticeAt(BaseModel):
    clinic_id: uuid.UUID
    name: str
    city: str


class DentistPublic(BaseModel):
    """What anyone on FMD Main sees: no phone, email or registration number."""

    id: uuid.UUID
    name: str
    qualifications: str | None
    specialisation: str | None
    verified: Literal[True]
    bio: str | None
    languages: list[str]
    experience_years: int | None
    consultation_fee_paise: int | None
    timings: str | None
    services: list[str]
    practices_at: list[PracticeAt]


class TeamChair(BaseModel):
    id: uuid.UUID
    name: str
    branch_id: uuid.UUID
    branch_name: str


class TeamPerson(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    phone: str
    email: str | None


class TeamMember(BaseModel):
    user: TeamPerson
    role: Role
    status: Literal["active", "deactivated"]
    chairs: list[TeamChair]
    # dentists only: how patients see their name, and whether FMD has verified the registration
    display_name: str | None
    verification_status: str | None


class BranchUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=100)
    area: str | None = Field(default=None, min_length=1, max_length=100)
    address: OptionalText = Field(default=None, max_length=500)


AiPermissionId = Literal[
    "read", "draft_messages", "send_messages", "draft_content", "book", "billing", "clinical"
]


class AiPermissionRead(BaseModel):
    id: AiPermissionId
    label: str
    detail: str
    allowed: bool
    locked: bool


class AiPermissionSet(BaseModel):
    allowed: bool
