from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PERMISSIONS = (
    "read", "draft_messages", "send_messages", "draft_content", "book", "billing", "clinical"
)


def upgrade() -> None:
    # what FMD Main shows on a dentist's page; hidden until the dentist turns it on
    for column in (
        sa.Column("display_name", sa.String(200), nullable=True),
        sa.Column("bio", sa.String(600), nullable=True),
        sa.Column("languages", postgresql.ARRAY(sa.String(40)), server_default=sa.text("'{}'"),
                  nullable=False),
        sa.Column("experience_years", sa.SmallInteger(), nullable=True),
        sa.Column("consultation_fee_paise", sa.BigInteger(), nullable=True),
        sa.Column("timings", sa.String(200), nullable=True),
        sa.Column("services", postgresql.ARRAY(sa.String(100)), server_default=sa.text("'{}'"),
                  nullable=False),
        sa.Column("visible_on_fmd", sa.Boolean(), server_default=sa.false(), nullable=False),
    ):
        op.add_column("dentist_profiles", column)
    op.create_check_constraint(op.f("ck_dentist_profiles_experience"), "dentist_profiles",
                               "experience_years between 0 and 70")
    op.create_check_constraint(op.f("ck_dentist_profiles_fee"), "dentist_profiles",
                               "consultation_fee_paise >= 0")

    op.add_column("branches", sa.Column("address", sa.String(500), nullable=True))

    op.create_table(
        "ai_permissions",
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("permission", sa.String(30), nullable=False),
        sa.Column("allowed", sa.Boolean(), nullable=False),
        sa.Column("changed_by", sa.Uuid(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
        sa.PrimaryKeyConstraint("clinic_id", "permission", name="pk_ai_permissions"),
        sa.ForeignKeyConstraint(["clinic_id"], ["clinics.id"],
                                name="fk_ai_permissions_clinic_id_clinics"),
        sa.ForeignKeyConstraint(["changed_by"], ["users.id"],
                                name="fk_ai_permissions_changed_by_users"),
        sa.CheckConstraint(
            "permission in (" + ", ".join(f"'{p}'" for p in PERMISSIONS) + ")",
            name="ck_ai_permissions_permission",
        ),
        # the AI never sends a message or gives clinical advice on its own, whatever is stored
        sa.CheckConstraint("not (allowed and permission in ('send_messages', 'clinical'))",
                           name="ck_ai_permissions_locked"),
    )


def downgrade() -> None:
    op.drop_table("ai_permissions")
    op.drop_column("branches", "address")
    op.drop_constraint(op.f("ck_dentist_profiles_fee"), "dentist_profiles")
    op.drop_constraint(op.f("ck_dentist_profiles_experience"), "dentist_profiles")
    for name in ("visible_on_fmd", "services", "timings", "consultation_fee_paise",
                 "experience_years", "languages", "bio", "display_name"):
        op.drop_column("dentist_profiles", name)
