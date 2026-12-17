import asyncio
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from httpx import AsyncClient

from app.services.schedule_service import booking_problem, open_windows

from .helpers import signed_in
from .test_clinic_auth import open_clinic
from .test_patients import add_patient, join

IST = ZoneInfo("Asia/Kolkata")
MONDAY = date(2030, 1, 7)


def at(day: date, hhmm: str) -> datetime:
    return datetime.combine(day, datetime.strptime(hhmm, "%H:%M").time(), IST)


def problem(day: date, hhmm: str, minutes: int) -> str | None:
    start = at(day, hhmm)
    return booking_problem(start, start + timedelta(minutes=minutes), at(MONDAY, "08:00"))


def test_opening_hours_rules():
    assert open_windows(MONDAY + timedelta(days=6)) == []
    assert len(open_windows(MONDAY + timedelta(days=5))) == 1
    assert problem(MONDAY, "10:00", 30) is None
    assert problem(MONDAY, "12:30", 30) is None  # ends exactly at lunch
    assert problem(MONDAY, "12:45", 30) == "Overlaps the lunch break (13:00–14:00)."
    assert problem(MONDAY, "08:45", 30) == "Outside opening hours (09:00–19:00)."
    assert problem(MONDAY, "18:45", 30) == "Outside opening hours (09:00–19:00)."
    assert problem(MONDAY + timedelta(days=5), "12:30", 45) == "Saturdays close at 13:00."
    assert problem(MONDAY + timedelta(days=6), "10:00", 30) == "The clinic is closed on Sundays."
    assert problem(MONDAY - timedelta(days=1), "10:00", 30) == "The clinic is closed on Sundays."
    assert problem(MONDAY - timedelta(days=2), "10:00", 30) == "That time has already passed."


def next_weekday() -> date:
    day = datetime.now(IST).date() + timedelta(days=1)
    while day.weekday() >= 5:
        day += timedelta(days=1)
    return day


async def set_up(owner: AsyncClient) -> tuple[str, str, str, dict]:
    clinic_id = await open_clinic(owner)
    base = f"/api/v1/clinics/{clinic_id}"
    branch = (await owner.post(f"{base}/branches", json={"name": "Main", "area": "MG Road"})).json()
    me = (await owner.get("/api/v1/auth/me")).json()
    r = await owner.post(f"{base}/branches/{branch['id']}/chairs",
                         json={"name": "Chair 1", "dentist_id": me["id"]})
    assert r.status_code == 201, r.text
    return base, branch["id"], r.json()["id"], await add_patient(owner, clinic_id)


def booking(chair_id: str, patient: dict, day: date, hhmm: str, minutes: int = 30) -> dict:
    return {"patient_id": patient["id"], "chair_id": chair_id,
            "starts_at": at(day, hhmm).isoformat(), "minutes": minutes,
            "treatment": "Scaling & polishing"}


async def test_booking_clashes_and_free_slots():
    day = next_weekday()
    async with signed_in(email=True) as owner:
        base, branch_id, chair_id, arjun = await set_up(owner)
        r = await owner.post(f"{base}/appointments", json=booking(chair_id, arjun, day, "10:00"))
        assert r.status_code == 201, r.text
        visit = r.json()
        assert visit["status"] == "confirmed" and visit["minutes"] == 30
        assert visit["patient"]["pid"] == "FMD-00001" and visit["dentist"] is not None

        r = await owner.post(f"{base}/appointments", json=booking(chair_id, arjun, day, "10:15"))
        assert r.status_code == 409
        assert r.json()["error"]["message"] == "Clashes with Arjun Mehta at 10:00 in Chair 1."
        r = await owner.post(f"{base}/appointments", json=booking(chair_id, arjun, day, "13:30"))
        assert r.status_code == 400

        slots = (await owner.get(f"{base}/branches/{branch_id}/free-slots",
                                 params={"date": day.isoformat()})).json()
        assert [(datetime.fromisoformat(s["starts_at"]).astimezone(IST).strftime("%H:%M"),
                 s["minutes"]) for s in slots] == [("09:00", 60), ("10:30", 150), ("14:00", 300)]

        listed = (await owner.get(f"{base}/appointments", params={"from": day.isoformat()})).json()
        assert [a["id"] for a in listed] == [visit["id"]]


async def test_status_lifecycle_and_cancelled_slots_reopen():
    day = next_weekday()
    async with signed_in(email=True) as owner:
        base, _, chair_id, arjun = await set_up(owner)
        visit = (await owner.post(f"{base}/appointments",
                                  json=booking(chair_id, arjun, day, "11:00"))).json()
        url = f"{base}/appointments/{visit['id']}/status"

        assert (await owner.post(url, json={"action": "no_show"})).status_code == 400
        assert (await owner.post(url, json={"action": "confirm"})).status_code == 409
        assert (await owner.post(url, json={"action": "cancel"})).status_code == 422
        r = await owner.post(url, json={"action": "cancel", "cancelled_by": "patient",
                                        "reason": "Travelling"})
        assert r.json()["status"] == "cancelled" and r.json()["missed_reason"] == "Travelling"

        again = await owner.post(f"{base}/appointments",
                                 json=booking(chair_id, arjun, day, "11:00"))
        assert again.status_code == 201
        url = f"{base}/appointments/{again.json()['id']}/status"
        assert (await owner.post(url, json={"action": "complete"})).status_code == 409
        assert (await owner.post(url, json={"action": "check_in"})).json()["status"] == "checked_in"
        assert (await owner.post(url, json={"action": "complete"})).json()["status"] == "completed"


async def test_simultaneous_bookings_cannot_double_book_a_chair():
    day = next_weekday()
    async with signed_in(email=True) as owner, signed_in() as desk:
        base, _, chair_id, arjun = await set_up(owner)
        await join(owner, desk, base.rsplit("/", 1)[1], "receptionist")
        results = await asyncio.gather(*(
            c.post(f"{base}/appointments", json=booking(chair_id, arjun, day, "15:00", 45))
            for c in (owner, desk)
        ))
        assert sorted(r.status_code for r in results) == [201, 409]


async def test_associate_dentists_see_only_their_own_calendar():
    day = next_weekday()
    async with signed_in(email=True) as owner, signed_in() as dentist:
        base, _, chair_id, arjun = await set_up(owner)
        await join(owner, dentist, base.rsplit("/", 1)[1], "dentist")
        await owner.post(f"{base}/appointments", json=booking(chair_id, arjun, day, "16:00"))
        params = {"from": day.isoformat()}
        assert len((await owner.get(f"{base}/appointments", params=params)).json()) == 1
        assert (await dentist.get(f"{base}/appointments", params=params)).json() == []
