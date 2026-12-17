from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
    ]


def _created_at() -> sa.Column:
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                     nullable=False)


def upgrade() -> None:
    op.add_column("clinics", sa.Column("patient_seq", sa.Integer(), server_default="0",
                                       nullable=False))

    op.create_table(
        "branches",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("area", sa.String(100), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_branches"),
        sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"],
                                name="fk_branches_clinic_id_clinics"),
        sa.UniqueConstraint("clinic_id", "name", name="uq_branches_clinic_id"),
    )

    op.create_table(
        "patients",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("full_name", sa.String(200), nullable=False),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("date_of_birth", sa.Date(), nullable=False),
        sa.Column("gender", sa.String(20), nullable=False),
        sa.Column("guardian_name", sa.String(200), nullable=True),
        sa.Column("email", sa.String(320), nullable=True),
        sa.Column("language", sa.String(50), nullable=True),
        sa.Column("address", sa.String(500), nullable=True),
        sa.Column("referred_by", sa.String(200), nullable=True),
        sa.Column("alerts", postgresql.ARRAY(sa.String(200)), server_default=sa.text("'{}'"),
                  nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_patients"),
        sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"],
                                name="fk_patients_clinic_id_clinics"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"],
                                name="fk_patients_created_by_users"),
        sa.UniqueConstraint("clinic_id", "number", name="uq_patients_clinic_id"),
        sa.CheckConstraint(r"phone ~ '^\+[1-9][0-9]{7,14}$'", name="ck_patients_phone_e164"),
        sa.CheckConstraint("gender in ('female', 'male', 'other', 'undisclosed')",
                           name="ck_patients_gender"),
    )
    op.create_index("ix_patients_clinic_phone", "patients", ["clinic_id", "phone"])

    op.create_table(
        "clinical_notes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("patient_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        _created_at(),
        sa.PrimaryKeyConstraint("id", name="pk_clinical_notes"),
        sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"],
                                name="fk_clinical_notes_clinic_id_clinics"),
        sa.ForeignKeyConstraint(["patient_id"], ["patients.id"],
                                name="fk_clinical_notes_patient_id_patients"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"],
                                name="fk_clinical_notes_author_id_users"),
    )
    op.create_index("ix_clinical_notes_patient", "clinical_notes", ["patient_id", "created_at"])

    op.create_table(
        "note_amendments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("note_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("reason", sa.String(500), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        _created_at(),
        sa.PrimaryKeyConstraint("id", name="pk_note_amendments"),
        sa.ForeignKeyConstraint(["note_id"], ["clinical_notes.id"],
                                name="fk_note_amendments_note_id_clinical_notes"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"],
                                name="fk_note_amendments_author_id_users"),
    )
    op.create_index("ix_note_amendments_note_id", "note_amendments", ["note_id"])

    # Signed clinical records are never edited or removed, whoever holds the database connection.
    op.execute("""
        create function forbid_change() returns trigger language plpgsql as $$
        begin
            raise exception '% rows are append-only', tg_table_name;
        end $$
    """)
    for table in ("clinical_notes", "note_amendments"):
        op.execute(
            f"create trigger {table}_append_only before update or delete on {table}"
            " for each row execute function forbid_change()"
        )


def downgrade() -> None:
    op.drop_table("note_amendments")
    op.drop_table("clinical_notes")
    op.execute("drop function forbid_change()")
    op.drop_table("patients")
    op.drop_table("branches")
    op.drop_column("clinics", "patient_seq")
