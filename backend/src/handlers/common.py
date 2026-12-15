"""Shared helpers: DynamoDB access, phone numbers, HTTP responses, rate limits."""
from __future__ import annotations

import json
import logging
import os
import re
import time
from datetime import datetime, timezone
from decimal import Decimal
from functools import lru_cache

log = logging.getLogger()
log.setLevel(os.environ.get("LOG_LEVEL", "INFO"))

DIRECTORY_TABLE = os.environ.get("DIRECTORY_TABLE", "VadherDirectory")
APP_TABLE = os.environ.get("APP_TABLE", "VadherApp")


@lru_cache(maxsize=1)
def dynamodb():
    import boto3
    endpoint = os.environ.get("DYNAMODB_ENDPOINT")  # local DynamoDB for development only
    return boto3.resource("dynamodb", endpoint_url=endpoint) if endpoint else boto3.resource("dynamodb")


def directory_table():
    return dynamodb().Table(DIRECTORY_TABLE)


def app_table():
    return dynamodb().Table(APP_TABLE)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


# --- phone numbers ------------------------------------------------------------------

def phone_digits(raw: str, default_cc: str = "91") -> str | None:
    """'+91 98250 12345', '9825012345', '+1 609-555-0100' -> country code + number, digits only."""
    if not raw:
        return None
    s = raw.strip()
    d = re.sub(r"\D", "", s)
    if s.startswith("+"):
        pass
    elif s.startswith("00"):
        d = d[2:]
    elif len(d) == 11 and d.startswith("0"):
        d = default_cc + d[1:]
    elif len(d) == 10:
        d = default_cc + d
    if not 10 <= len(d) <= 15:
        return None
    if d.startswith("91") and (len(d) != 12 or d[2] not in "6789"):
        return None
    return d


def masked(d: str) -> str:
    return f"+{d[:-5]}xxxxx" if d else ""


# --- HTTP ---------------------------------------------------------------------------

def json_default(o):
    if isinstance(o, Decimal):
        return int(o) if o == o.to_integral_value() else float(o)
    if isinstance(o, (set, frozenset)):
        return sorted(o)
    return str(o)


def response(status: int, body) -> dict:
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
        "body": json.dumps(body, default=json_default, ensure_ascii=False),
    }


def body_of(event: dict) -> dict:
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        import base64
        raw = base64.b64decode(raw).decode()
    try:
        data = json.loads(raw)
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def query_of(event: dict) -> dict:
    return event.get("queryStringParameters") or {}


def client_ip(event: dict) -> str:
    return ((event.get("requestContext") or {}).get("http") or {}).get("sourceIp", "unknown")


# --- rate limits --------------------------------------------------------------------

def hit_limit(key: str, limit: int, window_s: int) -> bool:
    """Count one hit in a fixed window; True when the limit is already used up."""
    bucket = int(time.time() // window_s)
    res = app_table().update_item(
        Key={"pk": f"rl#{key}", "sk": str(bucket)},
        UpdateExpression="ADD hits :one SET #t = :ttl",
        ExpressionAttributeNames={"#t": "ttl"},
        ExpressionAttributeValues={":one": 1, ":ttl": int(time.time()) + 2 * window_s},
        ReturnValues="UPDATED_NEW",
    )
    return int(res["Attributes"]["hits"]) > limit


# --- audit --------------------------------------------------------------------------

AUDIT_DAYS = int(os.environ.get("AUDIT_DAYS", "400"))


def audit(phone: str, action: str, target: str | None = None, **detail) -> None:
    now = now_utc()
    app_table().put_item(Item={
        "pk": f"audit#{now:%Y-%m-%d}",
        "sk": f"{now.isoformat()}#{os.urandom(3).hex()}",
        "phone": phone,
        "action": action,
        "target": target or "",
        "detail": json.dumps(detail, ensure_ascii=False, default=json_default) if detail else "",
        "ttl": int(time.time()) + AUDIT_DAYS * 86400,
    })


# --- roles -------------------------------------------------------------------------------------
# superadmin: numbers in the deployment's AdminPhones setting; can do everything, including making admins.
# admin:      made by a super admin on the website; approves sign-ups, edits any family, sends form links.
# member:     an approved user ("User" on the website); sees the directory, edits their own family.
# pending:    signed up, waiting for an admin.   blocked: can't log in.
ADMIN_ROLES = ("admin", "superadmin")
APPROVED_ROLES = ("member", "admin", "superadmin")


def is_admin(member: dict | None) -> bool:
    return bool(member) and member.get("role") in ADMIN_ROLES


def is_super(member: dict | None) -> bool:
    return bool(member) and member.get("role") == "superadmin"
