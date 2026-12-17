import uuid
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Query, status

from app.api.deps import ClinicMember, ClinicOwner, CurrentUser, DbSession
from app.models.operations import ChecklistItem, Handover, Task
from app.schemas.operations import (
    ChecklistItemCreate,
    ChecklistItemRead,
    ChecklistItemUpdate,
    ChecklistName,
    ChecklistRead,
    HandoverCreate,
    HandoverRead,
    NoticeList,
    TaskCreate,
    TaskRead,
    TaskUpdate,
    Tick,
)
from app.services.operations_service import OperationsService

router = APIRouter(prefix="/clinics/{clinic_id}", tags=["operations"])


# Tasks and follow-ups


@router.get("/tasks", response_model=list[TaskRead])
async def list_tasks(
    membership: ClinicMember,
    db: DbSession,
    status_: Annotated[Literal["open", "done", "all"], Query(alias="status")] = "open",
    mine: bool = False,
    patient_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
) -> list[Task]:
    """Open tasks by due date, earliest first. `mine` keeps only the ones given to you."""
    return await OperationsService(db).tasks(
        membership, status=status_, mine=mine, patient_id=patient_id, limit=limit
    )


@router.post("/tasks", response_model=TaskRead, status_code=status.HTTP_201_CREATED)
async def add_task(
    data: TaskCreate, membership: ClinicMember, user: CurrentUser, db: DbSession
) -> Task:
    return await OperationsService(db).add_task(membership.clinic_id, user, data)


@router.patch("/tasks/{task_id}", response_model=TaskRead)
async def update_task(
    task_id: uuid.UUID, data: TaskUpdate, membership: ClinicMember, user: CurrentUser, db: DbSession
) -> Task:
    return await OperationsService(db).update_task(membership, task_id, user, data)


# Opening and closing checklists


@router.get("/checklist-items", response_model=list[ChecklistItemRead])
async def list_checklist_items(membership: ClinicMember, db: DbSession) -> list[ChecklistItem]:
    return await OperationsService(db).checklist_items(membership.clinic_id)


@router.post(
    "/checklist-items", response_model=ChecklistItemRead, status_code=status.HTTP_201_CREATED
)
async def add_checklist_item(
    data: ChecklistItemCreate, owner: ClinicOwner, db: DbSession
) -> ChecklistItem:
    return await OperationsService(db).add_checklist_item(owner.clinic_id, data)


@router.patch("/checklist-items/{item_id}", response_model=ChecklistItemRead)
async def update_checklist_item(
    item_id: uuid.UUID, data: ChecklistItemUpdate, owner: ClinicOwner, db: DbSession
) -> ChecklistItem:
    return await OperationsService(db).update_checklist_item(owner.clinic_id, item_id, data)


@router.get("/branches/{branch_id}/checklists/{name}/{day}", response_model=ChecklistRead)
async def get_checklist(
    branch_id: uuid.UUID, name: ChecklistName, day: date, membership: ClinicMember, db: DbSession
) -> ChecklistRead:
    return await OperationsService(db).checklist(membership.clinic_id, branch_id, name, day)


@router.put(
    "/branches/{branch_id}/checklists/{name}/{day}/items/{item_id}", response_model=ChecklistRead
)
async def tick_checklist_item(
    branch_id: uuid.UUID,
    name: ChecklistName,
    day: date,
    item_id: uuid.UUID,
    data: Tick,
    membership: ClinicMember,
    user: CurrentUser,
    db: DbSession,
) -> ChecklistRead:
    return await OperationsService(db).tick(
        membership.clinic_id, branch_id, name, day, item_id, user, data.ticked
    )


# Shift handovers


@router.get("/handovers", response_model=list[HandoverRead])
async def list_handovers(
    membership: ClinicMember,
    db: DbSession,
    branch_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> list[Handover]:
    return await OperationsService(db).handovers(membership.clinic_id, branch_id, limit)


@router.post("/handovers", response_model=HandoverRead, status_code=status.HTTP_201_CREATED)
async def add_handover(
    data: HandoverCreate, membership: ClinicMember, user: CurrentUser, db: DbSession
) -> Handover:
    return await OperationsService(db).add_handover(membership.clinic_id, user, data)


# Notices (each person's own)


@router.get("/notices", response_model=NoticeList)
async def list_notices(
    membership: ClinicMember,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
) -> NoticeList:
    return await OperationsService(db).notices(membership, limit)


@router.post("/notices/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_notices_read(membership: ClinicMember, db: DbSession) -> None:
    await OperationsService(db).mark_notices_read(membership)
