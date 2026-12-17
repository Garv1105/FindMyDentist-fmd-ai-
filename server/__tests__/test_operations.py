from datetime import datetime, timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.db.session import engine

from .helpers import signed_in
from .test_patients import join
from .test_schedule import IST, booking, next_weekday, set_up


async def test_tasks_follow_ups_and_who_may_change_them():
    async with signed_in(email=True) as owner, signed_in() as desk:
        base, _, _, arjun = await set_up(owner)
        await join(owner, desk, base.rsplit("/", 1)[1], "receptionist")
        desk_id = (await desk.get("/api/v1/auth/me")).json()["id"]
        tomorrow = (datetime.now(IST).date() + timedelta(days=1)).isoformat()

        r = await owner.post(f"{base}/tasks", json={
            "title": "Order gloves (medium)", "assignee_id": desk_id, "due_on": tomorrow})
        assert r.status_code == 201, r.text
        gloves = r.json()
        assert gloves["kind"] == "task" and gloves["assignee"]["id"] == desk_id
        r = await owner.post(f"{base}/tasks", json={
            "title": "Call about crown fitting", "patient_id": arjun["id"], "from_ai": True})
        call = r.json()
        assert call["kind"] == "follow_up" and call["patient"]["pid"] == "FMD-00001"

        stranger = await owner.post(f"{base}/tasks", json={
            "title": "x", "assignee_id": "00000000-0000-7000-8000-000000000000"})
        assert stranger.status_code == 400

        # the front desk can tick work off, but not rewrite a task someone else set
        url = f"{base}/tasks/{gloves['id']}"
        assert (await desk.patch(url, json={"title": "Order nothing"})).status_code == 403
        r = await desk.patch(url, json={"done": True})
        assert r.json()["done"] is True and r.json()["done_at"]
        assert (await owner.patch(url, json={"title": "Order gloves (large)"})).status_code == 200

        listed = lambda r: [t["title"] for t in r.json()]  # noqa: E731
        assert listed(await desk.get(f"{base}/tasks")) == ["Call about crown fitting"]
        assert listed(await desk.get(f"{base}/tasks", params={"status": "done"})) == [
            "Order gloves (large)"]
        assert listed(await desk.get(f"{base}/tasks", params={"status": "all", "mine": True})) == [
            "Order gloves (large)"]

        notices = (await desk.get(f"{base}/notices")).json()
        assert notices["unread"] == 1
        assert notices["notices"][0]["text"] == "New task for you: Order gloves (medium)"


async def test_checklists_tick_per_branch_and_day():
    async with signed_in(email=True) as owner, signed_in() as desk:
        base, branch_id, _, _ = await set_up(owner)
        await join(owner, desk, base.rsplit("/", 1)[1], "receptionist")
        items = (await desk.get(f"{base}/checklist-items")).json()
        assert [i["list"] for i in items].count("opening") == 5
        assert [i["list"] for i in items].count("closing") == 5

        today = datetime.now(IST).date()
        url = f"{base}/branches/{branch_id}/checklists/opening/{today.isoformat()}"
        sheet = (await desk.get(url)).json()
        assert sheet["complete"] is False and not any(i["ticked"] for i in sheet["items"])

        for item in sheet["items"]:
            r = await desk.put(f"{url}/items/{item['id']}", json={"ticked": True})
            assert r.status_code == 200, r.text
        sheet = r.json()
        assert sheet["complete"] is True and sheet["items"][0]["ticked_by"]["full_name"]
        first = sheet["items"][0]["id"]
        sheet = (await desk.put(f"{url}/items/{first}", json={"ticked": False})).json()
        assert sheet["complete"] is False

        for day in (today - timedelta(days=7), today + timedelta(days=1)):
            old = f"{base}/branches/{branch_id}/checklists/opening/{day.isoformat()}"
            r = await desk.put(f"{old}/items/{first}", json={"ticked": True})
            assert r.status_code == 400
        closing = f"{base}/branches/{branch_id}/checklists/closing/{today.isoformat()}"
        r = await desk.put(f"{closing}/items/{first}", json={"ticked": True})
        assert r.status_code == 404

        new = {"list": "opening", "label": "Water lines flushed"}
        assert (await desk.post(f"{base}/checklist-items", json=new)).status_code == 403
        added = (await owner.post(f"{base}/checklist-items", json=new)).json()
        assert added["position"] == 5
        assert (await owner.post(f"{base}/checklist-items", json=new)).status_code == 409
        await owner.patch(f"{base}/checklist-items/{first}", json={"active": False})
        labels = [i["label"] for i in (await desk.get(url)).json()["items"]]
        assert len(labels) == 5 and labels[-1] == "Water lines flushed"


async def test_handovers_are_append_only():
    async with signed_in(email=True) as owner:
        base, branch_id, _, _ = await set_up(owner)
        await owner.post(f"{base}/handovers", json={"body": "Card machine needed a restart."})
        r = await owner.post(f"{base}/handovers",
                             json={"body": "Chair 1 suction is weak.", "branch_id": branch_id})
        assert r.status_code == 201 and r.json()["author"]["full_name"] == "Test User"
        notes = (await owner.get(f"{base}/handovers", params={"branch_id": branch_id})).json()
        assert [n["body"] for n in notes] == ["Chair 1 suction is weak.",
                                             "Card machine needed a restart."]
        with pytest.raises(DBAPIError, match="append-only"):
            async with engine.begin() as conn:
                await conn.execute(text("update handovers set body = 'edited'"))


async def test_online_bookings_notify_the_owner_and_front_desk():
    day = next_weekday()
    async with signed_in(email=True) as owner, signed_in() as desk, signed_in() as dentist:
        base, _, chair_id, arjun = await set_up(owner)
        clinic_id = base.rsplit("/", 1)[1]
        await join(owner, desk, clinic_id, "receptionist")
        await join(owner, dentist, clinic_id, "dentist")
        await desk.post(f"{base}/appointments", json=booking(chair_id, arjun, day, "10:00"))
        assert (await owner.get(f"{base}/notices")).json()["unread"] == 0  # a desk booking: no news

        r = await dentist.post(f"{base}/appointments",
                               json={**booking(chair_id, arjun, day, "11:00"), "via_fmd": True})
        assert r.status_code == 201 and r.json()["status"] == "booked"
        for c in (owner, desk):
            n = (await c.get(f"{base}/notices")).json()
            assert n["unread"] == 1 and n["notices"][0]["text"].startswith(
                "New booking via FMD: Arjun Mehta")
            assert n["notices"][0]["href"] == f"calendar?date={day.isoformat()}"
        assert (await dentist.get(f"{base}/notices")).json()["unread"] == 0

        assert (await owner.post(f"{base}/notices/read")).status_code == 204
        assert (await owner.get(f"{base}/notices")).json()["unread"] == 0
        assert (await desk.get(f"{base}/notices")).json()["unread"] == 1  # each person's own
