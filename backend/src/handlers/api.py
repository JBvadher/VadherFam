"""Single entry point for the HTTP API."""
from __future__ import annotations

from . import admin, auth, common, directory, passwords

PUBLIC = {
    ("POST", "/api/auth/code"): auth.route_request_code,
    ("POST", "/api/auth/verify"): auth.route_verify,
    ("POST", "/api/auth/password"): passwords.route_password_login,
    ("GET", "/api/me"): auth.route_me,
    ("POST", "/api/auth/logout"): auth.route_logout,
    ("POST", "/api/join"): auth.route_join,
}
MEMBERS = {
    ("GET", "/api/overview"): directory.route_overview,
    ("GET", "/api/search"): directory.route_search,
    ("GET", "/api/person"): directory.route_person,
    ("GET", "/api/places"): directory.route_places,
}
ADMINS = {
    ("GET", "/api/admin/members"): admin.route_members,
    ("POST", "/api/admin/role"): admin.route_set_role,
    ("GET", "/api/admin/audit"): admin.route_audit,
    ("POST", "/api/admin/password"): passwords.route_change_password,
}


def handler(event, _context=None):
    http = (event.get("requestContext") or {}).get("http") or {}
    key = (http.get("method", "GET"), event.get("rawPath") or http.get("path", ""))
    if key[0] == "OPTIONS":  # the ANY route sends CORS preflights here; API Gateway adds the CORS headers
        return {"statusCode": 204}
    try:
        if key in PUBLIC:
            return PUBLIC[key](event)
        if key in MEMBERS:
            m, err = auth.require_member(event)
            return err or MEMBERS[key](event, m)
        if key in ADMINS:
            m, err = auth.require_member(event, roles=("admin",))
            return err or ADMINS[key](event, m)
        return common.response(404, {"error": "Not found."})
    except Exception:  # noqa: BLE001
        common.log.exception("unhandled error on %s %s", *key)
        return common.response(500, {"error": "Something went wrong. Please try again."})
