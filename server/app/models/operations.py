import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    false,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.patient import Patient
from app.models.user import User

CHECKLISTS = ("opening", "closing")
DEFAULT_CHECKLISTS: dict[str, tuple[str, ...]] = {
    "opening": (
        "Autoclave cycle run and logged",
        "Chairs and suction checked",
        "Today's unconfirmed patients called",
        "Cash float counted",
        "Emergency kit and oxygen checked",
    ),
    "closing": (
        "Cash counted and the collection sheet signed off",
        "All completed visits billed",
        "Instruments in the autoclave",
        "Tomorrow's first patients confirmed",
        "Compressor and suction switched off",
    ),
}


class Task(TimestampMixin, Base):
    """A staff task, or a follow-up when it is about a patient (call about a crown, a recall)."""

    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint("kind in ('task', 'follow_up')", name="kind"),
        CheckConstraint(
            "(kind = 'follow_up') = (patient_id is not null)", name="follow_up_patient"
        ),
        CheckConstraint("(done_at is null) = (done_by is null)", name="done"),
        Index("ix_tasks_clinic_open", "clinic_id", "due_on", postgresql_where="done_at is null"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    kind: Mapped[str] = mapped_column(String(10), server_default="task")
    title: Mapped[str] = mapped_column(String(200))
    note: Mapped[str | None] = mapped_column(String(500))
    patient_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("patients.id"))
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    due_on: Mapped[date | None] = mapped_column(Date)
    # Suggested by the AI manager and accepted by a person; the AI never creates work on its own.
    from_ai: Mapped[bool] = mapped_column(Boolean, server_default=false())
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    done_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))

    patient: Mapped[Patient | None] = relationship(lazy="raise")
    assignee: Mapped[User | None] = relationship(lazy="raise", foreign_keys=[assignee_id])

    @property
    def done(self) -> bool:
        return self.done_at is not None


class ChecklistItem(TimestampMixin, Base):
    __tablename__ = "checklist_items"
    __table_args__ = (
        UniqueConstraint("clinic_id", "list", "label"),
        CheckConstraint("list in ('opening', 'closing')", name="list"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    list: Mapped[str] = mapped_column(String(10))
    label: Mapped[str] = mapped_column(String(200))
    position: Mapped[int] = mapped_column(SmallInteger)
    active: Mapped[bool] = mapped_column(Boolean, server_default=true())


class ChecklistTick(Base):
    """One item ticked at one branch on one day, by whom and when."""

    __tablename__ = "checklist_ticks"
    __table_args__ = (UniqueConstraint("item_id", "branch_id", "day"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    item_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("checklist_items.id"))
    branch_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("branches.id"))
    day: Mapped[date] = mapped_column(Date)
    ticked_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    ticked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    by: Mapped[User] = relationship(lazy="raise")


class Handover(Base):
    """A shift handover note. Append-only, like clinical notes: it stays as written."""

    __tablename__ = "handovers"
    __table_args__ = (Index("ix_handovers_clinic_created", "clinic_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    branch_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("branches.id"))
    author_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    author: Mapped[User] = relationship(lazy="raise")


class Notice(Base):
    """Something one person in the clinic should see: a new online booking, a task given to them."""

    __tablename__ = "notices"
    __table_args__ = (Index("ix_notices_user_created", "user_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid7)
    clinic_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("clinics.id"))
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(300))
    # Where it leads in the clinic app, relative to the clinic, e.g. "calendar?date=2026-11-12"
    href: Mapped[str] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    @property
    def read(self) -> bool:
        return self.read_at is not None
