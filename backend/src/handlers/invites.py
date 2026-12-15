"""Form links an admin can send (for example on WhatsApp).

The person who opens the link chooses a password and is logged in straight away, already approved, and
linked to the family (and person, if given) the admin picked, so they can fill in their own details.
The same kind of link resets a forgotten password. Links work once and expire after 7 days; only a hash of
the link's secret is stored.
"""
from __future__ import annotations

import hashlib
import secrets
import time

from . import auth, common, directory, passwords

INVITE_DAYS = 7          # a form link for someone new
RESET_HOURS = 24         # a link that replaces the password of an existing account


def _h(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def route_create(event: dict, admin: dict) -> dict:
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", ""))) if data.get("phone") else ""
    if data.get("phone") and not phone:
        return common.response(400, {"error": "That mobile number doesn't look right."})
    target = auth.get_member(phone) if phone else None
    if phone and (phone == admin["phone"] or phone in auth.admin_phones() or (target or {}).get("role") == "superadmin"):
        # a reset link for your own or the super admin's account would hand it to whoever opens the link
        common.audit(admin["phone"], "refused_invite", phone)
        return common.response(400, {"error": "You can't make a password link for this account. Change your own password on your My page."})
    if common.is_admin(target) and not common.is_super(admin):
        common.audit(admin["phone"], "refused_invite", phone)
        return common.response(403, {"error": "Only the super admin can reset an admin's password."})
    if data.get("role") == "admin" and not common.is_super(admin):
        return common.response(403, {"error": "Only the super admin can make admins."})
    if data.get("role") == "admin" and not phone:
        return common.response(400, {"error": "An admin link must be for one mobile number."})
    role = "admin" if data.get("role") == "admin" else "member"
    person_id = str(data.get("person_id") or "")
    household_id = str(data.get("household_id") or "")
    d = directory.load()
    if person_id:
        p = d["people"].get(person_id)
        if not p:
            return common.response(404, {"error": "Person not found."})
        household_id = p.get("household_id", "")
    if household_id and household_id not in d["households"]:
        return common.response(404, {"error": "Family not found."})
    token = secrets.token_urlsafe(24)
    item = {"pk": f"invite#{_h(token)}", "sk": "invite", "phone": phone, "role": role, "person_id": person_id,
            "household_id": household_id, "name": str(data.get("name") or "")[:120], "created_by": admin["phone"],
            "created_at": common.now_utc().isoformat(),
            "ttl": int(time.time()) + (RESET_HOURS * 3600 if target else INVITE_DAYS * 86400)}
    common.app_table().put_item(Item={k: v for k, v in item.items() if v != ""})
    common.audit(admin["phone"], "invite_created", phone or person_id or household_id or "-", role=role)
    return common.response(200, {"token": token, "days": INVITE_DAYS, "hours": RESET_HOURS if target else INVITE_DAYS * 24,
                                 "reset": bool(target)})


def _get(token: str) -> dict | None:
    if not token or len(token) > 100:
        return None
    item = common.app_table().get_item(Key={"pk": f"invite#{_h(token)}", "sk": "invite"}).get("Item")
    if not item or int(item.get("ttl", 0)) < time.time():
        return None
    return item


def route_check(event: dict) -> dict:
    inv = _get(common.query_of(event).get("t", ""))
    if not inv:
        return common.response(404, {"error": "This link has expired or was already used. Ask an admin for a new one."})
    name = inv.get("name", "")
    if inv.get("person_id"):
        p = directory.load()["people"].get(inv["person_id"])
        name = name or (p or {}).get("full_name", "")
    existing = bool(inv.get("phone")) and bool(auth.get_member(inv["phone"]))
    return common.response(200, {"phone": inv.get("phone", ""), "name": name, "existing": existing})


def route_accept(event: dict) -> dict:
    data = common.body_of(event)
    token = str(data.get("t", ""))
    if common.hit_limit(f"invite#ip#{common.client_ip(event)}", 20, 3600):
        return common.response(429, {"error": "Too many tries. Please wait an hour."})
    inv = _get(token)
    if not inv:
        return common.response(404, {"error": "This link has expired or was already used. Ask an admin for a new one."})
    phone = inv.get("phone") or common.phone_digits(str(data.get("phone", "")))
    if not phone:
        return common.response(400, {"error": "Enter a valid mobile number."})
    password = str(data.get("password", ""))
    problem = passwords.password_problem(password, phone)
    if problem:
        return common.response(400, {"error": problem})
    if inv.get("phone") and inv["phone"] in auth.admin_phones():
        return common.response(409, {"error": "This link can't be used. Ask the super admin."})
    if inv.get("phone") and common.is_admin(auth.get_member(inv["phone"])) and \
            not common.is_super(auth.get_member(inv.get("created_by", ""))):
        # the account became an admin after the link was made: only a super admin's link may reset it now
        common.audit(inv["phone"], "refused_invite", inv["phone"], by=inv.get("created_by"))
        return common.response(409, {"error": "This link can't be used any more. Ask the super admin for a new one."})
    if not inv.get("phone") and (phone in auth.admin_phones() or auth.get_member(phone) or passwords.has_password(phone)):
        # an open link must never take over someone else's existing account
        return common.response(409, {"error": "This number already has an account. Ask an admin for a link made for this number."})
    t = common.app_table()
    # one use only: delete first, and stop if someone else used it a moment ago
    try:
        t.delete_item(Key={"pk": inv["pk"], "sk": "invite"}, ConditionExpression="attribute_exists(pk)")
    except Exception:  # noqa: BLE001
        return common.response(404, {"error": "This link was already used."})
    m = auth.get_member(phone)
    if m and m.get("role") == "blocked":
        return common.response(403, {"error": "This account is blocked. Please contact an admin."})
    if not m:
        m = {"pk": f"member#{phone}", "sk": "member", "phone": phone, "created_at": common.now_utc().isoformat(),
             "claimed_name": str(data.get("name") or inv.get("name") or "")[:120], "signup": "invite"}
    if not common.is_admin(m):
        m["role"] = inv.get("role", "member")
    m["approved_by"] = inv.get("created_by")
    m["approved_at"] = common.now_utc().isoformat()
    if inv.get("household_id"):
        m["household_id"] = inv["household_id"]
    if inv.get("person_id"):
        m["person_id"] = inv["person_id"]
    m["session_version"] = int(m.get("session_version", 0)) + 1  # a reset logs out other devices
    t.put_item(Item=m)
    passwords.save_password(phone, password)
    passwords.clear_fails(phone)
    tok = auth.create_session(phone, common.client_ip(event), int(m["session_version"]))
    common.audit(phone, "invite_used", phone, by=inv.get("created_by"))
    return common.response(200, {"token": tok, "member": auth.public_member(m)})
