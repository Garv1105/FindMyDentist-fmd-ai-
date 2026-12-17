import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    UniqueConstraint,
    Uuid,
    func,
    text,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.patient import Patient
from app.models.user import User

# Money is integer paise throughout: no float rounding, and GST rounds once per line.
PAYMENT_MODES = ("UPI", "Cash", "Card", "Bank transfer", "Insurance", "EMI partner")
DISCOUNT_REASONS = (
    "Returning patient", "Family member", "Senior citizen", "Staff", "Dental camp", "Other"
)
DECLINE_REASONS = (
    "Cost", "Wants a second opinion", "Not urgent for them", "Fear or anxiety", "Time off work",
    "Other",
)
GST_RATES = (0, 5, 12, 18, 28)


def _in(column: str, values: tuple) -> str:
    return f"{column} in (" + ", ".join(f"'{v}'" for v in values) + ")"


class Treatment(TimestampMixin, Base):
    """The clinic's price list. GST rates come from here (the clinic's CA confirms the mapping)."""

    __tablename__ = "treatments"
    __table_args__ = (
        UniqueConstraint("clinic_id", "name"),
        CheckConstraint("fee_paise >= 0", name="fee"),
        CheckConstraint("gst_rate in (0, 5, 12, 18, 28)", name="gst_rate"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    name: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(50))
    fee_paise: Mapped[int] = mapped_column(BigInteger)
    gst_rate: Mapped[int] = mapped_column(SmallInteger, server_default="0")
    active: Mapped[bool] = mapped_column(Boolean, server_default=true())


class TreatmentPlan(TimestampMixin, Base):
    __tablename__ = "treatment_plans"
    __table_args__ = (
        UniqueConstraint("patient_id", "version"),
        CheckConstraint(
            "status in ('proposed', 'accepted', 'declined', 'deferred', 'superseded')",
            name="status",
        ),
        CheckConstraint(_in("decline_reason", DECLINE_REASONS), name="decline_reason"),
        CheckConstraint("(status = 'declined') = (decline_reason is not null)", name="declined"),
        CheckConstraint("discount_paise >= 0", name="discount"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    patient_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("patients.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), server_default="proposed")
    discount_paise: Mapped[int] = mapped_column(BigInteger, server_default="0")
    discount_note: Mapped[str | None] = mapped_column(String(200))
    decline_reason: Mapped[str | None] = mapped_column(String(50))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decided_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))

    items: Mapped[list[PlanItem]] = relationship(lazy="raise", order_by="PlanItem.position")
    author: Mapped[User] = relationship(lazy="raise", foreign_keys=[created_by])

    @property
    def total_paise(self) -> int:
        return sum(i.qty * i.fee_paise for i in self.items) - self.discount_paise


class PlanItem(Base):
    __tablename__ = "plan_items"
    __table_args__ = (
        CheckConstraint("qty between 1 and 32", name="qty"),
        CheckConstraint("fee_paise >= 0", name="fee"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    plan_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("treatment_plans.id"), index=True)
    position: Mapped[int] = mapped_column(SmallInteger)
    treatment_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("treatments.id"))
    treatment: Mapped[str] = mapped_column(String(100))
    tooth: Mapped[str | None] = mapped_column(String(10))
    qty: Mapped[int] = mapped_column(SmallInteger, server_default="1")
    fee_paise: Mapped[int] = mapped_column(BigInteger)


class Bill(TimestampMixin, Base):
    """Paid in full when raised; there are no refunds. Only the owner voids, with a reason."""

    __tablename__ = "bills"
    __table_args__ = (
        UniqueConstraint("clinic_id", "number"),
        CheckConstraint("status in ('paid', 'void')", name="status"),
        CheckConstraint(_in("payment_mode", PAYMENT_MODES), name="payment_mode"),
        CheckConstraint(_in("discount_reason", DISCOUNT_REASONS), name="discount_reason"),
        CheckConstraint("(status = 'void') = (voided_at is not null)", name="voided"),
        Index("ix_bills_clinic_created", "clinic_id", "created_at"),
        Index(
            "uq_bills_paid_appointment",
            "appointment_id",
            unique=True,
            postgresql_where=text("status = 'paid'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    branch_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("branches.id"))
    number: Mapped[int] = mapped_column(Integer)
    patient_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("patients.id"), index=True)
    appointment_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("appointments.id"))
    status: Mapped[str] = mapped_column(String(10), server_default="paid")
    payment_mode: Mapped[str] = mapped_column(String(20))
    payment_ref: Mapped[str | None] = mapped_column(String(100))
    discount_reason: Mapped[str | None] = mapped_column(String(50))
    total_paise: Mapped[int] = mapped_column(BigInteger)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    void_reason: Mapped[str | None] = mapped_column(String(500))
    voided_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    lines: Mapped[list[BillLine]] = relationship(lazy="raise", order_by="BillLine.position")
    patient: Mapped[Patient] = relationship(lazy="raise")
    author: Mapped[User] = relationship(lazy="raise", foreign_keys=[created_by])

    @property
    def bill_no(self) -> str:
        return f"B-{self.number:06d}"

    @property
    def discount_paise(self) -> int:
        return sum(line.discount_paise for line in self.lines)

    @property
    def gst_paise(self) -> int:
        return sum(line.gst_paise for line in self.lines)


class BillLine(Base):
    __tablename__ = "bill_lines"
    __table_args__ = (
        CheckConstraint("qty between 1 and 32", name="qty"),
        CheckConstraint("discount_paise between 0 and list_fee_paise", name="discount"),
        CheckConstraint(
            "amount_paise = list_fee_paise - discount_paise + gst_paise", name="amount"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    bill_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("bills.id"), index=True)
    position: Mapped[int] = mapped_column(SmallInteger)
    treatment_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("treatments.id"))
    description: Mapped[str] = mapped_column(String(100))
    qty: Mapped[int] = mapped_column(SmallInteger, server_default="1")
    list_fee_paise: Mapped[int] = mapped_column(BigInteger)
    discount_paise: Mapped[int] = mapped_column(BigInteger, server_default="0")
    gst_rate: Mapped[int] = mapped_column(SmallInteger)
    gst_paise: Mapped[int] = mapped_column(BigInteger)
    amount_paise: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
