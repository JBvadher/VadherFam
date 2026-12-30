"""Admin pages: approve or block logins, read the activity log."""
from __future__ import annotations

from datetime import timedelta
from functools import lru_cache

from boto3.dynamodb.conditions import Key

from . import auth, common, directory, matching

ROLES = ("pending", "member", "admin", "blocked")  # superadmin comes only from the deployment settings


def may_change_role(actor: dict, target: dict, role: str) -> str | None:
    """Why actor may not give target this role, or None if allowed. One place for the role rules."""
    if target.get("phone") == actor.get("phone"):
        return "You can't change your own role."
    if target.get("role") == "superadmin" or target.get("phone") in auth.admin_phones():
        return "A super admin is set in the deployment settings and can't be changed here."
    if not common.is_super(actor) and (role == "admin" or target.get("role") == "admin"):
        return "Only the super admin can make, change or remove admins."
    return None


def route_members(event: dict, admin: dict) -> dict:
    items = _all_members()
    items.sort(key=lambda m: m.get("created_at", ""), reverse=True)
    d = directory.load()
    out = []
    for m in items:
        pm = auth.public_member(m)
        p = d["people"].get(m.get("person_id") or "")
        pm["person_name"] = (p or {}).get("full_name")
        pm["display_name"] = pm["person_name"] or m.get("claimed_name") or ""
        if m.get("role") == "pending" or not m.get("person_id"):
            pm["suggestion"] = directory.match_signup(d, m["phone"], m.get("claimed_name") or "")
        out.append(pm)
    return common.response(200, {"members": out})


def route_set_role(event: dict, admin: dict) -> dict:
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", "")))
    role = str(data.get("role", ""))
    if not phone or role not in ROLES:
        return common.response(400, {"error": "Bad request."})
    m = auth.get_member(phone)
    if not m:
        return common.response(404, {"error": "No such login."})
    why = may_change_role(admin, m, role)
    if why:
        common.audit(admin["phone"], "refused_set_role", phone, role=role)
        return common.response(403, {"error": why})
    was = m.get("role")
    m["role"] = role
    if role in ("member", "admin"):
        m["approved_by"] = admin["phone"]
        m["approved_at"] = common.now_utc().isoformat()
    if role in ("pending", "blocked") or (was == "admin" and role != "admin"):
        # losing access or admin rights logs them out everywhere
        m["session_version"] = int(m.get("session_version", 0)) + 1
    common.app_table().put_item(Item=m)
    common.audit(admin["phone"], "set_role", phone, role=role, was=was)
    return common.response(200, {"member": auth.public_member(m)})


def _all_members() -> list[dict]:
    t = common.app_table()
    items, kwargs = [], {"FilterExpression": "sk = :m", "ExpressionAttributeValues": {":m": "member"}}
    while True:
        page = t.scan(**kwargs)
        items += page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    return items


