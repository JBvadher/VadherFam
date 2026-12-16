"""Help requests: a member asks for help for a family (medical, a death, studies...), two admins approve it, and
members give straight to the family's own UPI account. The site never holds money; it keeps an open record of
every request, every gift (a donor may hide their name, never the gift) and where the money went.

Nothing is deleted: a mistake is put right with a new entry, so the history stays honest.
"""
from __future__ import annotations

import os
import re
import secrets
from datetime import date

from boto3.dynamodb.conditions import Attr, Key
from botocore.exceptions import ClientError

from . import auth, common, directory

CAUSES = {"medical", "death", "education", "disaster", "other"}
APPROVALS_NEEDED = int(os.environ.get("HELP_APPROVALS", "2"))
UPI = re.compile(r"^[A-Za-z0-9.\-_]{2,256}@[A-Za-z]{2,64}$")
MAX_AMOUNT = 1_00_00_000  # ₹1 crore
# How money reaches a family is not decided yet, so UPI IDs are neither asked for nor shown.
SHOW_UPI = os.environ.get("HELP_SHOW_UPI", "false") == "true"


def _t():
    return common.app_table()


def _get(hid: str) -> dict | None:
    return _t().get_item(Key={"pk": "help", "sk": hid}).get("Item") if hid else None


def _save(req: dict) -> bool:
    """Write the request only if nobody else changed it since we read it (two admins at once)."""
    ver = int(req.get("ver", 0))
    cond = Attr("ver").not_exists() if ver == 0 else Attr("ver").eq(ver)
    try:
        _t().put_item(Item={**req, "ver": ver + 1}, ConditionExpression=cond)
        return True
    except ClientError as e:
        if e.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
            return False
        raise


BUSY = {"error": "Another admin changed this request just now. Please refresh and try again."}


def _admins() -> list[dict]:
    supers = auth.admin_phones()
    items, kwargs = [], {"FilterExpression": Attr("sk").eq("member")}
    while True:
        page = _t().scan(**kwargs)
        items += [m for m in page.get("Items", []) if m.get("role") in common.ADMIN_ROLES or m.get("phone") in supers]
        if "LastEvaluatedKey" not in page:
            return items
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def _reviewers_short(req: dict) -> int:
    """How many more approvals are needed than there are admins allowed to give them."""
    if req.get("status") != "pending":
        return 0
    needed = APPROVALS_NEEDED - len(req.get("approvals", []))
    able = sum(1 for a in _admins() if _review_problem(req, a) is None)
    return max(0, needed - able)


def _rows(pk: str) -> list[dict]:
    items, kwargs = [], {"KeyConditionExpression": Key("pk").eq(pk)}
    while True:
        res = _t().query(**kwargs)
        items += res.get("Items", [])
        if "LastEvaluatedKey" not in res:
            return items
        kwargs["ExclusiveStartKey"] = res["LastEvaluatedKey"]


def _amount(v) -> int:
    try:
        n = int(str(v).replace(",", "").strip())
    except ValueError:
        raise ValueError("Enter the amount in rupees, e.g. 25000.")
    if not 1 <= n <= MAX_AMOUNT:
        raise ValueError("That amount looks wrong.")
    return n


def _names() -> dict:
    d = directory.load()
    out = {}
    items, kwargs = [], {"FilterExpression": "sk = :m", "ExpressionAttributeValues": {":m": "member"}}
    while True:
        page = _t().scan(**kwargs)
        items += page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    for m in items:
        p = d["people"].get(m.get("person_id") or "")
        out[m["phone"]] = (p or {}).get("full_name") or m.get("claimed_name") or "A member"
    return out


def _can_see(req: dict, viewer: dict) -> bool:
    return req.get("status") in ("approved", "closed") or common.is_admin(viewer) or req.get("raised_by") == viewer["phone"]


def _manages(req: dict, viewer: dict) -> bool:
    """Admins, and the member who raised it (for the beneficiary), confirm gifts and record spending."""
    return common.is_admin(viewer) or req.get("raised_by") == viewer["phone"]


def _summary(req: dict, gifts: list[dict]) -> dict:
    live = [g for g in gifts if not g.get("reversed")]
    return {
        "id": req["sk"], "title": req.get("title"), "cause": req.get("cause"), "status": req.get("status"),
        "amount_needed": int(req.get("amount_needed", 0)), "deadline": req.get("deadline"),
        "beneficiary_name": req.get("beneficiary_name"), "beneficiary_person_id": req.get("beneficiary_person_id"),
        "created_at": req.get("created_at"), "approved_at": req.get("approved_at"), "closed_at": req.get("closed_at"),
        "given": sum(int(g["amount"]) for g in live),
        "confirmed": sum(int(g["amount"]) for g in live if g.get("confirmed")),
        "gifts": len(live),
    }


def _all_requests() -> list[dict]:
    return sorted(_rows("help"), key=lambda r: r.get("created_at", ""), reverse=True)


