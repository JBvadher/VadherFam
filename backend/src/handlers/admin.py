"""Admin pages: approve or block logins, read the activity log."""
from __future__ import annotations

from datetime import timedelta

from boto3.dynamodb.conditions import Key

from . import auth, common, directory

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
    t = common.app_table()
    items, kwargs = [], {"FilterExpression": "sk = :m", "ExpressionAttributeValues": {":m": "member"}}
    while True:
        page = t.scan(**kwargs)
        items += page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    items.sort(key=lambda m: m.get("created_at", ""), reverse=True)
    return common.response(200, {"members": [auth.public_member(m) for m in items]})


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


def route_audit(event: dict, admin: dict) -> dict:
    t = common.app_table()
    out = []
    day = common.now_utc()
    for _ in range(7):
        res = t.query(KeyConditionExpression=Key("pk").eq(f"audit#{day:%Y-%m-%d}"), ScanIndexForward=False, Limit=200)
        out += res.get("Items", [])
        if len(out) >= 200:
            break
        day -= timedelta(days=1)
    return common.response(200, {"events": [
        {"at": e["sk"].split("#")[0], "phone": e.get("phone"), "action": e.get("action"), "target": e.get("target"),
         "detail": e.get("detail")} for e in out[:200]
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
         "household_id": p["household_id"], "relation_en": p.get("relation_en"),
         "residence": (p["household"].get("residence") or {}).get("name_en")} for p in people[:20]]})
