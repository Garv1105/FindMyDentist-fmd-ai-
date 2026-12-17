import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import OptionalText
from app.schemas.patient import Author
from app.schemas.schedule import PatientRef

ChecklistName = Literal["opening", "closing"]


class TaskCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=200)
    note: OptionalText = Field(default=None, max_length=500)
    # set for a follow-up about a patient (call about the crown, a recall)
    patient_id: uuid.UUID | None = None
    assignee_id: uuid.UUID | None = None
    due_on: date | None = None
    # a suggestion from the AI manager that a person accepted
    from_ai: bool = False


class TaskUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str | None = Field(default=None, min_length=1, max_length=200)
    note: OptionalText = Field(default=None, max_length=500)
    assignee_id: uuid.UUID | None = None
    due_on: date | None = None
    done: bool | None = None


class TaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: Literal["task", "follow_up"]
    title: str
    note: str | None
    patient: PatientRef | None
    assignee: Author | None
    due_on: date | None
    from_ai: bool
    done: bool
    done_at: datetime | None
    created_at: datetime


class ChecklistItemCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    list: ChecklistName
    label: str = Field(min_length=1, max_length=200)


class ChecklistItemUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    label: str | None = Field(default=None, min_length=1, max_length=200)
    active: bool | None = None


class ChecklistItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    list: ChecklistName
    label: str
    position: int
    active: bool


class ChecklistEntry(BaseModel):
    id: uuid.UUID
    label: str
    ticked: bool
    ticked_by: Author | None
    ticked_at: datetime | None


class ChecklistRead(BaseModel):
    """One branch's checklist for one day."""

    list: ChecklistName
    day: date
    branch_id: uuid.UUID
    items: list[ChecklistEntry]
    complete: bool


class Tick(BaseModel):
    ticked: bool


class HandoverCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    body: str = Field(min_length=1, max_length=2000)
    branch_id: uuid.UUID | None = None


class HandoverRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    branch_id: uuid.UUID | None
    author: Author
    body: str
    created_at: datetime


class NoticeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    text: str
    href: str
    read: bool
    created_at: datetime


class NoticeList(BaseModel):
    unread: int
    notices: list[NoticeRead]
