from datetime import datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.exceptions import AppError
from app.db.session import engine
from app.services.billing_service import price_line

from .helpers import signed_in
from .test_patients import add_patient, join
from .test_schedule import IST, booking, next_weekday, set_up

SCALING = {"name": "Scaling & polishing", "category": "Preventive", "fee_paise": 1800_00}
WHITENING = {"name": "Whitening", "category": "Cosmetic", "fee_paise": 8000_00, "gst_rate": 18}


def test_discount_comes_off_before_gst_and_gst_rounds_half_up():
    assert price_line(8000_00, 1, 500_00, 18) == (8000_00, 1350_00, 8850_00)
    assert price_line(999, 1, 0, 18) == (999, 180, 1179)  # 179.82 paise -> 180
    assert price_line(2500_00, 2, 0, 0) == (5000_00, 0, 5000_00)
    with pytest.raises(AppError):
        price_line(500_00, 1, 600_00, 0)


async def price_list(owner: AsyncClient, base: str) -> tuple[str, str]:
    ids = []
    for body in (SCALING, WHITENING):
        r = await owner.post(f"{base}/treatments", json=body)
        assert r.status_code == 201, r.text
        ids.append(r.json()["id"])
    return ids[0], ids[1]


async def test_price_list_is_owner_managed():
    async with signed_in(email=True) as owner, signed_in() as desk:
        base, *_ = await set_up(owner)
        await join(owner, desk, base.rsplit("/", 1)[1], "receptionist")
        await price_list(owner, base)
        assert (await owner.post(f"{base}/treatments", json=SCALING)).status_code == 409
        assert (await owner.post(f"{base}/treatments",
                                 json={**SCALING, "name": "X", "gst_rate": 7})).status_code == 422
        assert (await desk.post(f"{base}/treatments", json={**SCALING, "name": "Y"})
                ).status_code == 403
        assert [t["name"] for t in (await desk.get(f"{base}/treatments")).json()] == [
            "Whitening", "Scaling & polishing"]


async def test_bills_discounts_gst_voids_and_the_day_sheet():
    async with signed_in(email=True) as owner, signed_in() as desk:
        base, branch_id, _, arjun = await set_up(owner)
        await join(owner, desk, base.rsplit("/", 1)[1], "receptionist")
        scaling, whitening = await price_list(owner, base)
        bill = {"patient_id": arjun["id"], "branch_id": branch_id, "payment_mode": "UPI",
                "lines": [{"treatment_id": scaling},
                          {"treatment_id": whitening, "discount_paise": 500_00}]}

        assert (await desk.post(f"{base}/bills", json=bill)).status_code == 422  # no reason
        r = await desk.post(f"{base}/bills", json={
            **bill, "lines": [{"treatment_id": scaling, "fee_paise": 1_00}]})
        assert r.status_code == 403  # only the owner charges off the price list

        r = await desk.post(f"{base}/bills", json={**bill, "discount_reason": "Family member"})
        assert r.status_code == 201, r.text
        first = r.json()
        assert first["bill_no"] == "B-000001" and first["status"] == "paid"
        assert first["total_paise"] == 1800_00 + 8850_00
        assert first["gst_paise"] == 1350_00 and first["discount_paise"] == 500_00

        second = (await desk.post(f"{base}/bills", json={
            "patient_id": arjun["id"], "branch_id": branch_id, "payment_mode": "Cash",
            "lines": [{"treatment_id": scaling}]})).json()
        assert second["bill_no"] == "B-000002"

        void = f"{base}/bills/{second['id']}/void"
        assert (await desk.post(void, json={"reason": "Entered twice"})).status_code == 403
        r = await owner.post(void, json={"reason": "Entered twice"})
        assert r.json()["status"] == "void" and r.json()["void_reason"] == "Entered twice"
        assert (await owner.post(void, json={"reason": "again"})).status_code == 409

        today = datetime.now(IST).date().isoformat()
        sheet = (await desk.get(f"{base}/bills/day-sheet", params={"date": today})).json()
        assert sheet["total_paise"] == first["total_paise"] and sheet["count"] == 1
        assert sheet["by_mode"]["UPI"] == {"total_paise": first["total_paise"], "count": 1}
        assert sheet["by_mode"]["Cash"] == {"total_paise": 0, "count": 0}
        assert sheet["voided"] == 1
        assert [(d["bill_no"], d["reason"]) for d in sheet["discounts"]] == [
            ("B-000001", "Family member")]
        listed = (await owner.get(f"{base}/bills", params={"from": today})).json()
        assert [b["bill_no"] for b in listed] == ["B-000001", "B-000002"]

        with pytest.raises(DBAPIError, match="append-only"):
            async with engine.begin() as conn:
                await conn.execute(text("update bill_lines set amount_paise = 0"))


