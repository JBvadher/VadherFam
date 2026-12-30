"""Opt-in community registers: blood donors, volunteers, mentors, and elders who would like check-ins.

Nobody is on a register unless they (or their family, or an admin filling the form for them) add them. A
listing can be paused at any time and removed with one tap. The contact number shown is the one given in
the listing, not the directory's. Elders are seen only by admins and active volunteers.
"""
from __future__ import annotations

import re

from boto3.dynamodb.conditions import Attr, Key

from . import common, directory, matching

KINDS = ("blood", "volunteer", "mentor", "elder")
BLOOD_GROUPS = ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")
TEXT = {"city": 80, "note": 500, "skills": 300, "subjects": 300, "needs": 500, "contact_name": 80}
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _t():
    return common.app_table()


def _rows(pk: str) -> list[dict]:
    items, kw = [], {"KeyConditionExpression": Key("pk").eq(pk)}
    while True:
        r = _t().query(**kw)
        items += r.get("Items", [])
        if "LastEvaluatedKey" not in r:
            return items
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def is_volunteer(member: dict) -> bool:
    """An active volunteer whom an admin has approved, or an admin. Only they see elders' details."""
    if common.is_admin(member):
        return True
    pid = member.get("person_id")
    row = _t().get_item(Key={"pk": "reg#volunteer", "sk": pid}).get("Item") if pid else None
    return bool(row and row.get("active") and row.get("approved_by"))


def _may_see(kind: str, member: dict) -> bool:
    return kind != "elder" or common.is_admin(member) or is_volunteer(member)


def _out(d: dict, row: dict, member: dict, kind: str) -> dict:
    p = d["people"].get(row["sk"]) or {}
    out = {k: row.get(k) for k in ("city", "note", "skills", "subjects", "needs", "blood_group", "last_donated",
                                   "contact_name", "contact", "active", "updated_at")}
    if kind == "volunteer":
        out["approved"] = bool(row.get("approved_by"))
    out.update(person_id=row["sk"], name=p.get("full_name"), name_en=p.get("full_name_en"),
               can_edit=directory.can_edit_person(member, p))
    if kind == "elder":
        checks = sorted(_rows(f"checkin#{row['sk']}"), key=lambda c: c["sk"], reverse=True)
        out["checkins"] = [{"at": c["sk"].split("#")[0], "by": (d["people"].get(c.get("by_pid", "")) or {}).get("full_name") or "A volunteer",
                            "note": c.get("note")} for c in checks[:10]]
    return out


def route_list(event: dict, member: dict) -> dict:
    qs = common.query_of(event)
    kind = qs.get("kind", "")
    if kind not in KINDS:
        return common.response(400, {"error": "Bad request."})
    see_all = _may_see(kind, member)  # elders: others see only their own family's listing
    d = directory.load()
    city = (qs.get("city") or "").strip().lower()
    group = qs.get("blood_group") or ""
    text = (qs.get("q") or "").strip().lower()
    out = []
    for row in _rows(f"reg#{kind}"):
        p = d["people"].get(row["sk"])
        if not p or p.get("is_deceased"):
            continue
        mine = directory.can_edit_person(member, p)
        if not see_all and not mine:
            continue
        if not row.get("active") and not mine:
            continue
        if city and not matching.match(row.get("city"), city):
            continue
        if group and row.get("blood_group") != group:
            continue
        out.append(_out(d, row, member, kind))
    if kind == "volunteer":  # admins are volunteers by default
        listed = {r["person_id"] for r in out}
        for m in _admin_members():
            p = d["people"].get(m.get("person_id") or "")
            if not p or p["id"] in listed:
                continue
            h = d["households"].get(p.get("household_id", ""), {})
            place = directory.place_label(d, h.get("residence_place_id")) or {}
            hide = directory.hidden_fields(p)
            # never the login number: only a mobile the admin put on their own profile and didn't hide
            own = p.get("mobile") if "mobile" not in hide and not h.get("hide_phones") else ""
            where = "" if "city" in hide else (p.get("city") or place.get("name_en") or "")
            row = {"person_id": p["id"], "name": p.get("full_name"), "name_en": p.get("full_name_en"),
                   "city": where,
                   "skills": "એડમિન: સાઇટ અને સમાજના કોઈપણ કામમાં મદદ · Admin: help with anything on the site or in the community",
                   "contact": common.phone_digits(own) if own else "", "active": True, "approved": True, "admin": True,
                   "can_edit": directory.can_edit_person(member, p)}
            if city and not matching.match(row["city"], city):
                continue
            out.append(row)
    out.sort(key=lambda r: (not r["active"], (r.get("city") or "").lower(), r.get("name") or ""))
    if text:
        out = [{**r, "likely": likely} for r, likely in matching.rank(out, lambda r: " ".join(
            str(r.get(k) or "") for k in ("name", "name_en", "city", "skills", "subjects", "note", "needs")), text)]
    mine = [{"id": p["id"], "name": p.get("full_name")} for p in d["people"].values()
            if not p.get("is_deceased") and (member.get("person_id") == p["id"] or
                                             (member.get("household_id") and member["household_id"] == p.get("household_id")))]
    return common.response(200, {"items": out, "family": mine, "blood_groups": BLOOD_GROUPS,
                                 "can_see_elders": _may_see("elder", member)})


