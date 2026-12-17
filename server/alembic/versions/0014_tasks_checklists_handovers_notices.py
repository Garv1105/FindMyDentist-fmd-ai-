from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# frozen copy of app.models.operations.DEFAULT_CHECKLISTS as it stood for this migration
DEFAULT_CHECKLISTS = {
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


def _fk(table: str, column: str, target: str) -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint([column], [f"{target}.id"],
                                   name=f"fk_{table}_{column}_{target}")


def upgrade() -> None:
    op.create_table(
        "tasks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(10), server_default="task", nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("note", sa.String(500), nullable=True),
        sa.Column("patient_id", sa.Uuid(), nullable=True),
        sa.Column("assignee_id", sa.Uuid(), nullable=True),
        sa.Column("due_on", sa.Date(), nullable=True),
        sa.Column("from_ai", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("done_by", sa.Uuid(), nullable=True),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_tasks"),
        _fk("tasks", "clinic_id", "clinics"),
        _fk("tasks", "patient_id", "patients"),
        _fk("tasks", "assignee_id", "users"),
        _fk("tasks", "done_by", "users"),
        _fk("tasks", "created_by", "users"),
        sa.CheckConstraint("kind in ('task', 'follow_up')", name="ck_tasks_kind"),
        sa.CheckConstraint("(kind = 'follow_up') = (patient_id is not null)",
                           name="ck_tasks_follow_up_patient"),
        sa.CheckConstraint("(done_at is null) = (done_by is null)", name="ck_tasks_done"),
    )
    # the open-task list is what every screen asks for
    op.create_index("ix_tasks_clinic_open", "tasks", ["clinic_id", "due_on"],
                    postgresql_where=sa.text("done_at is null"))

    op.create_table(
        "checklist_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("list", sa.String(10), nullable=False),
        sa.Column("label", sa.String(200), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("active", sa.Boolean(), server_default=sa.true(), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name="pk_checklist_items"),
        _fk("checklist_items", "clinic_id", "clinics"),
        sa.UniqueConstraint("clinic_id", "list", "label", name="uq_checklist_items_clinic_id"),
        sa.CheckConstraint("list in ('opening', 'closing')", name="ck_checklist_items_list"),
    )

    # clinics that already exist start with the same default lists a new clinic gets
    rows = ", ".join(
        f"('{name}', '{label.replace(chr(39), chr(39) * 2)}', {n})"
        for name, labels in DEFAULT_CHECKLISTS.items()
        for n, label in enumerate(labels)
    )
    op.execute(
        "insert into checklist_items (id, clinic_id, list, label, position)"
        " select gen_random_uuid(), c.id, v.list, v.label, v.position"
        f" from clinics c cross join (values {rows}) as v(list, label, position)"
    )

    op.create_table(
        "checklist_ticks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("branch_id", sa.Uuid(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("ticked_by", sa.Uuid(), nullable=False),
        sa.Column("ticked_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_checklist_ticks"),
        sa.ForeignKeyConstraint(["item_id"], ["checklist_items.id"],
                                name="fk_checklist_ticks_item_id_checklist_items"),
        _fk("checklist_ticks", "branch_id", "branches"),
        _fk("checklist_ticks", "ticked_by", "users"),
        sa.UniqueConstraint("item_id", "branch_id", "day", name="uq_checklist_ticks_item_id"),
    )

    op.create_table(
        "handovers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("branch_id", sa.Uuid(), nullable=True),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        _created_at(),
        sa.PrimaryKeyConstraint("id", name="pk_handovers"),
        _fk("handovers", "clinic_id", "clinics"),
        _fk("handovers", "branch_id", "branches"),
        _fk("handovers", "author_id", "users"),
    )
    op.create_index("ix_handovers_clinic_created", "handovers", ["clinic_id", "created_at"])
    op.execute(
        "create trigger handovers_append_only before update or delete on handovers"
        " for each row execute function forbid_change()"
    )

    op.create_table(
        "notices",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("clinic_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("text", sa.String(300), nullable=False),
        sa.Column("href", sa.String(300), nullable=False),
        _created_at(),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_notices"),
        _fk("notices", "clinic_id", "clinics"),
        _fk("notices", "user_id", "users"),
    )
    op.create_index("ix_notices_user_created", "notices", ["user_id", "created_at"])


def downgrade() -> None:
    op.drop_table("notices")
    op.drop_table("handovers")
    op.drop_table("checklist_ticks")
    op.drop_table("checklist_items")
    op.drop_table("tasks")