async def test_a_completed_visit_is_billed_once():
    day = next_weekday()
    async with signed_in(email=True) as owner:
        base, branch_id, chair_id, arjun = await set_up(owner)
        scaling, _ = await price_list(owner, base)
        visit = (await owner.post(f"{base}/appointments",
                                  json=booking(chair_id, arjun, day, "10:00"))).json()
        bill = {"patient_id": arjun["id"], "branch_id": branch_id, "payment_mode": "Card",
                "appointment_id": visit["id"], "lines": [{"treatment_id": scaling}]}

        assert (await owner.post(f"{base}/bills", json=bill)).status_code == 400  # not done yet
        for action in ("check_in", "complete"):
            await owner.post(f"{base}/appointments/{visit['id']}/status", json={"action": action})
        first = await owner.post(f"{base}/bills", json=bill)
        assert first.status_code == 201
        assert (await owner.post(f"{base}/bills", json=bill)).status_code == 409
        await owner.post(f"{base}/bills/{first.json()['id']}/void", json={"reason": "Wrong mode"})
        assert (await owner.post(f"{base}/bills", json=bill)).status_code == 201

        other = await add_patient(owner, base.rsplit("/", 1)[1], full_name="Priya Sharma",
                                  phone="9986044120")
        r = await owner.post(f"{base}/bills", json={**bill, "patient_id": other["id"]})
        assert r.status_code == 404


async def test_plans_are_versioned_and_decisions_recorded():
    async with signed_in(email=True) as owner, signed_in() as desk:
        base, _, _, arjun = await set_up(owner)
        await join(owner, desk, base.rsplit("/", 1)[1], "receptionist")
        scaling, whitening = await price_list(owner, base)
        plans = f"{base}/patients/{arjun['id']}/plans"
        body = {"items": [{"treatment_id": scaling},
                          {"treatment_id": whitening, "tooth": "11", "qty": 2}],
                "discount_paise": 1000_00, "discount_note": "Returning patient"}

        assert (await desk.post(plans, json=body)).status_code == 403
        assert (await owner.post(plans, json={**body, "discount_note": None})).status_code == 422
        r = await owner.post(plans, json=body)
        assert r.status_code == 201, r.text
        v1 = r.json()
        assert v1["version"] == 1 and v1["status"] == "proposed"
        assert v1["total_paise"] == 1800_00 + 2 * 8000_00 - 1000_00

        v2 = (await owner.post(plans, json={"items": [{"treatment_id": scaling}]})).json()
        assert v2["version"] == 2
        assert [(p["version"], p["status"]) for p in (await desk.get(plans)).json()] == [
            (2, "proposed"), (1, "superseded")]

        decide = f"{plans}/{v2['id']}/decision"
        assert (await desk.post(decide, json={"decision": "decline"})).status_code == 422
        assert (await desk.post(decide, json={"decision": "defer"})).json()["status"] == "deferred"
        r = await desk.post(decide, json={"decision": "decline", "reason": "Cost"})
        assert r.json()["status"] == "declined" and r.json()["decline_reason"] == "Cost"
        assert (await desk.post(decide, json={"decision": "accept"})).status_code == 409
        decide_v1 = f"{plans}/{v1['id']}/decision"
        assert (await desk.post(decide_v1, json={"decision": "accept"})).status_code == 409
