"""Mentoring: a student asks someone in the community to guide them; the mentor accepts and takes responsibility.

- A student (or their family) searches anyone in the directory and sends a request with what they need help with.
- Only the person asked, once they have a login, can accept or decline. Accepting is a promise: the mentor agrees
  to guide the student, to keep it respectful, and to tell the family or an admin if anything worries them.
- After acceptance both sides see each other's number, the mentor keeps short notes of each talk, and either side
  can close it with a note. Admins see every mentoring pair so nobody is left without help.
"""
from __future__ import annotations

import secrets

from boto3.dynamodb.conditions import Key

from . import common, directory

PK = "mentor"
PROMISE = ("I will guide this student with care, keep our talks respectful and private, and tell their family or an "
           "admin if anything worries me.")
STATUSES = ("pending", "accepted", "declined", "closed", "withdrawn")


def _t():
    return common.app_table()


def _all() -> list[dict]:
    items, kw = [], {"KeyConditionExpression": Key("pk").eq(PK)}
    while True:
        r = _t().query(**kw)
        items += r.get("Items", [])
        if "LastEvaluatedKey" not in r:
            return items
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def _login_of(pid: str) -> dict | None:
    from .admin import _all_members
    for m in _all_members():
        if m.get("person_id") == pid and m.get("role") in common.APPROVED_ROLES:
            return m
    return None


def _is_student_side(member: dict, row: dict, d: dict) -> bool:
    p = d["people"].get(row.get("student_pid", "")) or {}
    return _own_family(member, p) or row.get("created_by") == member.get("phone")


def _own_family(member: dict, p: dict) -> bool:
    """The person themselves or their own family (an admin's powers don't count here)."""
    if not p or member.get("role") not in common.APPROVED_ROLES:
        return False
    return member.get("person_id") == p.get("id") or (bool(member.get("household_id")) and member["household_id"] == p.get("household_id"))


def _is_mentor(member: dict, row: dict) -> bool:
    return bool(member.get("person_id")) and member["person_id"] == row.get("mentor_pid")


def _out(d: dict, row: dict, member: dict) -> dict:
    s = d["people"].get(row.get("student_pid", "")) or {}
    m = d["people"].get(row.get("mentor_pid", "")) or {}
    out = {k: row.get(k) for k in ("id", "status", "topic", "message", "created_at", "answered_at", "answer_note",
                                   "closed_at", "close_note", "promise", "notes")}
    out.update(student={"id": s.get("id"), "no": s.get("no"), "name": s.get("full_name"), "name_en": s.get("full_name_en")},
               mentor={"id": m.get("id"), "no": m.get("no"), "name": m.get("full_name"), "name_en": m.get("full_name_en")},
               i_am_mentor=_is_mentor(member, row), i_am_student=_is_student_side(member, row, d))
    out["notes"] = list(row.get("notes") or [])
    if row.get("status") in ("accepted", "closed"):
        # both sides agreed: each sees the other's number
        out["student_contact"] = row.get("student_contact")
        out["mentor_contact"] = row.get("mentor_contact")
    return out


def route_list(event: dict, member: dict) -> dict:
    d = directory.load()
    rows = _all()
    admin = common.is_admin(member)
    mine = [r for r in rows if _is_mentor(member, r) or _is_student_side(member, r, d)]
    # the student is the member or someone in their own family
    own = [d["people"][member["person_id"]]] if member.get("person_id") in d["people"] else []
    own += [p for p in directory.family_of(d, member.get("household_id") or "") if p["id"] != member.get("person_id")]
    family = [{"id": p["id"], "name": p.get("full_name")} for p in own if not p.get("is_deceased")]
    mine.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    out = {"items": [_out(d, r, member) for r in mine], "family": family, "promise": PROMISE}
    if admin:
        # admins see only who is paired with whom and how it stands, never the talks or numbers
        out["all"] = [{k: v for k, v in _out(d, r, member).items() if k in ("id", "status", "topic", "created_at", "student", "mentor")}
                      for r in sorted(rows, key=lambda r: r.get("created_at", ""), reverse=True)
                      if r.get("status") in ("pending", "accepted")]
    return common.response(200, out)


