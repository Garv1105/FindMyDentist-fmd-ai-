import uuid
from datetime import date, datetime
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from app.schemas.common import Email, OptionalText, Phone

Gender = Literal["female", "male", "other", "undisclosed"]
Alert = Annotated[str, Field(min_length=1, max_length=200)]
ADULT_AGE = 18


def _past_date(value: date) -> date:
    if value > date.today():
        raise ValueError("Date of birth can't be in the future")
    if value.year < 1900:
        raise ValueError("Enter a real date of birth")
    return value


def age_on(born: date, today: date) -> int:
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


DateOfBirth = Annotated[date, AfterValidator(_past_date)]


class PatientCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str = Field(min_length=1, max_length=200)
    phone: Phone
    date_of_birth: DateOfBirth
    gender: Gender
    guardian_name: OptionalText = Field(default=None, max_length=200)
    email: Email | None = None
    language: OptionalText = Field(default=None, max_length=50)
    address: OptionalText = Field(default=None, max_length=500)
    referred_by: OptionalText = Field(default=None, max_length=200)
    alerts: list[Alert] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def minors_need_a_guardian(self) -> Self:
        if age_on(self.date_of_birth, date.today()) < ADULT_AGE and not self.guardian_name:
            raise ValueError("A patient under 18 needs a parent or guardian on the record")
        return self


class PatientUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str | None = Field(default=None, min_length=1, max_length=200)
    phone: Phone | None = None
    date_of_birth: DateOfBirth | None = None
    gender: Gender | None = None
    guardian_name: OptionalText = Field(default=None, max_length=200)
    email: Email | None = None
    language: OptionalText = Field(default=None, max_length=50)
    address: OptionalText = Field(default=None, max_length=500)
    referred_by: OptionalText = Field(default=None, max_length=200)
    alerts: list[Alert] | None = Field(default=None, max_length=20)


class PatientRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    pid: str
    full_name: str
    phone: str
    date_of_birth: date
    gender: Gender
    guardian_name: str | None
    email: str | None
    language: str | None
    address: str | None
    referred_by: str | None
    alerts: list[str]
    created_at: datetime


class DuplicatePair(BaseModel):
    """Two records that look like the same person: same mobile number and date of birth."""

    first: PatientRead
    second: PatientRead


class Author(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str


class NoteCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    body: str = Field(min_length=1, max_length=10_000)


class AmendmentCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    reason: str = Field(min_length=1, max_length=500)
    body: str = Field(min_length=1, max_length=10_000)


class AmendmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    author: Author
    reason: str
    body: str
    created_at: datetime


class NoteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    author: Author
    body: str
    created_at: datetime
    amendments: list[AmendmentRead]