def route_audit(event: dict, admin: dict) -> dict:
    """Activity of everyone, newest first. Filters: who (number or name), what (action), days (up to 90)."""
    qs = common.query_of(event)
    who = matching.clean(qs.get("who", "")).strip()[:60]
    what = qs.get("what", "").strip().lower()[:40]
    days = max(1, min(int(qs.get("days") or 7) if str(qs.get("days") or "7").isdigit() else 7, 90))
    d = directory.load()
    names = {}
    for m in _all_members():
        p = d["people"].get(m.get("person_id") or "")
        names[m["phone"]] = (p or {}).get("full_name") or m.get("claimed_name") or ""
    who_digits = "".join(c for c in who if c.isdigit())
    from .matrimony import is_reviewer
    see_matrimony = is_reviewer(admin)
    who_hit = lru_cache(maxsize=None)(lambda name: matching.match(name, who))   # names repeat a lot in the log
    t = common.app_table()
    out, day = [], common.now_utc()
    for _ in range(days):
        kwargs = {"KeyConditionExpression": Key("pk").eq(f"audit#{day:%Y-%m-%d}"), "ScanIndexForward": False}
        while True:
            res = t.query(**kwargs)
            for e in res.get("Items", []):
                phone = e.get("phone") or ""
                name = names.get(phone, "")
                if who and not ((who_digits and len(who_digits) >= 4 and who_digits in phone)
                                or (not who_digits and who_hit(name))):
                    continue
                if what and what not in str(e.get("action", "")).lower():
                    continue
                if str(e.get("action", "")).startswith("matrimony_") and not see_matrimony:
                    continue   # who joined or viewed matrimony is for matrimony admins only
                out.append(e)
            if "LastEvaluatedKey" not in res or len(out) >= 500:
                break
            kwargs["ExclusiveStartKey"] = res["LastEvaluatedKey"]
        if len(out) >= 500:
            break
        day -= timedelta(days=1)
    return common.response(200, {"events": [
        {"at": e["sk"].split("#")[0], "phone": e.get("phone"), "name": names.get(e.get("phone") or "", ""),
         "action": e.get("action"), "target": e.get("target"), "detail": e.get("detail")} for e in out[:500]
    ]})


def route_link(event: dict, admin: dict) -> dict:
    """Tie a login to a person (and their family) in the directory, so they can edit their own details."""
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", "")))
    m = auth.get_member(phone) if phone else None
    if not m:
        return common.response(404, {"error": "No such login."})
    if m.get("phone") != admin["phone"] and common.is_admin(m) and not common.is_super(admin):
        return common.response(403, {"error": "Only the super admin can change another admin's account."})
    pid = str(data.get("person_id") or "")
    d = directory.load()
    if pid:
        p = d["people"].get(pid)
        if not p:
            return common.response(404, {"error": "Person not found."})
        m["person_id"], m["household_id"] = pid, p.get("household_id", "")
    else:
        m.pop("person_id", None)
        m["household_id"] = ""
    common.app_table().put_item(Item=m)
    common.audit(admin["phone"], "link_member", phone, person_id=pid)
    return common.response(200, {"member": auth.public_member(m)})


def route_lookup(event: dict, admin: dict) -> dict:
    """Short list of people for the admin's "link to person" picker."""
    q = common.query_of(event).get("q", "")[:60]
    people, _ = directory.search(directory.load(), q, viewer=admin)
    return common.response(200, {"people": [
        {"id": p["id"], "full_name": p["full_name"], "full_name_en": p.get("full_name_en"),
         "household_id": p["household_id"], "likely": bool(p.get("likely")), "relation_en": p.get("relation_en"),
         "residence": (p["household"].get("residence") or {}).get("name_en")} for p in people[:20]]})


def route_our_admins(event: dict, member: dict) -> dict:
    """Every member can see who the admins are. Only a mobile the admin put on their own profile, and didn't hide,
    is shown; never the login number."""
    d = directory.load()
    out = []
    for m in _all_members():
        if m.get("role") not in common.ADMIN_ROLES:
            continue
        p = d["people"].get(m.get("person_id") or "") or {}
        h = d["households"].get(p.get("household_id", ""), {})
        hide = directory.hidden_fields(p) if p else set()
        mobile = p.get("mobile") if p and "mobile" not in hide and not h.get("hide_phones") else ""
        place = directory.place_label(d, h.get("residence_place_id")) or {}
        out.append({"name": p.get("full_name") or m.get("claimed_name") or "", "name_en": p.get("full_name_en"),
                    "person_id": p.get("id"), "no": p.get("no"),
                    "role": "admin",   # the super admin is listed as an admin like the others
                    "city": "" if "city" in hide else (p.get("city") or place.get("name_en") or ""),
                    "mobile": common.phone_digits(mobile) if mobile else "",
                    "matrimony": bool(m.get("matrimony_admin")) or m.get("role") == "superadmin"})
    out.sort(key=lambda a: a["name"])
    return common.response(200, {"admins": out})