def route_request(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    d = directory.load()
    student, mentor = d["people"].get(str(data.get("student_pid", ""))), d["people"].get(str(data.get("mentor_pid", "")))
    if not student or not mentor:
        return common.response(400, {"error": "Please choose the student and the person to ask."})
    if not _own_family(member, student):
        return common.response(403, {"error": "You can ask only for yourself or someone in your own family."})
    if student["id"] == mentor["id"] or mentor.get("is_deceased"):
        return common.response(400, {"error": "Please choose someone else to ask."})
    topic = str(data.get("topic", "")).strip()[:120]
    message = str(data.get("message", "")).strip()[:1000]
    if not topic or not message:
        return common.response(400, {"error": "Please say what you need help with and write a short message."})
    login = _login_of(mentor["id"])
    if not login:
        return common.response(400, {"error": "This person hasn't joined the website yet, so they can't answer. "
                                              "Please ask their family to sign up, or choose someone else."})
    for r in _all():
        if r.get("student_pid") == student["id"] and r.get("mentor_pid") == mentor["id"] and r.get("status") in ("pending", "accepted"):
            return common.response(400, {"error": "There is already an open request to this person."})
    if common.hit_limit(f"mentreq#{member['phone']}", 10, 86400):
        return common.response(429, {"error": "That's a lot of requests for one day. Please try again tomorrow."})
    now = common.now_utc().isoformat()
    rid = secrets.token_hex(6)
    _t().put_item(Item={"pk": PK, "sk": rid, "id": rid, "student_pid": student["id"], "mentor_pid": mentor["id"],
                        "topic": topic, "message": message, "status": "pending", "created_at": now,
                        "created_by": member["phone"], "student_contact": member["phone"], "notes": []})
    common.audit(member["phone"], "mentor_request", mentor["id"], student=student["id"])
    return common.response(200, {"ok": True, "id": rid})


def _row(rid: str) -> dict | None:
    return _t().get_item(Key={"pk": PK, "sk": rid}).get("Item") if rid else None


def route_answer(event: dict, member: dict) -> dict:
    """The mentor accepts (taking responsibility) or declines (with a kind note)."""
    data = common.body_of(event)
    row = _row(str(data.get("id", "")))
    if not row or not _is_mentor(member, row):
        return common.response(404, {"error": "Not found."})
    if row.get("status") != "pending":
        return common.response(400, {"error": "This request was already answered."})
    note = str(data.get("note", "")).strip()[:500]
    now = common.now_utc().isoformat()
    if data.get("decision") == "accept":
        if data.get("promise") is not True:
            return common.response(400, {"error": "Please tick the promise to accept."})
        row.update(status="accepted", promise=PROMISE, mentor_contact=member["phone"], responsible=member["phone"])
    elif data.get("decision") == "decline":
        if not note:
            return common.response(400, {"error": "Please add a short note for the student (for example, who could help instead)."})
        row["status"] = "declined"
    else:
        return common.response(400, {"error": "Bad request."})
    row.update(answered_at=now, answer_note=note)
    _t().put_item(Item=row)
    common.audit(member["phone"], f"mentor_{row['status']}", row["student_pid"])
    return common.response(200, {"item": _out(directory.load(), row, member)})


def route_note(event: dict, member: dict) -> dict:
    """Either side notes a talk (date and a line on what was discussed)."""
    data = common.body_of(event)
    row = _row(str(data.get("id", "")))
    d = directory.load()
    if not row or not (_is_mentor(member, row) or _is_student_side(member, row, d)):
        return common.response(404, {"error": "Not found."})
    if row.get("status") != "accepted":
        return common.response(400, {"error": "Notes can be added only while mentoring is going on."})
    text = str(data.get("note", "")).strip()[:500]
    if not text:
        return common.response(400, {"error": "Please write the note."})
    notes = list(row.get("notes") or [])[-49:]
    notes.append({"at": common.now_utc().isoformat(), "by": "mentor" if _is_mentor(member, row) else "student", "text": text})
    row["notes"] = notes
    _t().put_item(Item=row)
    return common.response(200, {"item": _out(d, row, member)})


def route_close(event: dict, member: dict) -> dict:
    """Close (either side, or an admin) with a note; the student side can withdraw a request not yet answered."""
    data = common.body_of(event)
    row = _row(str(data.get("id", "")))
    d = directory.load()
    if not row:
        return common.response(404, {"error": "Not found."})
    student, mentor, admin = _is_student_side(member, row, d), _is_mentor(member, row), common.is_admin(member)
    if not (student or mentor or admin):
        return common.response(404, {"error": "Not found."})
    note = str(data.get("note", "")).strip()[:500]
    if row.get("status") == "pending" and student:
        row["status"] = "withdrawn"
    elif row.get("status") == "accepted":
        if not note:
            return common.response(400, {"error": "Please add a short closing note (what was achieved, or why it ended)."})
        row["status"] = "closed"
    else:
        return common.response(400, {"error": "This can't be closed now."})
    row.update(closed_at=common.now_utc().isoformat(), close_note=note, closed_by=member["phone"])
    _t().put_item(Item=row)
    common.audit(member["phone"], f"mentor_{row['status']}", row["student_pid"])
    return common.response(200, {"item": _out(d, row, member)})
