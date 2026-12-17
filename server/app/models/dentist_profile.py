import uuid

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    SmallInteger,
    String,
    UniqueConstraint,
    Uuid,
    false,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class DentistProfile(TimestampMixin, Base):
    __tablename__ = "dentist_profiles"
    __table_args__ = (
        UniqueConstraint("council", "registration_no"),
        CheckConstraint(
            "verification_status in ('unverified', 'pending', 'verified', 'rejected')",
            name="verification_status",
        ),
        CheckConstraint("experience_years between 0 and 70", name="experience"),
        CheckConstraint("consultation_fee_paise >= 0", name="fee"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"), primary_key=True)
    council: Mapped[str] = mapped_column(String(100))
    registration_no: Mapped[str] = mapped_column(String(50))
    qualifications: Mapped[str | None] = mapped_column(String(200))
    specialisation: Mapped[str | None] = mapped_column(String(100))
    verification_status: Mapped[str] = mapped_column(String(20), server_default="unverified")

    # What FMD Main shows on the dentist's page, hidden until they turn visible_on_fmd on
    display_name: Mapped[str | None] = mapped_column(String(200))
    bio: Mapped[str | None] = mapped_column(String(600))
    languages: Mapped[list[str]] = mapped_column(ARRAY(String(40)), server_default=text("'{}'"))
    experience_years: Mapped[int | None] = mapped_column(SmallInteger)
    consultation_fee_paise: Mapped[int | None] = mapped_column(BigInteger)
    timings: Mapped[str | None] = mapped_column(String(200))
    services: Mapped[list[str]] = mapped_column(ARRAY(String(100)), server_default=text("'{}'"))
    visible_on_fmd: Mapped[bool] = mapped_column(Boolean, server_default=false())
