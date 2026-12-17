import uuid

from fastapi import APIRouter

from app.api.deps import ClinicMember, ClinicOwner, CurrentUser, DbSession
from app.models.clinic import Branch
from app.models.dentist_profile import DentistProfile
from app.schemas.clinic import BranchRead
from app.schemas.team import (
    AiPermissionId,
    AiPermissionRead,
    AiPermissionSet,
    BranchUpdate,
    DentistProfileFull,
    DentistProfileUpdate,
    DentistPublic,
    TeamMember,
)
from app.services.team_service import TeamService

router = APIRouter(tags=["team"])


@router.patch("/me/dentist-profile", response_model=DentistProfileFull)
async def update_dentist_profile(
    data: DentistProfileUpdate, user: CurrentUser, db: DbSession
) -> DentistProfile:
    """Change any part of your own dentist profile, including what FMD Main shows."""
    return await TeamService(db).update_dentist_profile(user, data)


@router.get("/dentists/{user_id}", response_model=DentistPublic)
async def get_public_dentist(user_id: uuid.UUID, db: DbSession) -> DentistPublic:
    """A dentist's public page: listed only when they chose to be and FMD has verified them."""
    return await TeamService(db).public_dentist(user_id)


@router.get("/clinics/{clinic_id}/team", response_model=list[TeamMember])
async def list_team(membership: ClinicMember, db: DbSession) -> list[TeamMember]:
    return await TeamService(db).team(membership.clinic_id)


@router.patch("/clinics/{clinic_id}/branches/{branch_id}", response_model=BranchRead)
async def update_branch(
    branch_id: uuid.UUID, data: BranchUpdate, owner: ClinicOwner, db: DbSession
) -> Branch:
    return await TeamService(db).update_branch(owner.clinic_id, branch_id, data)


@router.get("/clinics/{clinic_id}/ai-permissions", response_model=list[AiPermissionRead])
async def list_ai_permissions(membership: ClinicMember, db: DbSession) -> list[AiPermissionRead]:
    return await TeamService(db).ai_permissions(membership.clinic_id)


@router.put(
    "/clinics/{clinic_id}/ai-permissions/{permission}", response_model=list[AiPermissionRead]
)
async def set_ai_permission(
    permission: AiPermissionId,
    data: AiPermissionSet,
    owner: ClinicOwner,
    user: CurrentUser,
    db: DbSession,
) -> list[AiPermissionRead]:
    return await TeamService(db).set_ai_permission(owner.clinic_id, permission, data.allowed, user)
