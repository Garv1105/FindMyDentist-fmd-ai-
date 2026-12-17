import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.db.session import engine

from .helpers import signed_in
from .test_patients import join
from .test_schedule import set_up

PUBLIC = {"display_name": "Dr. Karthik Iyer", "bio": "Gums and the teeth around them.",
          "languages": ["English", "Kannada"], "experience_years": 9,
          "consultation_fee_paise": 500_00, "services": ["Deep cleaning", "Check-up"]}


async def verify(user_id: str) -> None:
    async with engine.begin() as conn:
        await conn.execute(
            text("update dentist_profiles set verification_status = 'verified' where user_id = :u"),
            {"u": user_id},
        )


async def test_public_profile_needs_consent_and_verification():
    async with signed_in(dentist=True, registration_no="KSDC-1") as dentist, signed_in() as anon:
        me = (await dentist.get("/api/v1/auth/me")).json()["id"]
        r = await dentist.patch("/api/v1/me/dentist-profile", json=PUBLIC)
        assert r.status_code == 200, r.text
        assert r.json()["languages"] == ["English", "Kannada"]
        assert r.json()["visible_on_fmd"] is False
        assert (await dentist.get("/api/v1/me/dentist-profile")).json()["bio"] == PUBLIC["bio"]

        page = f"/api/v1/dentists/{me}"
        assert (await anon.get(page)).status_code == 404  # not chosen to be listed
        await dentist.patch("/api/v1/me/dentist-profile", json={"visible_on_fmd": True})
        assert (await anon.get(page)).status_code == 404  # FMD hasn't verified the registration

        await verify(me)
        public = (await anon.get(page)).json()
        assert public["name"] == "Dr. Karthik Iyer" and public["verified"] is True
        assert public["consultation_fee_paise"] == 500_00
        assert not {"phone", "email", "registration_no"} & public.keys()

        # a new registration number is checked again before the page comes back
        r = await dentist.patch("/api/v1/me/dentist-profile", json={"registration_no": "KSDC-2"})
        assert r.json()["verification_status"] == "unverified"
        assert (await anon.get(page)).status_code == 404

    async with signed_in() as nobody:
        r = await nobody.patch("/api/v1/me/dentist-profile", json={"bio": "x"})
        assert r.status_code == 404


async def test_team_shows_chairs_roles_and_verification():
    async with signed_in(email=True) as owner, signed_in(dentist=True) as dentist, \
            signed_in() as desk:
        base, branch_id, _, _ = await set_up(owner)
        clinic_id = base.rsplit("/", 1)[1]
        await join(owner, dentist, clinic_id, "dentist")
        await join(owner, desk, clinic_id, "receptionist")
        dentist_id = (await dentist.get("/api/v1/auth/me")).json()["id"]
        await dentist.patch("/api/v1/me/dentist-profile", json={"display_name": "Dr. Iyer"})
        r = await owner.post(f"{base}/branches/{branch_id}/chairs",
                             json={"name": "Chair 2", "dentist_id": dentist_id})
        assert r.status_code == 201

        team = {m["role"]: m for m in (await desk.get(f"{base}/team")).json()}
        assert team["dentist"]["display_name"] == "Dr. Iyer"
        assert team["dentist"]["verification_status"] == "unverified"
        assert [(c["name"], c["branch_name"]) for c in team["dentist"]["chairs"]] == [
            ("Chair 2", "Main")]
        assert [c["name"] for c in team["owner"]["chairs"]] == ["Chair 1"]
        assert team["receptionist"]["display_name"] is None and team["receptionist"]["chairs"] == []

        url = f"{base}/branches/{branch_id}"
        address = {"address": "12, 100 Feet Road, Indiranagar, Bengaluru 560038"}
        assert (await desk.patch(url, json=address)).status_code == 403
        r = await owner.patch(url, json=address)
        assert r.json()["address"].startswith("12, 100 Feet Road") and r.json()["name"] == "Main"


async def test_ai_permissions_keep_sending_and_clinical_advice_locked():
    async with signed_in(email=True) as owner, signed_in() as desk:
        base, *_ = await set_up(owner)
        await join(owner, desk, base.rsplit("/", 1)[1], "receptionist")
        perms = {p["id"]: p for p in (await desk.get(f"{base}/ai-permissions")).json()}
        assert perms["read"]["allowed"] and not perms["book"]["allowed"]
        assert perms["send_messages"]["locked"] and not perms["send_messages"]["allowed"]

        url = f"{base}/ai-permissions"
        assert (await desk.put(f"{url}/book", json={"allowed": True})).status_code == 403
        r = await owner.put(f"{url}/book", json={"allowed": True})
        assert {p["id"]: p["allowed"] for p in r.json()}["book"] is True
        for locked in ("send_messages", "clinical"):
            assert (await owner.put(f"{url}/{locked}", json={"allowed": True})).status_code == 409
        assert (await owner.put(f"{url}/teleport", json={"allowed": True})).status_code == 422

        clinic_id = base.rsplit("/", 1)[1]
        owner_id = (await owner.get("/api/v1/auth/me")).json()["id"]
        with pytest.raises(IntegrityError):
            async with engine.begin() as conn:
                await conn.execute(
                    text("insert into ai_permissions (clinic_id, permission, allowed, changed_by)"
                         " values (:c, 'send_messages', true, :u)"),
                    {"c": clinic_id, "u": owner_id},
                )
