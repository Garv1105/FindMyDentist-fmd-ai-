from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

STATUSES = ("booked", "unconfirmed", "confirmed", "checked_in", "completed", "no_show", "cancelled")


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "chairs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("branch_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(50), nullable=False),
        sa.Column("dentist_id", sa.Uuid(), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_chairs"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"],
                                name="fk_chairs_branch_id_branches"),
        sa.ForeignKeyConstraint(["dentist_id"], ["users.id"], name="fk_chairs_dentist_id_users"),
        sa.UniqueConstraint("branch_id", "name", name="uq_chairs_branch_id"),
    )

    op.create_table(
        "appointments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("branch_id", sa.Uuid(), nullable=False),
        sa.Column("chair_id", sa.Uuid(), nullable=False),
        sa.Column("patient_id", sa.Uuid(), nullable=False),
        sa.Column("dentist_id", sa.Uuid(), nullable=True),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("treatment", sa.String(100), nullable=False),
        sa.Column("status", sa.String(20), server_default="booked", nullable=False),
        sa.Column("via_fmd", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("missed_reason", sa.String(200), nullable=True),
        sa.Column("cancelled_by", sa.String(10), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_appointments"),
        sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"],
                                name="fk_appointments_clinic_id_clinics"),
        sa.ForeignKeyConstraint(["branch_id"], ["branches.id"],
                                name="fk_appointments_branch_id_branches"),
        sa.ForeignKeyConstraint(["chair_id"], ["chairs.id"],
                                name="fk_appointments_chair_id_chairs"),
        sa.ForeignKeyConstraint(["patient_id"], ["patients.id"],
                                name="fk_appointments_patient_id_patients"),
        sa.ForeignKeyConstraint(["dentist_id"], ["users.id"],
                                name="fk_appointments_dentist_id_users"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"],
                                name="fk_appointments_created_by_users"),
        sa.CheckConstraint(
            "status in (" + ", ".join(f"'{s}'" for s in STATUSES) + ")",
            name="ck_appointments_status",
        ),
        sa.CheckConstraint("ends_at > starts_at", name="ck_appointments_ends_after_start"),
        sa.CheckConstraint("cancelled_by in ('patient', 'clinic')",
                           name="ck_appointments_cancelled_by"),
        sa.CheckConstraint("(status = 'cancelled') = (cancelled_at is not null)",
                           name="ck_appointments_cancelled_at"),
    )
    op.create_index("ix_appointments_clinic_starts", "appointments", ["clinic_id", "starts_at"])
    op.create_index("ix_appointments_patient", "appointments", ["patient_id", "starts_at"])

    # A chair can't hold two live visits at once, even when two people book the same slot together.
    op.execute("create extension if not exists btree_gist")
    op.execute("""
        alter table appointments add constraint ex_appointments_chair_overlap
        exclude using gist (chair_id with =, tstzrange(starts_at, ends_at) with &&)
        where (status <> 'cancelled')
    """)


def downgrade() -> None:
    op.drop_table("appointments")
    op.drop_table("chairs")
