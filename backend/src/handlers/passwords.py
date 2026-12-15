"""Admin password login (mobile number + password).

Only admins can use it: a number on the AdminPhones list, or a member an admin promoted. The password is
stored as a salted PBKDF2-SHA256 hash in the app table (pk "password#<phone>"), never in plain text and
never in git. Set it with scripts/set_admin_password.py, or change it on the admin page once logged in.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets

from . import auth, common

ITERATIONS = 310_000
MIN_LENGTH = 10
FAILS_PER_PHONE_PER_DAY = 10
TRIES_PER_IP_PER_HOUR = 20


def hash_password(password: str, salt: str | None = None, iterations: int = ITERATIONS) -> dict:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), iterations).hex()
    return {"salt": salt, "hash": digest, "iterations": iterations}


def password_problem(password: str) -> str | None:
    if len(password) < MIN_LENGTH:
        return f"Use at least {MIN_LENGTH} characters."
    if len(password) > 200:
        return "That password is too long."
    return None


def save_password(phone: str, password: str) -> None:
    item = {"pk": f"password#{phone}", "sk": "password", "phone": phone,
            "updated_at": common.now_utc().isoformat(), **hash_password(password)}
    common.app_table().put_item(Item=item)


def _check(phone: str, password: str) -> bool:
    item = common.app_table().get_item(Key={"pk": f"password#{phone}", "sk": "password"}).get("Item")
    if not item:
        hash_password(password)  # same work either way, so timing does not reveal which numbers have one
        return False
    got = hash_password(password, item["salt"], int(item.get("iterations", ITERATIONS)))["hash"]
    return hmac.compare_digest(got, item["hash"])


def _is_admin(phone: str) -> bool:
    if phone in auth.admin_phones():
        return True
    m = auth.get_member(phone)
    return bool(m) and m.get("role") == "admin"


def _fails_key(phone: str) -> dict:
    return {"pk": f"rl#pwfail#{phone}", "sk": common.now_utc().strftime("%Y-%m-%d")}


def route_password_login(event: dict) -> dict:
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", "")))
    password = str(data.get("password", ""))
    if not phone or not password:
        return common.response(400, {"error": "Enter your mobile number and password."})
    if common.hit_limit(f"pw#ip#{common.client_ip(event)}", TRIES_PER_IP_PER_HOUR, 3600):
        return common.response(429, {"error": "Too many tries. Please wait an hour."})
    t = common.app_table()
    fails = int((t.get_item(Key=_fails_key(phone)).get("Item") or {}).get("hits", 0))
    if fails >= FAILS_PER_PHONE_PER_DAY:
        return common.response(429, {"error": "Too many wrong passwords today. Try tomorrow or log in with OTP."})
    if len(password) > 200 or not _check(phone, password) or not _is_admin(phone):
        t.update_item(Key=_fails_key(phone), UpdateExpression="ADD hits :one SET #t = :ttl",
                      ExpressionAttributeNames={"#t": "ttl"},
                      ExpressionAttributeValues={":one": 1, ":ttl": int(common.now_utc().timestamp()) + 2 * 86400})
        common.audit(phone, "password_login_failed")
        return common.response(400, {"error": "Wrong number or password."})
    m = auth.ensure_member(phone)
    token = auth.create_session(phone, common.client_ip(event))
    common.audit(phone, "login", method="password")
    return common.response(200, {"token": token, "member": auth.public_member(m)})


def route_change_password(event: dict, member: dict) -> dict:
    """Logged-in admin sets or changes their own password."""
    password = str(common.body_of(event).get("password", ""))
    problem = password_problem(password)
    if problem:
        return common.response(400, {"error": problem})
    save_password(member["phone"], password)
    common.audit(member["phone"], "password_changed", member["phone"])
    return common.response(200, {"ok": True})
