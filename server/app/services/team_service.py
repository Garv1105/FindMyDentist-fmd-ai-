import uuid

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError
from app.models.clinic import (
    AI_PERMISSIONS,
    LOCKED_AI_PERMISSIONS,
    AiPermission,
    Branch,
    Clinic,
    ClinicMembership,
)
from app.models.dentist_profile import DentistProfile
from app.models.schedule import Chair
from app.models.user import User
from app.repositories.clinic_repository import ClinicRepository
from app.repositories.user_repository import UserRepository
from app.schemas.team import (
    AiPermissionRead,
    BranchUpdate,
    DentistProfileUpdate,
    DentistPublic,
    PracticeAt,
    TeamChair,
    TeamMember,
    TeamPerson,
)

# (label, detail, allowed by default) for what the AI manager may do, worded as in the clinic app
AI_PERMISSION_TEXT: dict[str, tuple[str, str, bool]] = {
    "read": ("Read the schedule, patients and bills",
             "So it can answer questions and prepare lists.", True),
    "draft_messages": ("Draft reminders and recall messages",
                       "Drafts wait in the approval queue.", True),
    "send_messages": ("Send messages without approval",
                      "Always off: a person approves every message before it leaves the clinic.",
                      False),
    "draft_content": ("Draft posts and review replies",
                      "You edit and post them yourself.", True),
    "book": ("Book, move or cancel appointments",
             "Off: it can suggest slots; staff make the booking.", False),
    "billing": ("Prepare the daily payment sheet",
                "Totals only; it never changes a bill.", True),
    "clinical": ("Give clinical advice",
                 "Always off: no diagnosis, no prescriptions.", False),
}
assert AI_PERMISSION_TEXT.keys() == set(AI_PERMISSIONS)

REQUIRED_PROFILE_FIELDS = {"council", "registration_no", "languages", "services", "visible_on_fmd"}


class TeamService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.clinics = ClinicRepository(self.db)

    # The dentist's own profile

    async def update_dentist_profile(
        self, user: User, data: DentistProfileUpdate
    ) -> DentistProfile:
        profile = await UserRepository(self.db).get_dentist_profile(user.id)
        if profile is None:
            raise NotFoundError("Add your dental council registration first")
        changes = {
            k: v
            for k, v in data.model_dump(exclude_unset=True).items()
            if not (v is None and k in REQUIRED_PROFILE_FIELDS)
        }
        new_registration = (
            changes.get("council", profile.council),
            changes.get("registration_no", profile.registration_no),
        )
        if new_registration != (profile.council, profile.registration_no):
            profile.verification_status = "unverified"  # FMD checks the new number again
        for field, value in changes.items():
            setattr(profile, field, value)
        try:
            await self.db.flush()
        except IntegrityError:
            raise ConflictError(
                "This registration number is already linked to another FMD account"
            ) from None
        await self.db.refresh(profile)
        return profile

    async def public_dentist(self, user_id: uuid.UUID) -> DentistPublic:
        """Only dentists who chose to be listed and whose registration FMD has verified."""
        row = (
            await self.db.execute(
                select(DentistProfile, User)
                .join(User, User.id == DentistProfile.user_id)
                .where(
                    DentistProfile.user_id == user_id,
                    DentistProfile.visible_on_fmd,
                    DentistProfile.verification_status == "verified",
                    User.is_active,
                )
            )
        ).first()
        if row is None:
            raise NotFoundError("Dentist not found")
        profile, user = row
        clinics = await self.db.execute(
            select(Clinic)
            .join(ClinicMembership, ClinicMembership.clinic_id == Clinic.id)
            .where(
                ClinicMembership.user_id == user_id,
                ClinicMembership.status == "active",
                ClinicMembership.role.in_(("owner", "dentist")),
                Clinic.status == "active",
            )
            .order_by(Clinic.name)
        )
        return DentistPublic(
            id=user.id,
            name=profile.display_name or user.full_name,
            qualifications=profile.qualifications,
            specialisation=profile.specialisation,
            verified=True,
            bio=profile.bio,
            languages=profile.languages,
            experience_years=profile.experience_years,
            consultation_fee_paise=profile.consultation_fee_paise,
            timings=profile.timings,
            services=profile.services,
            practices_at=[
                PracticeAt(clinic_id=c.id, name=c.name, city=c.city) for c in clinics.scalars()
            ],
        )

    # The clinic's team

    async def team(self, clinic_id: uuid.UUID) -> list[TeamMember]:
        members = await self.clinics.list_members(clinic_id)
        ids = [m.user_id for m in members]
        chairs = await self.db.execute(
            select(Chair, Branch)
            .join(Branch, Branch.id == Chair.branch_id)
            .where(Branch.clinic_id == clinic_id, Chair.dentist_id.in_(ids))
            .order_by(Branch.name, Chair.name)
        )
        by_dentist: dict[uuid.UUID, list[TeamChair]] = {}
        for chair, branch in chairs.tuples():
            by_dentist.setdefault(chair.dentist_id, []).append(
                TeamChair(
                    id=chair.id, name=chair.name, branch_id=branch.id, branch_name=branch.name
                )
            )
        profiles = {
            p.user_id: p
            for p in await self.db.scalars(
                select(DentistProfile).where(DentistProfile.user_id.in_(ids))
            )
        }
        team = []
        for m in members:
            profile = profiles.get(m.user_id)
            team.append(
                TeamMember(
                    user=TeamPerson.model_validate(m.user),
                    role=m.role,
                    status=m.status,
                    chairs=by_dentist.get(m.user_id, []),
                    display_name=(profile.display_name or m.user.full_name) if profile else None,
                    verification_status=profile.verification_status if profile else None,
                )
            )
        return team

    async def update_branch(
        self, clinic_id: uuid.UUID, branch_id: uuid.UUID, data: BranchUpdate
    ) -> Branch:
        branch = await self.db.scalar(
            select(Branch).where(Branch.clinic_id == clinic_id, Branch.id == branch_id)
        )
        if branch is None:
            raise NotFoundError("Branch not found")
        for field, value in data.model_dump(exclude_unset=True).items():
            if value is None and field in ("name", "area"):
                continue
            setattr(branch, field, value)
        try:
            await self.db.flush()
        except IntegrityError:
            raise ConflictError("This clinic already has a branch with that name") from None
        await self.db.refresh(branch)
        return branch

    # What the AI manager may do

    async def ai_permissions(self, clinic_id: uuid.UUID) -> list[AiPermissionRead]:
        stored = {
            p.permission: p.allowed
            for p in await self.db.scalars(
                select(AiPermission).where(AiPermission.clinic_id == clinic_id)
            )
        }
        return [
            AiPermissionRead(
                id=key,
                label=label,
                detail=detail,
                allowed=False if key in LOCKED_AI_PERMISSIONS else stored.get(key, default),
                locked=key in LOCKED_AI_PERMISSIONS,
            )
            for key, (label, detail, default) in AI_PERMISSION_TEXT.items()
        ]

    async def set_ai_permission(
        self, clinic_id: uuid.UUID, permission: str, allowed: bool, user: User
    ) -> list[AiPermissionRead]:
        if permission in LOCKED_AI_PERMISSIONS:
            raise ConflictError("This one is always off and can't be changed")
        row = await self.db.get(AiPermission, (clinic_id, permission))
        if row is None:
            self.db.add(
                AiPermission(
                    clinic_id=clinic_id, permission=permission, allowed=allowed, changed_by=user.id
                )
            )
        else:
            row.allowed = allowed
            row.changed_by = user.id
        await self.db.flush()
        return await self.ai_permissions(clinic_id)

