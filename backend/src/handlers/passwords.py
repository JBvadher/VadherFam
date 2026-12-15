"""Mobile number + password: sign up, log in, change password.

Until SMS codes are switched on, this is how everyone logs in. Because a password sign-up does not prove
that the person owns the number, every new sign-up waits for an admin to approve it (no automatic approval
for numbers printed in the lists), and numbers on the AdminPhones list cannot be signed up at all.

Passwords are stored as salted PBKDF2-SHA256 hashes (pk "password#<phone>"). Wrong tries are limited per
number and per network address; changing a password logs out every other device.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets

from . import auth, common

ITERATIONS = 310_000
MIN_LENGTH = 8
FAILS_PER_PHONE_PER_DAY = 10
TRIES_PER_IP_PER_HOUR = 30
SIGNUPS_PER_IP_PER_HOUR = 5
COMMON = {"password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "iloveyou",
          "11111111", "00000000", "abcd1234", "admin123", "vadher123", "welcome1", "jaymataji", "jaimataji"}


def hash_password(password: str, salt: str | None = None, iterations: int = ITERATIONS) -> dict:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), iterations).hex()
    return {"salt": salt, "hash": digest, "iterations": iterations}


def password_problem(password: str, phone: str = "") -> str | None:
    if len(password) < MIN_LENGTH:
        return f"Use at least {MIN_LENGTH} characters."
    if len(password) > 200:
        return "That password is too long."
    low = password.lower()
    if low in COMMON or len(set(password)) < 4:
        return "That password is too easy to guess. Mix words and numbers."
    if phone and phone[-10:] in password:
        return "Don't use your mobile number as the password."
    return None


def save_password(phone: str, password: str) -> None:
    item = {"pk": f"password#{phone}", "sk": "password", "phone": phone,
            "updated_at": common.now_utc().isoformat(), **hash_password(password)}
    common.app_table().put_item(Item=item)


def has_password(phone: str) -> bool:
    return "Item" in common.app_table().get_item(Key={"pk": f"password#{phone}", "sk": "password"})


def check_password(phone: str, password: str) -> bool:
    item = common.app_table().get_item(Key={"pk": f"password#{phone}", "sk": "password"}).get("Item")
    if not item or len(password) > 200:
        hash_password(password[:200])  # same work either way, so timing does not reveal which numbers exist
        return False
    got = hash_password(password, item["salt"], int(item.get("iterations", ITERATIONS)))["hash"]
    return hmac.compare_digest(got, item["hash"])


def _fails_key(phone: str) -> dict:
    return {"pk": f"rl#pwfail#{phone}", "sk": common.now_utc().strftime("%Y-%m-%d")}


def _fails(phone: str) -> int:
    return int((common.app_table().get_item(Key=_fails_key(phone)).get("Item") or {}).get("hits", 0))


def _count_fail(phone: str) -> int:
    res = common.app_table().update_item(
        Key=_fails_key(phone), UpdateExpression="ADD hits :one SET #t = :ttl",
        ExpressionAttributeNames={"#t": "ttl"},
        ExpressionAttributeValues={":one": 1, ":ttl": int(common.now_utc().timestamp()) + 2 * 86400},
        ReturnValues="UPDATED_NEW")
    return int(res["Attributes"]["hits"])


def clear_fails(phone: str) -> None:
    common.app_table().delete_item(Key=_fails_key(phone))


def bump_session_version(m: dict) -> dict:
    m["session_version"] = int(m.get("session_version", 0)) + 1
    common.app_table().put_item(Item=m)
    return m


# --- routes ----------------------------------------------------------------------------------------

def route_signup(event: dict) -> dict:
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", "")))
    name = str(data.get("name", "")).strip()[:120]
    note = str(data.get("note", "")).strip()[:500]
    password = str(data.get("password", ""))
    if not phone:
        return common.response(400, {"error": "Enter a valid mobile number."})
    if not name:
        return common.response(400, {"error": "Please enter your full name."})
    if not note:
        return common.response(400, {"error": "Please say how you are related (father's name, village), so an admin can approve you."})
    problem = password_problem(password, phone)
    if problem:
        return common.response(400, {"error": problem})
    if common.hit_limit(f"signup#ip#{common.client_ip(event)}", SIGNUPS_PER_IP_PER_HOUR, 3600):
        return common.response(429, {"error": "Too many sign-ups from this network. Please try again later."})
    if phone in auth.admin_phones() or auth.get_member(phone) or has_password(phone):
        return common.response(409, {"error": "This number is already registered. Log in, or ask an admin for a new password link."})
    listed = common.directory_table().get_item(Key={"pk": f"PHONE#{phone}", "sk": "PHONE"}).get("Item")
    m = {"pk": f"member#{phone}", "sk": "member", "phone": phone, "role": "pending", "claimed_name": name,
         "join_note": note, "listed_household": (listed or {}).get("household_id", ""),
         "household_id": "", "created_at": common.now_utc().isoformat(), "signup": "password"}
    common.app_table().put_item(Item=m)
    save_password(phone, password)
    token = auth.create_session(phone, common.client_ip(event))
    common.audit(phone, "signup", phone)
    return common.response(200, {"token": token, "member": auth.public_member(m)})


def route_password_login(event: dict) -> dict:
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", "")))
    password = str(data.get("password", ""))
    if not phone or not password:
        return common.response(400, {"error": "Enter your mobile number and password."})
    if common.hit_limit(f"pw#ip#{common.client_ip(event)}", TRIES_PER_IP_PER_HOUR, 3600):
        return common.response(429, {"error": "Too many tries from this network. Please wait an hour."})
    if _fails(phone) >= FAILS_PER_PHONE_PER_DAY:
        return common.response(429, {"error": "Too many wrong passwords today. Ask an admin for a new password link, or try tomorrow."})
    ok = check_password(phone, password)
    m = auth.get_member(phone) if ok else None
    if ok and not m and phone in auth.admin_phones():
        m = auth.ensure_member(phone)
    if not ok or not m:
        left = FAILS_PER_PHONE_PER_DAY - _count_fail(phone)
        common.audit(phone, "password_login_failed")
        msg = "Wrong number or password."
        if 0 < left <= 3:
            msg += f" {left} {'try' if left == 1 else 'tries'} left today."
        return common.response(400, {"error": msg})
    if m.get("role") == "blocked":
        return common.response(403, {"error": "This account is blocked. Please contact an admin."})
    if phone in auth.admin_phones() and m.get("role") != "admin":
        m = auth.ensure_member(phone)
    clear_fails(phone)
    token = auth.create_session(phone, common.client_ip(event), int(m.get("session_version", 0)))
    common.audit(phone, "login", method="password")
    return common.response(200, {"token": token, "member": auth.public_member(m)})


def route_change_password(event: dict) -> dict:
    """Any logged-in person changes their own password; other devices are logged out."""
    s = auth.session_from_event(event)
    if not s:
        return common.response(401, {"error": "Please log in."})
    m = auth.get_member(s["phone"])
    if not m:
        return common.response(401, {"error": "Please log in."})
    data = common.body_of(event)
    current, new = str(data.get("current", "")), str(data.get("password", ""))
    if has_password(m["phone"]) and not check_password(m["phone"], current):
        _count_fail(m["phone"])
        return common.response(400, {"error": "Your current password is not right."})
    problem = password_problem(new, m["phone"])
    if problem:
        return common.response(400, {"error": problem})
    save_password(m["phone"], new)
    m = bump_session_version(m)
    token = auth.create_session(m["phone"], common.client_ip(event), int(m["session_version"]))
    common.app_table().delete_item(Key=s["_key"])
    common.audit(m["phone"], "password_changed", m["phone"])
    return common.response(200, {"token": token})
