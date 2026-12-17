import uuid
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ConflictError, ForbiddenError, NotFoundError
from app.models.clinic import ClinicMembership
from app.models.operations import ChecklistItem, ChecklistTick, Handover, Task
from app.models.user import User
from app.repositories.clinic_repository import ClinicRepository
from app.repositories.operations_repository import OperationsRepository
from app.repositories.patient_repository import PatientRepository
from app.repositories.schedule_repository import ScheduleRepository
from app.schemas.operations import (
    ChecklistEntry,
    ChecklistItemCreate,
    ChecklistItemUpdate,
    ChecklistName,
    ChecklistRead,
    HandoverCreate,
    NoticeList,
    NoticeRead,
    TaskCreate,
    TaskUpdate,
)
from app.schemas.patient import Author
from app.services.notices import notify

TASK_TEXT_FIELDS = {"title"}  # can't be cleared


class OperationsService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.ops = OperationsRepository(db)
        self.clinics = ClinicRepository(db)

    async def _today(self, clinic_id: uuid.UUID) -> date:
        clinic = await self.clinics.get(clinic_id)
        if clinic is None:
            raise NotFoundError("Clinic not found")
        return datetime.now(ZoneInfo(clinic.timezone)).date()

    async def _member(self, clinic_id: uuid.UUID, user_id: uuid.UUID) -> None:
        membership = await self.clinics.get_membership(clinic_id, user_id)
        if membership is None or membership.status != "active":
            raise AppError("Pick someone who works at this clinic")

    async def _branch(self, clinic_id: uuid.UUID, branch_id: uuid.UUID) -> None:
        if await ScheduleRepository(self.db).get_branch(clinic_id, branch_id) is None:
            raise NotFoundError("Branch not found")

    # Tasks and follow-ups

    async def get_task(self, clinic_id: uuid.UUID, task_id: uuid.UUID) -> Task:
        task = await self.ops.get_task(clinic_id, task_id)
        if task is None:
            raise NotFoundError("Task not found")
        return task

    async def tasks(
        self,
        membership: ClinicMembership,
        *,
        status: str,
        mine: bool,
        patient_id: uuid.UUID | None,
        limit: int,
    ) -> list[Task]:
        return await self.ops.tasks(
            membership.clinic_id,
            status=status,
            assignee_id=membership.user_id if mine else None,
            patient_id=patient_id,
            limit=limit,
        )

    async def add_task(self, clinic_id: uuid.UUID, user: User, data: TaskCreate) -> Task:
        patients = PatientRepository(self.db)
        if data.patient_id and await patients.get(clinic_id, data.patient_id) is None:
            raise NotFoundError("Patient not found")
        if data.assignee_id:
            await self._member(clinic_id, data.assignee_id)
        task = Task(
            clinic_id=clinic_id,
            kind="follow_up" if data.patient_id else "task",
            created_by=user.id,
            **data.model_dump(),
        )
        await self.ops.add(task)
        if data.assignee_id:
            await notify(self.db, clinic_id, [data.assignee_id], f"New task for you: {task.title}",
                         "tasks", skip=user.id)
        return await self.get_task(clinic_id, task.id)

    async def update_task(
        self, membership: ClinicMembership, task_id: uuid.UUID, user: User, data: TaskUpdate
    ) -> Task:
        task = await self.get_task(membership.clinic_id, task_id)
        changes = data.model_dump(exclude_unset=True)
        # anyone can tick a task off; changing it stays with whoever set it, and the owner
        if changes.keys() - {"done"} and membership.role != "owner" and task.created_by != user.id:
            raise ForbiddenError("Only the person who set this task, or the owner, can change it")
        if "done" in changes:
            done = changes.pop("done")
            if done is not None and done != task.done:
                task.done_at = datetime.now(UTC) if done else None
                task.done_by = user.id if done else None
        if changes.get("assignee_id"):
            await self._member(membership.clinic_id, changes["assignee_id"])
        reassigned = "assignee_id" in changes and changes["assignee_id"] != task.assignee_id
        for field, value in changes.items():
            if value is None and field in TASK_TEXT_FIELDS:
                continue
            setattr(task, field, value)
        await self.db.flush()
        if reassigned and task.assignee_id:
            await notify(self.db, membership.clinic_id, [task.assignee_id],
                         f"New task for you: {task.title}", "tasks", skip=user.id)
        return await self.get_task(membership.clinic_id, task_id)

    # Checklists

    async def checklist_items(self, clinic_id: uuid.UUID) -> list[ChecklistItem]:
        return await self.ops.checklist_items(clinic_id)

    async def add_checklist_item(
        self, clinic_id: uuid.UUID, data: ChecklistItemCreate
    ) -> ChecklistItem:
        item = ChecklistItem(
            clinic_id=clinic_id,
            list=data.list,
            label=data.label,
            position=await self.ops.next_checklist_position(clinic_id, data.list),
        )
        try:
            await self.ops.add(item)
        except IntegrityError:
            raise ConflictError("That's already on the checklist") from None
        await self.db.refresh(item)
        return item

    async def update_checklist_item(
        self, clinic_id: uuid.UUID, item_id: uuid.UUID, data: ChecklistItemUpdate
    ) -> ChecklistItem:
        item = await self.ops.get_checklist_item(clinic_id, item_id)
        if item is None:
            raise NotFoundError("Checklist item not found")
        for field, value in data.model_dump(exclude_unset=True, exclude_none=True).items():
            setattr(item, field, value)
        try:
            await self.db.flush()
        except IntegrityError:
            raise ConflictError("That's already on the checklist") from None
        await self.db.refresh(item)
        return item

    async def checklist(
        self, clinic_id: uuid.UUID, branch_id: uuid.UUID, name: ChecklistName, day: date
    ) -> ChecklistRead:
        await self._branch(clinic_id, branch_id)
        items = await self.ops.checklist_items(clinic_id, name, active_only=True)
        ticks = await self.ops.ticks((i.id for i in items), branch_id, day)
        entries = [
            ChecklistEntry(
                id=i.id,
                label=i.label,
                ticked=i.id in ticks,
                ticked_by=Author.model_validate(ticks[i.id].by) if i.id in ticks else None,
                ticked_at=ticks[i.id].ticked_at if i.id in ticks else None,
            )
            for i in items
        ]
        return ChecklistRead(
            list=name,
            day=day,
            branch_id=branch_id,
            items=entries,
            complete=bool(entries) and all(e.ticked for e in entries),
        )

    async def tick(
        self,
        clinic_id: uuid.UUID,
        branch_id: uuid.UUID,
        name: ChecklistName,
        day: date,
        item_id: uuid.UUID,
        user: User,
        ticked: bool,
    ) -> ChecklistRead:
        await self._branch(clinic_id, branch_id)
        today = await self._today(clinic_id)
        # today's list, or yesterday's closing finished after midnight; older days stay as recorded
        if day not in (today, today - timedelta(days=1)):
            raise AppError("Only today's and yesterday's checklists can be ticked")
        item = await self.ops.get_checklist_item(clinic_id, item_id)
        if item is None or item.list != name or not item.active:
            raise NotFoundError("Checklist item not found")
        tick = await self.ops.get_tick(item_id, branch_id, day)
        if ticked and tick is None:
            try:
                await self.ops.add(
                    ChecklistTick(item_id=item_id, branch_id=branch_id, day=day, ticked_by=user.id)
                )
            except IntegrityError:
                pass  # ticked by someone else at the same moment: it's ticked either way
        elif not ticked and tick is not None:
            await self.db.delete(tick)
            await self.db.flush()
        return await self.checklist(clinic_id, branch_id, name, day)

    # Handovers

    async def handovers(
        self, clinic_id: uuid.UUID, branch_id: uuid.UUID | None, limit: int
    ) -> list[Handover]:
        return await self.ops.handovers(clinic_id, branch_id, limit)

    async def add_handover(
        self, clinic_id: uuid.UUID, user: User, data: HandoverCreate
    ) -> Handover:
        if data.branch_id:
            await self._branch(clinic_id, data.branch_id)
        note = Handover(
            clinic_id=clinic_id, branch_id=data.branch_id, author_id=user.id, body=data.body
        )
        await self.ops.add(note)
        await self.db.refresh(note, ["author"])
        return note

    # Notices

    async def notices(self, membership: ClinicMembership, limit: int) -> NoticeList:
        notices = await self.ops.notices(membership.clinic_id, membership.user_id, limit)
        return NoticeList(
            unread=await self.ops.unread_count(membership.clinic_id, membership.user_id),
            notices=[NoticeRead.model_validate(n) for n in notices],
        )

    async def mark_notices_read(self, membership: ClinicMembership) -> None:
        await self.ops.mark_read(membership.clinic_id, membership.user_id, datetime.now(UTC))
