from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PAYMENT_MODES = ("UPI", "Cash", "Card", "Bank transfer", "Insurance", "EMI partner")
DISCOUNT_REASONS = (
    "Returning patient", "Family member", "Senior citizen", "Staff", "Dental camp", "Other"
)
DECLINE_REASONS = (
    "Cost", "Wants a second opinion", "Not urgent for them", "Fear or anxiety", "Time off work",
    "Other",
)


def _in(column: str, values: tuple) -> str:
    return f"{column} in (" + ", ".join(f"'{v}'" for v in values) + ")"


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
    ]


def _fk(table: str, column: str, target: str) -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint([column], [f"{target}.id"],
                                   name=f"fk_{table}_{column}_{target}")


def upgrade() -> None:
    op.add_column("clinics", sa.Column("bill_seq", sa.Integer(), server_default="0",
                                       nullable=False))

    op.create_table(
        "treatments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("fee_paise", sa.BigInteger(), nullable=False),
        sa.Column("gst_rate", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("active", sa.Boolean(), server_default=sa.true(), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_treatments"),
        _fk("treatments", "clinic_id", "clinics"),
        sa.UniqueConstraint("clinic_id", "name", name="uq_treatments_clinic_id"),
        sa.CheckConstraint("fee_paise >= 0", name="ck_treatments_fee"),
        sa.CheckConstraint("gst_rate in (0, 5, 12, 18, 28)", name="ck_treatments_gst_rate"),
    )

    op.create_table(
        "treatment_plans",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("patient_id", sa.Uuid(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), server_default="proposed", nullable=False),
        sa.Column("discount_paise", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("discount_note", sa.String(200), nullable=True),
        sa.Column("decline_reason", sa.String(50), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_by", sa.Uuid(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_treatment_plans"),
        _fk("treatment_plans", "clinic_id", "clinics"),
        _fk("treatment_plans", "patient_id", "patients"),
        _fk("treatment_plans", "decided_by", "users"),
        _fk("treatment_plans", "created_by", "users"),
        sa.UniqueConstraint("patient_id", "version", name="uq_treatment_plans_patient_id"),
        sa.CheckConstraint(
            "status in ('proposed', 'accepted', 'declined', 'deferred', 'superseded')",
            name="ck_treatment_plans_status",
        ),
        sa.CheckConstraint(_in("decline_reason", DECLINE_REASONS),
                           name="ck_treatment_plans_decline_reason"),
        sa.CheckConstraint("(status = 'declined') = (decline_reason is not null)",
                           name="ck_treatment_plans_declined"),
        sa.CheckConstraint("discount_paise >= 0", name="ck_treatment_plans_discount"),
    )
    op.create_index("ix_treatment_plans_patient_id", "treatment_plans", ["patient_id"])

    op.create_table(
        "plan_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("plan_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("treatment_id", sa.Uuid(), nullable=False),
        sa.Column("treatment", sa.String(100), nullable=False),
        sa.Column("tooth", sa.String(10), nullable=True),
        sa.Column("qty", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("fee_paise", sa.BigInteger(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_plan_items"),
        sa.ForeignKeyConstraint(["plan_id"], ["treatment_plans.id"],
                                name="fk_plan_items_plan_id_treatment_plans"),
        _fk("plan_items", "treatment_id", "treatments"),
        sa.CheckConstraint("qty between 1 and 32", name="ck_plan_items_qty"),
        sa.CheckConstraint("fee_paise >= 0", name="ck_plan_items_fee"),
    )
    op.create_index("ix_plan_items_plan_id", "plan_items", ["plan_id"])

    op.create_table(
        "bills",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("branch_id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("patient_id", sa.Uuid(), nullable=False),
        sa.Column("appointment_id", sa.Uuid(), nullable=True),
        sa.Column("status", sa.String(10), server_default="paid", nullable=False),
        sa.Column("payment_mode", sa.String(20), nullable=False),
        sa.Column("payment_ref", sa.String(100), nullable=True),
        sa.Column("discount_reason", sa.String(50), nullable=True),
        sa.Column("total_paise", sa.BigInteger(), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("void_reason", sa.String(500), nullable=True),
        sa.Column("voided_by", sa.Uuid(), nullable=True),
        sa.Column("voided_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_bills"),
        _fk("bills", "clinic_id", "clinics"),
        _fk("bills", "branch_id", "branches"),
        _fk("bills", "patient_id", "patients"),
        _fk("bills", "appointment_id", "appointments"),
        _fk("bills", "created_by", "users"),
        _fk("bills", "voided_by", "users"),
        sa.UniqueConstraint("clinic_id", "number", name="uq_bills_clinic_id"),
        sa.CheckConstraint("status in ('paid', 'void')", name="ck_bills_status"),
        sa.CheckConstraint(_in("payment_mode", PAYMENT_MODES), name="ck_bills_payment_mode"),
        sa.CheckConstraint(_in("discount_reason", DISCOUNT_REASONS),
                           name="ck_bills_discount_reason"),
        sa.CheckConstraint("(status = 'void') = (voided_at is not null)", name="ck_bills_voided"),
    )
    op.create_index("ix_bills_clinic_created", "bills", ["clinic_id", "created_at"])
    op.create_index("ix_bills_patient_id", "bills", ["patient_id"])
    # One paid bill per visit; a voided bill frees the visit to be billed again.
    op.create_index("uq_bills_paid_appointment", "bills", ["appointment_id"], unique=True,
                    postgresql_where=sa.text("status = 'paid'"))

    op.create_table(
        "bill_lines",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("bill_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("treatment_id", sa.Uuid(), nullable=False),
        sa.Column("description", sa.String(100), nullable=False),
        sa.Column("qty", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("list_fee_paise", sa.BigInteger(), nullable=False),
        sa.Column("discount_paise", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("gst_rate", sa.SmallInteger(), nullable=False),
        sa.Column("gst_paise", sa.BigInteger(), nullable=False),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_bill_lines"),
        _fk("bill_lines", "bill_id", "bills"),
        _fk("bill_lines", "treatment_id", "treatments"),
        sa.CheckConstraint("qty between 1 and 32", name="ck_bill_lines_qty"),
        sa.CheckConstraint("discount_paise between 0 and list_fee_paise",
                           name="ck_bill_lines_discount"),
        sa.CheckConstraint("amount_paise = list_fee_paise - discount_paise + gst_paise",
                           name="ck_bill_lines_amount"),
    )
    op.create_index("ix_bill_lines_bill_id", "bill_lines", ["bill_id"])
    # What a patient paid never changes after the fact; a mistake is voided and billed again.
    op.execute(
        "create trigger bill_lines_append_only before update or delete on bill_lines"
        " for each row execute function forbid_change()"
    )


def downgrade() -> None:
    op.drop_table("bill_lines")
    op.drop_table("bills")
    op.drop_table("plan_items")
    op.drop_table("treatment_plans")
    op.drop_table("treatments")
    op.drop_column("clinics", "bill_seq")