# --- routes for members -------------------------------------------------------------------------------

def route_list(event: dict, member: dict) -> dict:
    out = []
    for req in _all_requests():
        if _can_see(req, member):
            out.append(_summary(req, _rows(f"helpgift#{req['sk']}")))
    return common.response(200, {"requests": out, "approvals_needed": APPROVALS_NEEDED})


def route_one(event: dict, member: dict) -> dict:
    req = _get(common.query_of(event).get("id", ""))
    if not req or not _can_see(req, member):
        return common.response(404, {"error": "Not found."})
    gifts = sorted(_rows(f"helpgift#{req['sk']}"), key=lambda g: g["sk"], reverse=True)
    spends = sorted(_rows(f"helpspend#{req['sk']}"), key=lambda s: s["sk"], reverse=True)
    names = _names()
    admin = common.is_admin(member)
    manages = _manages(req, member)
    out = _summary(req, gifts)
    out.update({
        "story": req.get("story"), "upi_id": req.get("upi_id") if SHOW_UPI and (req.get("status") == "approved" or manages) else None,
        "raised_by_name": names.get(req.get("raised_by", ""), "A member"),
        "approvals": [{"name": names.get(a["phone"], "An admin"), "note": a.get("note"), "at": a.get("at")} for a in req.get("approvals", [])],
        "rejection": ({"name": names.get(req["rejection"].get("phone", ""), "An admin"),
                       "note": req["rejection"].get("note"), "at": req["rejection"].get("at")}
                      if req.get("rejection") else None),
        "reviewers_short": _reviewers_short(req),
        "can_manage": manages, "can_review": admin and req.get("status") == "pending" and _review_problem(req, member) is None,
        "gifts_list": [{
            "id": g["sk"], "at": g.get("at"), "amount": int(g["amount"]),
            "name": ("A member" if g.get("private") and not (admin or g.get("phone") == member["phone"]) else names.get(g.get("phone", ""), "A member")),
            "private": bool(g.get("private")), "confirmed": bool(g.get("confirmed")), "reversed": bool(g.get("reversed")),
            "mine": g.get("phone") == member["phone"],
            "ref": g.get("ref") if manages or g.get("phone") == member["phone"] else None,
        } for g in gifts],
        "spends": [{"at": s.get("at"), "amount": int(s["amount"]), "what": s.get("what"), "by": names.get(s.get("by", ""), "A member")} for s in spends],
        "spent": sum(int(s["amount"]) for s in spends),
    })
    return common.response(200, {"request": out})


