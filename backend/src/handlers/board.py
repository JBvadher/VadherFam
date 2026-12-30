"""Community board: news (condolences, weddings, births, achievements), events with RSVP, members'
businesses, jobs and internships, and scholarships.

Members post; an admin approves before others see it (an admin's own post shows at once). The poster or an
admin can take a post down. Nothing is deleted from the table: a removed post keeps its row for the record.
"""
from __future__ import annotations

import os
import re

from boto3.dynamodb.conditions import Attr, Key
from botocore.exceptions import ClientError

from . import common, directory, matching

KINDS = {
    "news": {"condolence", "wedding", "birth", "achievement", "other"},
    "event": {"meeting", "festival", "sports", "other"},
    "business": {"shop", "service", "manufacturing", "farming", "other"},
    "job": {"job", "internship"},
    "scholarship": {"scholarship", "fee_help", "other"},
}
TEXT = {"title": 140, "body": 3000, "city": 80, "place": 160, "time": 40, "org": 140, "trade": 80, "how_to_apply": 500}
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
URL = re.compile(r"^https://[^\s<>\"']{3,300}$")
RSVP = {"yes", "maybe", "no"}
PER_DAY = 10


def _t():
    return common.app_table()


def _rows(pk: str, newest_first: bool = False) -> list[dict]:
    items, kw = [], {"KeyConditionExpression": Key("pk").eq(pk), "ScanIndexForward": not newest_first}
    while True:
        r = _t().query(**kw)
        items += r.get("Items", [])
        if "LastEvaluatedKey" not in r:
            return items
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def _save(row: dict) -> bool:
    """Write only if nobody changed the post since it was read (two admins at once)."""
    ver = int(row.get("ver", 0))
    cond = Attr("ver").not_exists() if ver == 0 else Attr("ver").eq(ver)
    try:
        _t().put_item(Item={**row, "ver": ver + 1}, ConditionExpression=cond)
        return True
    except ClientError as e:
        if e.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
            return False
        raise


BUSY = {"error": "Someone else changed this post just now. Please refresh."}


def _get(pid: str) -> dict | None:
    return _t().get_item(Key={"pk": "post", "sk": pid}).get("Item") if pid else None


def _poster_name(d: dict, row: dict) -> str:
    return (d["people"].get(row.get("by_pid") or "") or {}).get("full_name") or "A member"


def _out(d: dict, row: dict, member: dict, rsvps: list[dict] | None = None) -> dict:
    out = {k: row.get(k) for k in ("kind", "sub", "title", "body", "city", "place", "time", "date", "org", "trade",
                                   "how_to_apply", "link", "contact", "status", "review_note", "created_at", "owner_pid")}
    out.update(id=row["sk"], by=_poster_name(d, row), mine=row.get("by") == member["phone"],
               can_remove=row.get("by") == member["phone"] or common.is_admin(member))
    if row.get("kind") == "event":
        rs = rsvps if rsvps is not None else _rows(f"rsvp#{row['sk']}")
        out["rsvp"] = {s: sum(int(r.get("people", 1)) for r in rs if r.get("status") == s) for s in RSVP}
        out["my_rsvp"] = next((r.get("status") for r in rs if r["sk"] == member["phone"]), None)
    return out


def route_list(event: dict, member: dict) -> dict:
    qs = common.query_of(event)
    kind = qs.get("kind", "")
    if kind not in KINDS:
        return common.response(400, {"error": "Bad request."})
    d = directory.load()
    admin = common.is_admin(member)
    city = (qs.get("city") or "").strip().lower()
    text = (qs.get("q") or "").strip().lower()
    person = (qs.get("person") or "").strip()
    out = []
    for row in _rows("post", newest_first=True):
        if row.get("kind") != kind or row.get("status") == "removed":
            continue
        if row.get("status") != "approved" and not (admin or row.get("by") == member["phone"]):
            continue
        if city and not matching.match(row.get("city"), city):
            continue
        if person and person not in (row.get("owner_pid"), row.get("source_pid")):
            continue
        out.append(_out(d, row, member))
    if text:
        out = [{**r, "likely": likely} for r, likely in matching.rank(out, lambda r: " ".join(
            str(r.get(k) or "") for k in ("title", "body", "org", "trade", "sub", "city", "by")), text)]
    if kind == "event":  # upcoming soonest first, then past events newest first
        today = common.now_utc().date().isoformat()
        upcoming = sorted((r for r in out if (r.get("date") or "") >= today), key=lambda r: r.get("date") or "")
        past = sorted((r for r in out if (r.get("date") or "") < today), key=lambda r: r.get("date") or "", reverse=True)
        out = upcoming + past
    return common.response(200, {"items": out, "subs": sorted(KINDS[kind])})


