"""Single entry point for the HTTP API."""
from __future__ import annotations

from . import (admin, auth, board, business, common, community, directory, helpreq, invites, matrimony, mentoring, passwords, profiles, registers, tree,
               villages)

PUBLIC = {
    ("POST", "/api/auth/code"): auth.route_request_code,
    ("POST", "/api/auth/verify"): auth.route_verify,
    ("POST", "/api/auth/password"): passwords.route_password_login,
    ("GET", "/api/me"): auth.route_me,
    ("POST", "/api/auth/logout"): auth.route_logout,
    ("POST", "/api/join"): auth.route_join,
    ("POST", "/api/auth/signup"): passwords.route_signup,
    ("POST", "/api/auth/change-password"): passwords.route_change_password,
    ("GET", "/api/invite"): invites.route_check,
    ("POST", "/api/invite/accept"): invites.route_accept,
}
MEMBERS = {
    ("GET", "/api/overview"): directory.route_overview,
    ("GET", "/api/search"): directory.route_search,
    ("GET", "/api/occupations"): directory.route_occupations,
    ("GET", "/api/person"): directory.route_person,
    ("GET", "/api/places"): directory.route_places,
    ("POST", "/api/person/save"): profiles.route_save,
    ("POST", "/api/person/remove"): profiles.route_remove,
    ("POST", "/api/me/claim"): profiles.route_claim,
    ("GET", "/api/me/family"): profiles.route_my_family,
    ("POST", "/api/feedback"): community.route_send,
    ("POST", "/api/person/like"): community.route_like,
    ("GET", "/api/help"): helpreq.route_list,
    ("GET", "/api/help/one"): helpreq.route_one,
    ("POST", "/api/help/raise"): helpreq.route_raise,
    ("POST", "/api/help/give"): helpreq.route_give,
    ("POST", "/api/help/confirm"): helpreq.route_confirm,
    ("POST", "/api/help/spend"): helpreq.route_spend,
    ("GET", "/api/registers"): registers.route_list,
    ("POST", "/api/registers/save"): registers.route_save,
    ("POST", "/api/registers/remove"): registers.route_remove,
    ("POST", "/api/registers/checkin"): registers.route_checkin,
    ("GET", "/api/board"): board.route_list,
    ("POST", "/api/board/post"): board.route_post,
    ("POST", "/api/board/remove"): board.route_remove,
    ("POST", "/api/board/rsvp"): board.route_rsvp,
    ("GET", "/api/business"): business.route_list,
    ("GET", "/api/business/one"): business.route_one,
    ("GET", "/api/business/start"): business.route_start,
    ("GET", "/api/business/photo"): business.route_photo,
    ("POST", "/api/business/photo"): business.route_photo_add,
    ("POST", "/api/business/save"): business.route_save,
    ("POST", "/api/business/pause"): business.route_pause,
    ("POST", "/api/business/remove"): business.route_remove,
    ("POST", "/api/business/recommend"): business.route_recommend,
    ("GET", "/api/villages"): villages.route_list,
    ("GET", "/api/tree"): tree.route_tree,
    ("POST", "/api/tree/request"): tree.route_request,
    ("GET", "/api/birthdays"): villages.route_birthdays_today,
    ("GET", "/api/village"): villages.route_one,
    ("GET", "/api/admins"): admin.route_our_admins,
    ("GET", "/api/mentoring"): mentoring.route_list,
    ("POST", "/api/mentoring/request"): mentoring.route_request,
    ("POST", "/api/mentoring/answer"): mentoring.route_answer,
    ("POST", "/api/mentoring/note"): mentoring.route_note,
    ("POST", "/api/mentoring/close"): mentoring.route_close,
    ("GET", "/api/matrimony/mine"): matrimony.route_mine,
    ("POST", "/api/matrimony/save"): matrimony.route_save,
    ("POST", "/api/matrimony/hide"): matrimony.route_hide,
    ("GET", "/api/matrimony/browse"): matrimony.route_browse,
    ("GET", "/api/matrimony/view"): matrimony.route_view,
    ("POST", "/api/matrimony/interest"): matrimony.route_interest,
    ("GET", "/api/matrimony/queue"): matrimony.route_queue,
    ("POST", "/api/matrimony/review"): matrimony.route_review,
    ("GET", "/api/matrimony/parents"): matrimony.route_parents,      # checks it's a matrimony admin
    ("POST", "/api/matrimony/parents"): matrimony.route_set_parents,
}
ADMINS = {
    ("GET", "/api/admin/members"): admin.route_members,
    ("POST", "/api/admin/role"): admin.route_set_role,
    ("GET", "/api/admin/audit"): admin.route_audit,
    ("POST", "/api/admin/link"): admin.route_link,
    ("GET", "/api/admin/lookup"): admin.route_lookup,
    ("POST", "/api/admin/invite"): invites.route_create,
    ("GET", "/api/admin/feedback"): community.route_list,
    ("POST", "/api/admin/feedback/done"): community.route_close,
    ("GET", "/api/admin/tree"): tree.route_tree,
    ("POST", "/api/admin/tree/link"): tree.route_link,
    ("POST", "/api/admin/tree/move"): tree.route_move,
    ("POST", "/api/admin/tree/forefather"): tree.route_forefather,
    ("GET", "/api/admin/tree/log"): tree.route_log,
    ("POST", "/api/admin/tree/undo"): tree.route_undo,
    ("GET", "/api/admin/tree/requests"): tree.route_requests,
    ("POST", "/api/admin/tree/answer"): tree.route_answer,
    ("POST", "/api/admin/help/review"): helpreq.route_review,
    ("POST", "/api/admin/help/close"): helpreq.route_close,
    ("GET", "/api/admin/board"): board.route_pending,
    ("GET", "/api/admin/volunteers"): registers.route_volunteers_waiting,
    ("GET", "/api/admin/business-suggestions"): business.route_suggestions,
    ("POST", "/api/admin/volunteers/approve"): registers.route_approve_volunteer,
    ("POST", "/api/admin/board/review"): board.route_review,
    ("POST", "/api/admin/village"): villages.route_save,
    ("GET", "/api/admin/birthdays"): villages.route_birthdays,
    ("POST", "/api/admin/matrimony-admin"): matrimony.route_set_reviewer,
    ("GET", "/api/admin/matrimony-admins"): matrimony.route_reviewers,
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
            m, err = auth.require_member(event, roles=common.ADMIN_ROLES)
            return err or ADMINS[key](event, m)
        return common.response(404, {"error": "Not found."})
    except Exception:  # noqa: BLE001
        common.log.exception("unhandled error on %s %s", *key)
        return common.response(500, {"error": "Something went wrong. Please try again."})
