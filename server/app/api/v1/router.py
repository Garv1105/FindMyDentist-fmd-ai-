from fastapi import APIRouter

from app.api.v1.endpoints import (
    account,
    auth,
    billing,
    clinics,
    health,
    invitations,
    operations,
    patients,
    profile,
    schedule,
    team,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(profile.router)
api_router.include_router(account.router)
api_router.include_router(clinics.router)
api_router.include_router(invitations.router)
api_router.include_router(patients.router)
api_router.include_router(schedule.router)
api_router.include_router(billing.router)
api_router.include_router(operations.router)
api_router.include_router(team.router)