def _admin_members() -> list[dict]:
    items, kw = [], {"FilterExpression": Attr("sk").eq("member")}
    while True:
        r = _t().scan(**kw)
        items += [m for m in r.get("Items", []) if m.get("role") in common.ADMIN_ROLES]
        if "LastEvaluatedKey" not in r:
            return items
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def route_save(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    kind = str(data.get("kind", ""))
    pid = str(data.get("person_id", ""))
    d = directory.load()
    p = d["people"].get(pid)
    if kind not in KINDS or not p:
        return common.response(400, {"error": "Bad request."})
    if not directory.can_edit_person(member, p):
        return common.response(403, {"error": "You can add only yourself or your own family."})
    contact = common.phone_digits(str(data.get("contact", "")))
    if not contact:
        return common.response(400, {"error": "Please give a number people can call."})
    old = _t().get_item(Key={"pk": f"reg#{kind}", "sk": pid}).get("Item") or {}
    item = {"pk": f"reg#{kind}", "sk": pid, "contact": contact, "active": data.get("active", True) is not False,
            "updated_at": common.now_utc().isoformat(), "updated_by": member["phone"]}
    if kind == "volunteer" and old.get("approved_by"):
        item.update(approved_by=old["approved_by"], approved_at=old.get("approved_at"))
    for k, n in TEXT.items():
        item[k] = str(data.get(k, "")).strip()[:n]
    if not item["city"]:
        return common.response(400, {"error": "Please give the city or village."})
    if kind == "blood":
        if data.get("blood_group") not in BLOOD_GROUPS:
            return common.response(400, {"error": "Please choose the blood group."})
        item["blood_group"] = data["blood_group"]
        last = str(data.get("last_donated") or "")
        if last and not DATE.match(last):
            return common.response(400, {"error": "Bad date."})
        item["last_donated"] = last
    if kind == "volunteer" and not item["skills"]:
        return common.response(400, {"error": "Say how you can help (e.g. driving, hospital visits, paperwork)."})
    if kind == "mentor" and not item["subjects"]:
        return common.response(400, {"error": "Say which subjects or careers you can guide in."})
    _t().put_item(Item=item)
    common.audit(member["phone"], f"register_{kind}", pid, active=item["active"])
    return common.response(200, {"ok": True})


def route_remove(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    kind, pid = str(data.get("kind", "")), str(data.get("person_id", ""))
    p = directory.load()["people"].get(pid)
    if kind not in KINDS or not p or not directory.can_edit_person(member, p):
        return common.response(404, {"error": "Not found."})
    _t().delete_item(Key={"pk": f"reg#{kind}", "sk": pid})
    common.audit(member["phone"], f"unregister_{kind}", pid)
    return common.response(200, {"ok": True})


def route_checkin(event: dict, member: dict) -> dict:
    """A volunteer or admin notes a visit or call to an elder."""
    if not _may_see("elder", member):
        return common.response(403, {"error": "Only admins and volunteers can do this."})
    data = common.body_of(event)
    pid = str(data.get("person_id", ""))
    if not _t().get_item(Key={"pk": "reg#elder", "sk": pid}).get("Item"):
        return common.response(404, {"error": "Not found."})
    note = str(data.get("note", "")).strip()[:500]
    if not note:
        return common.response(400, {"error": "Please write a short note (e.g. visited, all well)."})
    now = common.now_utc().isoformat()
    _t().put_item(Item={"pk": f"checkin#{pid}", "sk": f"{now}#{member['phone'][-4:]}", "note": note,
                        "by": member["phone"], "by_pid": member.get("person_id")})
    common.audit(member["phone"], "elder_checkin", pid)
    return common.response(200, {"ok": True})


# --- admins --------------------------------------------------------------------------------------

def route_volunteers_waiting(event: dict, admin: dict) -> dict:
    d = directory.load()
    out = [_out(d, r, admin, "volunteer") for r in _rows("reg#volunteer") if not r.get("approved_by") and r["sk"] in d["people"]]
    return common.response(200, {"items": out})


def route_approve_volunteer(event: dict, admin: dict) -> dict:
    """An admin approves a volunteer (after a call), or takes approval away. Approval lets them see elders."""
    data = common.body_of(event)
    pid = str(data.get("person_id", ""))
    row = _t().get_item(Key={"pk": "reg#volunteer", "sk": pid}).get("Item")
    if not row:
        return common.response(404, {"error": "Not found."})
    if data.get("approve") is False:
        row.pop("approved_by", None)
        row.pop("approved_at", None)
    else:
        row.update(approved_by=admin["phone"], approved_at=common.now_utc().isoformat())
    _t().put_item(Item=row)
    common.audit(admin["phone"], "volunteer_approved" if row.get("approved_by") else "volunteer_unapproved", pid)
    return common.response(200, {"ok": True})