def route_post(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    extra = None
    owner = str(data.get("owner_pid") or "")
    if owner:   # a business on someone's own profile: only for yourself or your family
        p = directory.load()["people"].get(owner)
        if not p or not directory.can_edit_person(member, p):
            return common.response(403, {"error": "You can add a business only for yourself or your own family."})
        extra = {"owner_pid": owner}
    return _create(data, member, extra)


def _create(data: dict, member: dict, extra: dict | None = None) -> dict:
    kind, sub = str(data.get("kind", "")), str(data.get("sub", ""))
    if kind not in KINDS or sub not in KINDS[kind]:
        return common.response(400, {"error": "Please choose what kind of post this is."})
    item = {k: str(data.get(k, "")).strip()[:n] for k, n in TEXT.items()}
    if not item["title"]:
        return common.response(400, {"error": "Please give a title."})
    date = str(data.get("date") or "")
    if date and not DATE.match(date):
        return common.response(400, {"error": "Bad date."})
    if kind == "event" and not date:
        return common.response(400, {"error": "Please give the date of the event."})
    link = str(data.get("link") or "").strip()
    if link and not URL.match(link):
        return common.response(400, {"error": "The link must start with https://"})
    contact = ""
    if str(data.get("contact") or "").strip():
        contact = common.phone_digits(str(data["contact"])) or ""
        if not contact:
            return common.response(400, {"error": "Please check the contact number."})
    if kind in ("business", "job") and not contact and not link and not item["how_to_apply"]:
        return common.response(400, {"error": "Please say how people can reach you."})
    if common.hit_limit(f"post#{member['phone']}", PER_DAY, 86400):
        return common.response(429, {"error": "You have posted a lot today. Please try again tomorrow."})
    now = common.now_utc().isoformat()
    admin = common.is_admin(member)
    item.update(pk="post", sk=f"{now}#{os.urandom(3).hex()}", kind=kind, sub=sub, date=date, link=link,
                contact=contact, by=member["phone"], by_pid=member.get("person_id"), created_at=now,
                status="approved" if admin else "pending", **(extra or {}))
    if admin:
        item.update(reviewed_by=member["phone"], review_note="Posted by an admin")
    _t().put_item(Item=item)
    common.audit(member["phone"], f"posted_{kind}", item["sk"])
    return common.response(200, {"ok": True, "id": item["sk"], "status": item["status"]})


def route_remove(event: dict, member: dict) -> dict:
    row = _get(str(common.body_of(event).get("id", "")))
    if not row or row.get("status") == "removed":
        return common.response(404, {"error": "Not found."})
    if row.get("by") != member["phone"] and not common.is_admin(member):
        return common.response(403, {"error": "Only the person who posted it or an admin can take it down."})
    row.update(status="removed", removed_by=member["phone"], removed_at=common.now_utc().isoformat())
    if not _save(row):
        return common.response(409, BUSY)
    common.audit(member["phone"], "post_removed", row["sk"])
    return common.response(200, {"ok": True})


def route_rsvp(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    row = _get(str(data.get("id", "")))
    status = str(data.get("status", ""))
    if not row or row.get("kind") != "event" or row.get("status") != "approved":
        return common.response(404, {"error": "Not found."})
    if status not in RSVP:
        return common.response(400, {"error": "Bad request."})
    try:
        people = max(1, min(20, int(data.get("people") or 1)))
    except (TypeError, ValueError):
        people = 1
    _t().put_item(Item={"pk": f"rsvp#{row['sk']}", "sk": member["phone"], "status": status, "people": people,
                        "at": common.now_utc().isoformat()})
    d = directory.load()
    return common.response(200, {"item": _out(d, row, member)})


# --- admins --------------------------------------------------------------------------------------

def route_pending(event: dict, admin: dict) -> dict:
    d = directory.load()
    return common.response(200, {"items": [_out(d, r, admin) for r in _rows("post") if r.get("status") == "pending"]})


def route_review(event: dict, admin: dict) -> dict:
    data = common.body_of(event)
    row = _get(str(data.get("id", "")))
    if not row or row.get("status") != "pending":
        return common.response(400, {"error": "This post is not waiting for approval."})
    decision = data.get("decision")
    note = str(data.get("note", "")).strip()[:300]
    if decision == "reject" and not note:
        return common.response(400, {"error": "Please give the reason, so the member knows."})
    if decision not in ("approve", "reject"):
        return common.response(400, {"error": "Bad request."})
    row.update(status="approved" if decision == "approve" else "rejected", review_note=note,
               reviewed_by=admin["phone"], reviewed_at=common.now_utc().isoformat())
    if not _save(row):
        return common.response(409, BUSY)
    common.audit(admin["phone"], f"post_{row['status']}", row["sk"])
    return common.response(200, {"status": row["status"]})


# --- businesses from the printed family list ---------------------------------------------------

BUSINESS_HINTS = ("business", "shop", "store", "traders", "trading", "agency", "agencies", "industries", "enterprise",
                  "borewell", "boring", "drilling", "transport", "contractor", "dealer", "works", "hardware",
                  "વ્યવસાય", "ધંધો", "દુકાન", "સ્ટોર", "ટ્રેડર્સ", "એજન્સી", "ઇન્ડસ્ટ્રીઝ", "બોરવેલ", "બોરીંગ", "ટ્રાન્સપોર્ટ",
                  "કોન્ટ્રાક્ટર", "ડીલર", "વર્કસ", "હાર્ડવેર", "એન્ટરપ્રાઇઝ",
                  "બોરિંગ", "ટયુબવેલ", "એન્ટરપ્રાઈઝ", "એન્જીનિયરિંગ", "એન્જીનીયરીંગ", "કોન્ટ્રાકટર", "ઈન્ટરનેશનલ",
                  "પાયલિંગ", "ડેરી", "પંપ")


def route_business_suggestions(event: dict, admin: dict) -> dict:
    """Work lines from the family list that look like a business. Nothing shows to members until an admin
    adds it (after checking with the family)."""
    d = directory.load()
    added = {r.get("source_pid") for r in _rows("post") if r.get("kind") == "business" and r.get("status") != "removed"}
    out = []
    for p in d["people"].values():
        if p.get("is_deceased") or p["id"] in added:
            continue
        text = " ".join(str(p.get(k) or "") for k in ("business_name", "business_details", "occupation"))
        likely = p.get("occupation_type") == "business" or bool(p.get("business_name")) or \
            any(h in text.lower() for h in BUSINESS_HINTS)
        if not text.strip() or not likely:
            continue
        h = d["households"].get(p.get("household_id", ""), {})
        out.append({"person_id": p["id"], "name": p.get("full_name"), "text": text.strip(),
                    "business_name": p.get("business_name") or "", "work_place": p.get("work_place") or "",
                    "residence": directory.place_label(d, h.get("residence_place_id")),
                    "phones": directory.family_phones(d, h, admin)})
    out.sort(key=lambda r: r["name"] or "")
    return common.response(200, {"items": out})


def route_business_from_list(event: dict, admin: dict) -> dict:
    data = common.body_of(event)
    pid = str(data.get("person_id", ""))
    if pid not in directory.load()["people"]:
        return common.response(404, {"error": "Not found."})
    fields = {k: data.get(k, "") for k in ("title", "trade", "city", "body", "contact", "link")}
    return _create({**fields, "kind": "business", "sub": str(data.get("sub") or "service")}, admin, {"source_pid": pid})
