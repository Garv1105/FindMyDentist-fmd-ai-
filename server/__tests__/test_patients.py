from datetime import date

import pytest
from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.db.session import engine

from .helpers import new_email, signed_in
from .test_clinic_auth import invite, open_clinic

ARJUN = {"full_name": "Arjun Mehta", "phone": "98450 12345", "date_of_birth": "1992-03-14",
         "gender": "male", "alerts": ["Allergic to penicillin"]}


async def join(owner: AsyncClient, member: AsyncClient, clinic_id: str, role: str) -> None:
    token = await invite(owner, clinic_id, new_email(), role)
    assert (await member.post(f"/api/v1/invitations/{token}/accept")).status_code == 200


async def add_patient(c: AsyncClient, clinic_id: str, **overrides) -> dict:
    r = await c.post(f"/api/v1/clinics/{clinic_id}/patients", json={**ARJUN, **overrides})
    assert r.status_code == 201, r.text
    return r.json()


async def test_branches_are_owner_managed_and_unique():
    async with signed_in(email=True) as owner, signed_in() as desk:
        clinic_id = await open_clinic(owner)
        await join(owner, desk, clinic_id, "receptionist")
        url = f"/api/v1/clinics/{clinic_id}/branches"
        body = {"name": "Indiranagar", "area": "100 Feet Road"}
        assert (await owner.post(url, json=body)).status_code == 201
        assert (await owner.post(url, json=body)).status_code == 409
        assert (await desk.post(url, json={"name": "Koramangala", "area": "5th Block"})
                ).status_code == 403
        assert [b["name"] for b in (await desk.get(url)).json()] == ["Indiranagar"]


async def test_patients_are_numbered_searchable_and_duplicates_flagged():
    async with signed_in(email=True) as owner:
        clinic_id = await open_clinic(owner)
        arjun = await add_patient(owner, clinic_id)
        assert arjun["pid"] == "FMD-00001" and arjun["phone"] == "+919845012345"
        assert arjun["alerts"] == ["Allergic to penicillin"]
        twin = await add_patient(owner, clinic_id, full_name="Arjun K. Mehta")
        await add_patient(owner, clinic_id, full_name="Priya Sharma", phone="9986044120",
                          date_of_birth="1997-07-22", gender="female", alerts=[])
        assert twin["pid"] == "FMD-00002"

        url = f"/api/v1/clinics/{clinic_id}/patients"
        names = lambda r: [p["full_name"] for p in r.json()]  # noqa: E731
        assert names(await owner.get(url, params={"q": "arjun"})) == [
            "Arjun K. Mehta", "Arjun Mehta"]
        assert names(await owner.get(url, params={"q": "FMD-00003"})) == ["Priya Sharma"]
        assert names(await owner.get(url, params={"q": "44120"})) == ["Priya Sharma"]
        assert names(await owner.get(url, params={"q": "100%"})) == []

        dupes = (await owner.get(f"{url}/duplicates")).json()
        assert [(d["first"]["pid"], d["second"]["pid"]) for d in dupes] == [
            ("FMD-00001", "FMD-00002")]


async def test_minors_need_a_guardian():
    async with signed_in(email=True) as owner:
        clinic_id = await open_clinic(owner)
        child = {"date_of_birth": f"{date.today().year - 10}-01-01", "full_name": "Sana Q"}
        url = f"/api/v1/clinics/{clinic_id}/patients"
        assert (await owner.post(url, json={**ARJUN, **child})).status_code == 422
        sana = await add_patient(owner, clinic_id, **child, guardian_name="Farhan Qureshi")
        r = await owner.patch(f"{url}/{sana['id']}", json={"guardian_name": ""})
        assert r.status_code == 400
        r = await owner.patch(f"{url}/{sana['id']}", json={"date_of_birth": "2999-01-01"})
        assert r.status_code == 422


async def test_notes_are_for_clinicians_and_append_only():
    async with signed_in(email=True) as owner, signed_in() as desk, signed_in() as dentist:
        clinic_id = await open_clinic(owner)
        await join(owner, desk, clinic_id, "receptionist")
        await join(owner, dentist, clinic_id, "dentist")
        patient = await add_patient(desk, clinic_id)  # front desk registers patients
        notes = f"/api/v1/clinics/{clinic_id}/patients/{patient['id']}/notes"

        assert (await desk.get(notes)).status_code == 403
        assert (await desk.post(notes, json={"body": "x"})).status_code == 403

        r = await dentist.post(notes, json={"body": "RCT visit 1 on 36. Access opened."})
        assert r.status_code == 201, r.text
        note = r.json()
        assert note["amendments"] == []

        assert (await owner.post(f"{notes}/{note['id']}/amendments",
                                 json={"body": "Tooth 46, not 36."})).status_code == 422
        r = await owner.post(f"{notes}/{note['id']}/amendments",
                             json={"reason": "Wrong tooth number", "body": "Tooth 46, not 36."})
        assert r.status_code == 201
        assert r.json()["body"] == note["body"]
        assert [a["reason"] for a in r.json()["amendments"]] == ["Wrong tooth number"]
        assert len((await dentist.get(notes)).json()) == 1

        for sql in ("update clinical_notes set body = 'edited'", "delete from note_amendments"):
            with pytest.raises(DBAPIError, match="append-only"):
                async with engine.begin() as conn:
                    await conn.execute(text(sql))


async def test_patients_are_invisible_to_other_clinics():
    async with signed_in(email=True) as a, signed_in(email=True) as b:
        mine, theirs = await open_clinic(a), await open_clinic(b)
        patient = await add_patient(a, mine)
        assert (await b.get(f"/api/v1/clinics/{theirs}/patients/{patient['id']}")
                ).status_code == 404
        assert (await b.get(f"/api/v1/clinics/{mine}/patients")).status_code == 404
        assert (await b.get(f"/api/v1/clinics/{theirs}/patients")).json() == []
