import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    Uuid,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.clinic import Branch
from app.models.patient import Patient
from app.models.user import User

APPOINTMENT_STATUSES = (
    "booked", "unconfirmed", "confirmed", "checked_in", "completed", "no_show", "cancelled"
)


class Chair(TimestampMixin, Base):
    __tablename__ = "chairs"
    __table_args__ = (UniqueConstraint("branch_id", "name"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    branch_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("branches.id"))
    name: Mapped[str] = mapped_column(String(50))
    # Who usually works this chair; bookings default to them.
    dentist_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))

    branch: Mapped[Branch] = relationship(lazy="raise")
    dentist: Mapped[User | None] = relationship(lazy="raise")


class Appointment(TimestampMixin, Base):
    """One visit in one chair. The database refuses two live visits overlapping in a chair."""

    __tablename__ = "appointments"
    __table_args__ = (
        CheckConstraint(
            "status in (" + ", ".join(f"'{s}'" for s in APPOINTMENT_STATUSES) + ")",
            name="status",
        ),
        CheckConstraint("ends_at > starts_at", name="ends_after_start"),
        CheckConstraint("cancelled_by in ('patient', 'clinic')", name="cancelled_by"),
        CheckConstraint(
            "(status = 'cancelled') = (cancelled_at is not null)", name="cancelled_at"
        ),
        Index("ix_appointments_clinic_starts", "clinic_id", "starts_at"),
        Index("ix_appointments_patient", "patient_id", "starts_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    branch_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("branches.id"))
    chair_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("chairs.id"))
    patient_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("patients.id"))
    dentist_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    treatment: Mapped[str] = mapped_column(String(100))
    status: Mapped[str] = mapped_column(String(20), server_default="booked")
    via_fmd: Mapped[bool] = mapped_column(Boolean, server_default=false())
    # Why a visit was missed or cancelled, picked from a list at the desk; feeds the no-show report.
    missed_reason: Mapped[str | None] = mapped_column(String(200))
    cancelled_by: Mapped[str | None] = mapped_column(String(10))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))

    patient: Mapped[Patient] = relationship(lazy="raise")
    chair: Mapped[Chair] = relationship(lazy="raise")
    dentist: Mapped[User | None] = relationship(lazy="raise", foreign_keys=[dentist_id])

    @property
    def minutes(self) -> int:
        return int((self.ends_at - self.starts_at).total_seconds() // 60)
