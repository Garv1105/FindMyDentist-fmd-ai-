import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import Role
from app.schemas.dentist_profile import DentistProfileRead

Gender = Literal["female", "male", "other", "undisclosed"]


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str = Field(min_length=1, max_length=200)
    year_of_birth: int | None = Field(default=None, ge=1900, le=2100)
    gender: Gender | None = None
    city: str | None = Field(default=None, max_length=100)


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    phone: str
    email: str | None
    email_verified: bool
    mfa_enabled: bool
    year_of_birth: int | None
    gender: str | None
    city: str | None
    created_at: datetime


class WorkspaceSummary(BaseModel):
    clinic_id: uuid.UUID
    clinic_name: str
    role: Role


class MeRead(UserRead):
    mfa_method: str | None
    mfa_methods: list[str]
    dentist_profile: DentistProfileRead | None
    workspaces: list[WorkspaceSummary]
