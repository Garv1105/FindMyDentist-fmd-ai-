import uuid
from datetime import date, datetime
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.common import OptionalText
from app.schemas.patient import Author
from app.schemas.schedule import PatientRef

Paise = Annotated[int, Field(ge=0, le=10_000_000_00)]  # up to ₹1 crore on one line
GstRate = Literal[0, 5, 12, 18, 28]
PaymentMode = Literal["UPI", "Cash", "Card", "Bank transfer", "Insurance", "EMI partner"]
DiscountReason = Literal[
    "Returning patient", "Family member", "Senior citizen", "Staff", "Dental camp", "Other"
]
DeclineReason = Literal[
    "Cost", "Wants a second opinion", "Not urgent for them", "Fear or anxiety", "Time off work",
    "Other",
]
PlanStatus = Literal["proposed", "accepted", "declined", "deferred", "superseded"]


class TreatmentCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=50)
    fee_paise: Paise
    gst_rate: GstRate = 0


class TreatmentUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    category: str | None = Field(default=None, min_length=1, max_length=50)
    fee_paise: Paise | None = None
    gst_rate: GstRate | None = None
    active: bool | None = None


class TreatmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    category: str
    fee_paise: int
    gst_rate: int
    active: bool


class PlanItemIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    treatment_id: uuid.UUID
    tooth: OptionalText = Field(default=None, max_length=10)
    qty: int = Field(default=1, ge=1, le=32)
    # Leave out to quote the price list's fee.
    fee_paise: Paise | None = None


class PlanCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    items: list[PlanItemIn] = Field(min_length=1, max_length=50)
    discount_paise: Paise = 0
    discount_note: OptionalText = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def discounts_say_why(self) -> Self:
        if self.discount_paise and not self.discount_note:
            raise ValueError("Say why the plan is discounted")
        return self


class PlanDecision(BaseModel):
    decision: Literal["accept", "decline", "defer"]
    reason: DeclineReason | None = None

    @model_validator(mode="after")
    def declines_say_why(self) -> Self:
        if (self.decision == "decline") != (self.reason is not None):
            raise ValueError("Give a reason when, and only when, the patient declines")
        return self


class PlanItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    treatment_id: uuid.UUID
    treatment: str
    tooth: str | None
    qty: int
    fee_paise: int


class PlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    patient_id: uuid.UUID
    version: int
    status: PlanStatus
    items: list[PlanItemRead]
    discount_paise: int
    discount_note: str | None
    total_paise: int
    decline_reason: str | None
    decided_at: datetime | None
    author: Author
    created_at: datetime


class BillLineIn(BaseModel):
    treatment_id: uuid.UUID
    qty: int = Field(default=1, ge=1, le=32)
    # Owner only: charge a different unit fee from the price list.
    fee_paise: Paise | None = None
    discount_paise: Paise = 0


class BillCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    patient_id: uuid.UUID
    branch_id: uuid.UUID
    appointment_id: uuid.UUID | None = None
    lines: list[BillLineIn] = Field(min_length=1, max_length=30)
    payment_mode: PaymentMode
    payment_ref: OptionalText = Field(default=None, max_length=100)
    discount_reason: DiscountReason | None = None

    @model_validator(mode="after")
    def discounts_say_why(self) -> Self:
        if any(line.discount_paise for line in self.lines) and self.discount_reason is None:
            raise ValueError("Pick a reason for the discount")
        return self


class VoidBill(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    reason: str = Field(min_length=1, max_length=500)


class BillLineRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    treatment_id: uuid.UUID
    description: str
    qty: int
    list_fee_paise: int
    discount_paise: int
    gst_rate: int
    gst_paise: int
    amount_paise: int


class BillRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    bill_no: str
    branch_id: uuid.UUID
    patient: PatientRef
    appointment_id: uuid.UUID | None
    status: Literal["paid", "void"]
    payment_mode: PaymentMode
    payment_ref: str | None
    lines: list[BillLineRead]
    discount_paise: int
    discount_reason: str | None
    gst_paise: int
    total_paise: int
    author: Author
    void_reason: str | None
    voided_at: datetime | None
    created_at: datetime


class ModeTotal(BaseModel):
    total_paise: int = 0
    count: int = 0


class SheetDiscount(BaseModel):
    bill_no: str
    patient_name: str
    amount_paise: int
    reason: str
    given_by: str


class DaySheet(BaseModel):
    """The desk's end-of-day sheet: what came in, how, and every discount given."""

    date: date
    total_paise: int
    count: int
    by_mode: dict[PaymentMode, ModeTotal]
    discounts: list[SheetDiscount]
    voided: int
