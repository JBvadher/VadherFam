"""Mobile number + OTP login, sessions and member records.

Codes go out as SMS through Amazon SNS. Indian numbers need a DLT-registered sender and template,
passed as SNS message attributes. With SMS_DRY_RUN=true the code is only logged (local development).
"""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time

from . import common

OTP_TTL = 600
OTP_MAX_ATTEMPTS = 5
SESSION_DAYS = int(os.environ.get("SESSION_DAYS", "30"))
OTP_PER_PHONE_PER_HOUR = 3
OTP_PER_IP_PER_HOUR = 10
VERIFY_FAILS_PER_DAY = 10


def _h(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def admin_phones() -> set[str]:
    raw = os.environ.get("ADMIN_PHONES", "")
    return {d for d in (common.phone_digits(p) for p in raw.split(",")) if d}


# --- SMS ------------------------------------------------------------------------------

def send_sms(phone: str, text: str) -> None:
    if os.environ.get("SMS_DRY_RUN", "false").lower() == "true":
        common.log.warning("SMS_DRY_RUN to %s: %s", common.masked(phone), text)
        return
    import boto3
    attrs = {"AWS.SNS.SMS.SMSType": {"DataType": "String", "StringValue": "Transactional"}}
    for env, name in (("SMS_SENDER_ID", "AWS.SNS.SMS.SenderID"), ("DLT_ENTITY_ID", "AWS.MM.SMS.EntityId"),
                      ("DLT_TEMPLATE_ID", "AWS.MM.SMS.TemplateId")):
        if os.environ.get(env):
            attrs[name] = {"DataType": "String", "StringValue": os.environ[env]}
    boto3.client("sns").publish(PhoneNumber=f"+{phone}", Message=text, MessageAttributes=attrs)


def otp_text(code: str) -> str:
    # Must match the DLT-approved template word for word, with the code in place of its variable.
    template = os.environ.get("SMS_TEMPLATE", "{code} is your Vadher Parivar login code. It expires in 10 minutes.")
    return template.replace("{code}", code)


# --- codes ----------------------------------------------------------------------------

def request_code(phone: str, ip: str) -> dict:
    if common.hit_limit(f"otp#phone#{phone}", OTP_PER_PHONE_PER_HOUR, 3600) or \
            common.hit_limit(f"otp#ip#{ip}", OTP_PER_IP_PER_HOUR, 3600):
        return common.response(429, {"error": "Too many codes requested. Please try again in an hour."})
    code = f"{secrets.randbelow(1_000_000):06d}"
    common.app_table().put_item(Item={
        "pk": f"otp#{phone}", "sk": "login", "code_hash": _h(f"{phone}|{code}"), "attempts": 0,
        "ttl": int(time.time()) + OTP_TTL,
    })
    send_sms(phone, otp_text(code))
    return common.response(200, {"sent": True})


def _fails_key(phone: str) -> dict:
    return {"pk": f"rl#verifyfail#{phone}", "sk": common.now_utc().strftime("%Y-%m-%d")}


def check_code(phone: str, code: str) -> bool:
    t = common.app_table()
    fails = t.get_item(Key=_fails_key(phone)).get("Item") or {}
    if int(fails.get("hits", 0)) >= VERIFY_FAILS_PER_DAY:
        return False
    item = t.get_item(Key={"pk": f"otp#{phone}", "sk": "login"}).get("Item")
    ok = bool(item) and int(item.get("ttl", 0)) >= time.time() and int(item.get("attempts", 0)) < OTP_MAX_ATTEMPTS \
        and hmac.compare_digest(item["code_hash"], _h(f"{phone}|{code.strip()}"))
    if ok:
        t.delete_item(Key={"pk": f"otp#{phone}", "sk": "login"})
        return True
    if item:
        t.update_item(Key={"pk": f"otp#{phone}", "sk": "login"}, UpdateExpression="ADD attempts :one",
                      ExpressionAttributeValues={":one": 1})
    t.update_item(Key=_fails_key(phone), UpdateExpression="ADD hits :one SET #t = :ttl",
                  ExpressionAttributeNames={"#t": "ttl"},
                  ExpressionAttributeValues={":one": 1, ":ttl": int(time.time()) + 2 * 86400})
    return False


# --- members ---------------------------------------------------------------------------

def get_member(phone: str) -> dict | None:
    return common.app_table().get_item(Key={"pk": f"member#{phone}", "sk": "member"}).get("Item")


def ensure_member(phone: str) -> dict:
    """First login creates the member. A number printed in a family list is approved straight away."""
    m = get_member(phone)
    if m:
        return settle_role(m)
    listed = common.directory_table().get_item(Key={"pk": f"PHONE#{phone}", "sk": "PHONE"}).get("Item")
    role = "superadmin" if phone in admin_phones() else ("member" if listed else "pending")
    m = {
        "pk": f"member#{phone}", "sk": "member", "phone": phone, "role": role,
        "household_id": (listed or {}).get("household_id", ""),
        "created_at": common.now_utc().isoformat(),
    }
    common.app_table().put_item(Item=m)
    common.audit(phone, "member_created", phone, role=role)
    return m


def settle_role(m: dict) -> dict:
    """The deployment's AdminPhones list decides who is a super admin; nobody becomes one any other way.

    A number on the list is always super admin (so the owners can't be locked out or demoted from the
    website); a number taken off the list drops to admin.
    """
    want = m.get("role")
    if m.get("phone") in admin_phones():
        want = "superadmin"
    elif want == "superadmin":
        want = "admin"
    if want != m.get("role"):
        common.audit(m.get("phone", "-"), "role_settled", m.get("phone", "-"), role=want, was=m.get("role"))
        m["role"] = want
        common.app_table().put_item(Item=m)
    return m


def public_member(m: dict) -> dict:
    return {k: m.get(k) for k in ("phone", "role", "household_id", "person_id", "claimed_name", "join_note",
                                  "listed_household", "created_at", "approved_by", "matrimony_admin")}


# --- sessions ----------------------------------------------------------------------------

def create_session(phone: str, ip: str, version: int | None = None) -> str:
    if version is None:
        version = int((get_member(phone) or {}).get("session_version", 0))
    token = secrets.token_urlsafe(32)
    now = common.now_utc().isoformat()
    common.app_table().put_item(Item={
        "pk": f"session#{_h(token)}", "sk": "session", "phone": phone, "created_at": now, "last_seen": now,
        "ip": ip, "v": version, "ttl": int(time.time()) + SESSION_DAYS * 86400,
    })
    return token


def _bearer(event: dict) -> str | None:
    h = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    auth = h.get("authorization", "")
    return auth[7:].strip() if auth.lower().startswith("bearer ") else None


def session_from_event(event: dict) -> dict | None:
    token = _bearer(event)
    if not token or len(token) > 100:
        return None
    key = {"pk": f"session#{_h(token)}", "sk": "session"}
    item = common.app_table().get_item(Key=key).get("Item")
    if not item or int(item.get("ttl", 0)) < time.time():
        return None
    item["_key"] = key
    return item


def current_member(event: dict) -> dict | None:
    """The logged-in member, or None. A password change logs out older sessions (session version)."""
    s = session_from_event(event)
    if not s:
        return None
    m = get_member(s["phone"])
    if not m or int(s.get("v", 0)) != int(m.get("session_version", 0)):
        return None
    m = settle_role(m)
    if m.get("role") == "blocked":
        return None
    return m


def require_member(event: dict, roles=common.APPROVED_ROLES):
    """Returns (member, None) or (None, error response)."""
    s = session_from_event(event)
    if not s:
        return None, common.response(401, {"error": "Please log in."})
    m = current_member(event)
    if not m:
        return None, common.response(401, {"error": "Please log in again."})
    if m.get("role") not in roles:
        if m.get("role") in common.APPROVED_ROLES:
            return None, common.response(403, {"error": "You don't have permission for this.", "role": m.get("role")})
        return None, common.response(403, {"error": "Your access is waiting for approval.", "role": m.get("role")})
    return m, None


# --- routes ------------------------------------------------------------------------------

def route_request_code(event: dict) -> dict:
    phone = common.phone_digits(str(common.body_of(event).get("phone", "")))
    if not phone:
        return common.response(400, {"error": "Enter a valid mobile number."})
    return request_code(phone, common.client_ip(event))


def route_verify(event: dict) -> dict:
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", "")))
    code = str(data.get("code", ""))
    if not phone or not code.strip().isdigit():
        return common.response(400, {"error": "Enter the 6-digit code."})
    if not check_code(phone, code):
        return common.response(400, {"error": "That code is wrong or has expired."})
    m = ensure_member(phone)
    token = create_session(phone, common.client_ip(event))
    common.audit(phone, "login")
    return common.response(200, {"token": token, "member": public_member(m)})


def route_me(event: dict) -> dict:
    m = current_member(event)
    if not m:
        return common.response(401, {"error": "Please log in."})
    out = public_member(m)
    if m.get("person_id"):
        from . import directory
        out["person_name"] = (directory.load()["people"].get(m["person_id"]) or {}).get("full_name")
    return common.response(200, {"member": out})


def route_logout(event: dict) -> dict:
    s = session_from_event(event)
    if s:
        common.app_table().delete_item(Key=s["_key"])
    return common.response(200, {"ok": True})


def route_join(event: dict) -> dict:
    m = current_member(event)
    if not m:
        return common.response(401, {"error": "Please log in."})
    s = {"phone": m["phone"]}
    if not m or m.get("role") != "pending":
        return common.response(400, {"error": "Nothing to request."})
    data = common.body_of(event)
    name = str(data.get("name", "")).strip()[:120]
    note = str(data.get("note", "")).strip()[:500]
    if not name or not note:
        return common.response(400, {"error": "Please give your name and how you are related."})
    m.update(claimed_name=name, join_note=note)
    common.app_table().put_item(Item=m)
    common.audit(s["phone"], "join_request", s["phone"])
    return common.response(200, {"member": public_member(m)})