def route_raise(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    title = str(data.get("title", "")).strip()[:140]
    story = str(data.get("story", "")).strip()[:3000]
    cause = str(data.get("cause", ""))
    upi = str(data.get("upi_id", "")).strip()
    name = str(data.get("beneficiary_name", "")).strip()[:120]
    pid = str(data.get("beneficiary_person_id") or "")
    deadline = str(data.get("deadline") or "")
    if not title or not story or not name:
        return common.response(400, {"error": "Please fill in the title, who it is for and what happened."})
    if cause not in CAUSES:
        return common.response(400, {"error": "Pick the kind of help."})
    if upi and not UPI.match(upi):
        return common.response(400, {"error": "Enter the family's UPI ID, e.g. name@okaxis."})
    try:
        amount = _amount(data.get("amount_needed"))
        if deadline:
            date.fromisoformat(deadline)
    except ValueError as e:
        return common.response(400, {"error": str(e) if "amount" in str(e).lower() else "The date looks wrong."})
    d = directory.load()
    if pid and pid not in d["people"]:
        return common.response(404, {"error": "Person not found."})
    if common.hit_limit(f"help#raise#{member['phone']}", 3, 86400):
        return common.response(429, {"error": "You have raised several requests today. Please try tomorrow."})
    hid = f"H-{common.now_utc():%Y%m%d}-{secrets.token_hex(3).upper()}"
    req = {"pk": "help", "sk": hid, "title": title, "story": story, "cause": cause, "upi_id": upi,
           "beneficiary_name": name, "beneficiary_person_id": pid, "amount_needed": amount, "deadline": deadline,
           "raised_by": member["phone"], "status": "pending", "approvals": [],
           "created_at": common.now_utc().isoformat()}
    _t().put_item(Item={k: v for k, v in req.items() if v != ""})
    common.audit(member["phone"], "help_raised", hid, amount=amount)
    return common.response(200, {"id": hid})


def route_give(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    req = _get(str(data.get("id", "")))
    if not req or req.get("status") != "approved":
        return common.response(400, {"error": "This request is not open for gifts."})
    try:
        amount = _amount(data.get("amount"))
    except ValueError as e:
        return common.response(400, {"error": str(e)})
    ref = re.sub(r"[^A-Za-z0-9]", "", str(data.get("ref", "")))[:40]
    if common.hit_limit(f"help#give#{member['phone']}", 20, 86400):
        return common.response(429, {"error": "Too many entries today."})
    now = common.now_utc().isoformat()
    _t().put_item(Item={"pk": f"helpgift#{req['sk']}", "sk": f"{now}#{secrets.token_hex(3)}", "phone": member["phone"],
                        "amount": amount, "ref": ref, "private": bool(data.get("private")), "at": now})
    common.audit(member["phone"], "help_gift", req["sk"], amount=amount)
    return common.response(200, {"ok": True})


def _gift(req: dict, gid: str) -> dict | None:
    return _t().get_item(Key={"pk": f"helpgift#{req['sk']}", "sk": gid}).get("Item") if gid else None


def route_confirm(event: dict, member: dict) -> dict:
    """The family (through whoever raised it) or an admin confirms a gift arrived, or marks it as not received."""
    data = common.body_of(event)
    req = _get(str(data.get("id", "")))
    if not req or not _manages(req, member):
        return common.response(403, {"error": "Only an admin or the person who raised this can confirm gifts."})
    g = _gift(req, str(data.get("gift_id", "")))
    if not g:
        return common.response(404, {"error": "Not found."})
    if data.get("not_received"):
        g.update(reversed=True, reversed_by=member["phone"], reversed_at=common.now_utc().isoformat())
    else:
        g.update(confirmed=True, confirmed_by=member["phone"], confirmed_at=common.now_utc().isoformat())
    _t().put_item(Item=g)
    common.audit(member["phone"], "help_gift_not_received" if data.get("not_received") else "help_gift_confirmed", req["sk"])
    return common.response(200, {"ok": True})


def route_spend(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    req = _get(str(data.get("id", "")))
    if not req or req.get("status") not in ("approved", "closed") or not _manages(req, member):
        return common.response(403, {"error": "Only an admin or the person who raised this can record spending."})
    what = str(data.get("what", "")).strip()[:300]
    if not what:
        return common.response(400, {"error": "Say what the money was spent on."})
    try:
        amount = _amount(data.get("amount"))
    except ValueError as e:
        return common.response(400, {"error": str(e)})
    now = common.now_utc().isoformat()
    _t().put_item(Item={"pk": f"helpspend#{req['sk']}", "sk": f"{now}#{secrets.token_hex(3)}", "amount": amount,
                        "what": what, "by": member["phone"], "at": now})
    common.audit(member["phone"], "help_spend", req["sk"], amount=amount)
    return common.response(200, {"ok": True})


# --- routes for admins --------------------------------------------------------------------------------

def _review_problem(req: dict, admin: dict) -> str | None:
    if req.get("raised_by") == admin["phone"]:
        return "You raised this request, so other admins must approve it."
    if any(a["phone"] == admin["phone"] for a in req.get("approvals", [])):
        return "You have already approved this request."
    d = directory.load()
    hh = {(d["people"].get(req.get("beneficiary_person_id") or "") or {}).get("household_id"),
          (auth.get_member(req.get("raised_by", "")) or {}).get("household_id")} - {None, ""}
    if admin.get("household_id") and admin["household_id"] in hh:
        return "This request is for your own family, so other admins must approve it."
    return None


def route_review(event: dict, admin: dict) -> dict:
    data = common.body_of(event)
    req = _get(str(data.get("id", "")))
    if not req or req.get("status") != "pending":
        return common.response(400, {"error": "This request is not waiting for approval."})
    why = _review_problem(req, admin)
    if why:
        return common.response(403, {"error": why})
    note = str(data.get("note", "")).strip()[:500]
    now = common.now_utc().isoformat()
    if data.get("decision") == "reject":
        if not note:
            return common.response(400, {"error": "Please give the reason, so the member knows."})
        req.update(status="rejected", rejection={"phone": admin["phone"], "note": note, "at": now})
    elif data.get("decision") == "approve":
        if not note:
            return common.response(400, {"error": "Please note what you checked (e.g. called the family, saw the hospital estimate)."})
        req.setdefault("approvals", []).append({"phone": admin["phone"], "note": note, "at": now})
        if len(req["approvals"]) >= APPROVALS_NEEDED:
            req.update(status="approved", approved_at=now)
    else:
        return common.response(400, {"error": "Bad request."})
    if not _save(req):
        return common.response(409, BUSY)
    common.audit(admin["phone"], f"help_{data.get('decision')}", req["sk"])
    return common.response(200, {"status": req["status"], "approvals": len(req.get("approvals", []))})


def route_close(event: dict, admin: dict) -> dict:
    req = _get(str(common.body_of(event).get("id", "")))
    if not req or req.get("status") != "approved":
        return common.response(400, {"error": "Only an open request can be closed."})
    req.update(status="closed", closed_at=common.now_utc().isoformat(), closed_by=admin["phone"])
    if not _save(req):
        return common.response(409, BUSY)
    common.audit(admin["phone"], "help_closed", req["sk"])
    return common.response(200, {"ok": True})
