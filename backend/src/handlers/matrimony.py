"""Matrimony: open only to families with someone of marrying age, privacy first.

Rules (docs/MATRIMONY.md):
- Only an unmarried man of 23+ or woman of 21+, and that person's own father and mother, see matrimony at all.
- To start, the family fills in a full bio data (date of birth, height, education, work, city, family, what they
  are looking for, and the number to call). A matrimony admin checks each bio data before it shows.
- Families browse only once their own bio data is approved, and only profiles of the other gender.
- First view shows first name, age, height, education, work, city, native village and (if chosen) gotra:
  no surname, no photo, no number, no address. Contact is shared only after both sides accept an interest.
- Same gotra, or the same family line (surname + native village), is flagged so families can decide.
- One tap hides a profile; deleting removes it and its interests. Every view is logged and the owner sees who.
- Matrimony admins: the super admin, plus members the super admin names (aim: 2-3, at least one woman).
"""
from __future__ import annotations

import re
import secrets
from datetime import date

from boto3.dynamodb.conditions import Key

from . import auth, common, directory, matching
from .tree import _key

MIN_AGE = {"M": 23, "F": 21}
TEXT = {"education": 200, "work": 200, "city": 80, "gotra": 60, "about": 1000, "looking_for": 600,
        "family_note": 600, "contact_name": 80, "father_name": 120, "mother_name": 120, "siblings": 300,
        "birth_time": 20, "birth_place": 80, "income": 60, "diet": 40}
REQUIRED = ("education", "work", "city", "about", "looking_for", "family_note", "contact_name", "father_name",
            "mother_name")
STATUSES = {"pending", "approved", "rejected", "hidden"}
SINGLE = {"unmarried", "single", ""}


def _t():
    return common.app_table()


def _get(pid: str) -> dict | None:
    return _t().get_item(Key={"pk": "mat", "sk": pid}).get("Item") if pid else None


def _q(pk: str) -> list[dict]:
    items, kw = [], {"KeyConditionExpression": Key("pk").eq(pk)}
    while True:
        r = _t().query(**kw)
        items += r.get("Items", [])
        if "LastEvaluatedKey" not in r:
            return items
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def is_reviewer(m: dict | None) -> bool:
    return bool(m) and (common.is_super(m) or (bool(m.get("matrimony_admin")) and m.get("role") in common.APPROVED_ROLES))


def _age_on(birth_date: str | None, birth_year) -> int | None:
    today = common.now_utc().date()
    if birth_date and re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(birth_date)):
        try:
            b = date.fromisoformat(str(birth_date))
            return today.year - b.year - ((today.month, today.day) < (b.month, b.day))
        except ValueError:
            pass
    try:
        return today.year - int(birth_year)
    except (TypeError, ValueError):
        return None


def _age(birth_year) -> int | None:
    return _age_on(None, birth_year)


def person_age(p: dict) -> int | None:
    return _age_on(p.get("birth_date"), p.get("birth_year"))


def eligible(p: dict) -> bool:
    """Unmarried, alive, and of marrying age as the family decided (men 23+, women 21+)."""
    if not p or p.get("is_deceased") or p.get("gender") not in MIN_AGE:
        return False
    if (p.get("marital_status") or "").lower() not in SINGLE:
        return False
    a = person_age(p)
    return a is not None and a >= MIN_AGE[p["gender"]]


def _set_parents() -> dict:
    """Parents an admin set by hand (person id -> parent ids); they replace the guess from names."""
    return {row["sk"]: list(row.get("parents") or []) for row in _q("matparents")}


def parents_of(d: dict, pid: str, by_hand: dict | None = None) -> list[str]:
    """The person's own father and mother: as an admin set them, or else from the family list (the man whose own
    name is their father's name, and his wife; a son or daughter of the head with no name match hangs under the head)."""
    by_hand = _set_parents() if by_hand is None else by_hand
    if pid in by_hand:
        return [x for x in by_hand[pid] if x in d["people"]]
    return _guess_parents(d, pid)


def _guess_parents(d: dict, pid: str) -> list[str]:
    """Father and mother from the printed family rows: names and relations as printed, not later spelling fixes."""
    from .tree import _rel, is_wife_rel
    lv = directory.link_value
    p = d["people"].get(pid) or {}
    fam = directory.family_of(d, p.get("household_id", ""))
    if not fam:
        return []
    rel = _rel(p)
    if rel.startswith("self"):   # the head: their own father and mother, if listed in the family
        return [c["id"] for c in fam if _rel(c) == "father"][:1] + [c["id"] for c in fam if _rel(c) == "mother"][:1]
    if is_wife_rel(p) or rel in ("father", "mother"):
        return []
    want_father = _key(lv(p, "father_or_husband"))
    father = None
    if want_father:
        for c in fam:
            if c["id"] != pid and lv(c, "gender") != "F" and want_father in (_key(lv(c, "first_name")), _key(c.get("first_name"))):
                father = c
                break
    if not father and rel in ("son", "daughter"):
        father = fam[0] if fam[0]["id"] != pid else None
    if not father:
        return []
    out = [father["id"]]
    fkeys = {_key(lv(father, "first_name")), _key(father.get("first_name"))}
    for c in fam:
        if c["id"] not in (pid, father["id"]) and lv(c, "gender") == "F" and _key(lv(c, "father_or_husband")) in fkeys \
                and (is_wife_rel(c) or (_rel(c) == "mother" and father is not fam[0])):
            out.append(c["id"])
            break
    if len(out) == 1 and father is fam[0]:
        out += [c["id"] for c in fam if _rel(c) == "wife"][:1]
    return out


def _manages(member: dict, p: dict) -> bool:
    """Only the person themselves or their own father or mother can put someone on matrimony."""
    if member.get("role") not in common.APPROVED_ROLES or not member.get("person_id") or not p:
        return False
    if member["person_id"] == p.get("id"):
        return True
    return member["person_id"] in parents_of(directory.load(), p.get("id", ""))


def eligible_for(member: dict, d: dict | None = None) -> list[dict]:
    """People this login may put on matrimony: themselves, or their own children, if eligible."""
    d = d or directory.load()
    me = member.get("person_id")
    if not me or member.get("role") not in common.APPROVED_ROLES:
        return []
    mine = d["people"].get(me) or {}
    out = [mine] if eligible(mine) else []
    by_hand = _set_parents()
    # children in the same family, plus any child an admin linked to this parent by hand (they may live apart)
    cands = {c["id"]: c for c in directory.family_of(d, mine.get("household_id", ""))}
    cands.update({cid: d["people"][cid] for cid, par in by_hand.items() if me in par and cid in d["people"]})
    for c in cands.values():
        if c["id"] != me and eligible(c) and me in parents_of(d, c["id"], by_hand):
            out.append(c)
    return out


def why_not(member: dict, d: dict) -> list[str]:
    """Plain reasons why this login doesn't see matrimony, so nobody is left wondering."""
    me = d["people"].get(member.get("person_id") or "")
    if not me:
        return ["not_linked"]
    out = []
    status = (me.get("marital_status") or "").lower()
    if status not in SINGLE:
        out.append(f"status_{status}")
    elif me.get("gender") not in MIN_AGE:
        out.append("no_gender")
    else:
        a = person_age(me)
        if a is None:
            out.append("no_birth")
        elif a < MIN_AGE[me["gender"]]:
            out.append(f"too_young_{me['gender']}")
    out.append("no_child")   # and no son or daughter of marrying age linked to them as a parent
    return out


def can_see(member: dict) -> bool:
    return is_reviewer(member) or bool(eligible_for(member)) or bool(_my_profiles(member))


def _my_profiles(member: dict) -> list[dict]:
    d = directory.load()
    out = []
    for prof in _q("mat"):
        p = d["people"].get(prof["sk"])
        if p and _manages(member, p):
            out.append(prof)
    return out


def _can_browse(member: dict) -> bool:
    d = directory.load()
    return is_reviewer(member) or any(_live(d, p) for p in _my_profiles(member))


def _by_ref(ref: str) -> dict | None:
    """Profiles are known to other families only by a random reference, never the directory person id."""
    if not ref:
        return None
    return next((prof for prof in _q("mat") if prof.get("ref") == ref), None)


def _live(d: dict, prof: dict | None) -> bool:
    """Approved, and the person is still unmarried and of age (a later marriage or engagement takes it down)."""
    return bool(prof) and prof.get("status") == "approved" and eligible(d["people"].get(prof["sk"]) or {})


def _family_line(d: dict, pid: str) -> tuple[str, str]:
    p = d["people"].get(pid) or {}
    h = d["households"].get(p.get("household_id", ""), {})
    return (p.get("surname") or "", h.get("native_place_id") or "")


def _card(d: dict, prof: dict, full: bool = False) -> dict:
    p = d["people"].get(prof["sk"]) or {}
    h = d["households"].get(p.get("household_id", ""), {})
    out = {
        "id": prof.get("ref") or "", "first_name": p.get("first_name") or (p.get("full_name") or "").split(" ")[-1],
        "gender": p.get("gender"), "age": _age_on(prof.get("birth_date"), prof.get("birth_year") or p.get("birth_year")),
        "height_cm": prof.get("height_cm"), "education": prof.get("education"), "work": prof.get("work"),
        "city": prof.get("city"), "native": directory.place_label(d, h.get("native_place_id")),
        "gotra": prof.get("gotra") if prof.get("show_gotra") else None, "status": prof.get("status"),
    }
    if full:
        out.update({k: prof.get(k) for k in ("about", "looking_for", "family_note", "siblings", "birth_time",
                                              "birth_place", "income", "diet")})
    return out


# --- members -------------------------------------------------------------------------------------

def route_mine(event: dict, member: dict) -> dict:
    d = directory.load()
    mine = []
    for prof in _my_profiles(member):
        pid = prof["sk"]
        views = sorted(_q(f"matview#{pid}"), key=lambda v: v["sk"], reverse=True)[:100]
        incoming = [i for i in _q(f"matint#{pid}") if i.get("status") != "withdrawn"]
        outgoing = [i for i in _q(f"matout#{pid}") if i.get("status") != "withdrawn"]
        mine.append({
            **_card(d, prof, full=True), "person_id": pid, "person_name": (d["people"].get(pid) or {}).get("full_name"),
            "show_gotra": bool(prof.get("show_gotra")), "gotra_value": prof.get("gotra"),
            "birth_year": prof.get("birth_year"), "contact_name": prof.get("contact_name"),
            "contact_phone": prof.get("contact_phone"), "review_note": prof.get("review_note"),
            "father_name": prof.get("father_name"), "mother_name": prof.get("mother_name"),
            "birth_date": prof.get("birth_date"),
            "views": [{"at": v["sk"].split("#")[0], "by": _card(d, {"sk": v.get("viewer_pid", "")}).get("first_name") if v.get("viewer_pid") else "A matrimony admin"} for v in views],
            "incoming": [_interest_out(d, i, i["sk"], pid) for i in incoming],
            "outgoing": [_interest_out(d, i, i["sk"], pid) for i in outgoing],
        })
    family = [{"id": p["id"], "name": p.get("full_name"), "gender": p.get("gender"), "age": person_age(p),
               "birth_date": p.get("birth_date") or "", "self": p["id"] == member.get("person_id")}
              for p in eligible_for(member, d)]
    return common.response(200, {"visible": can_see(member), "why_not": [] if family or mine else why_not(member, d),
                                 "profiles": mine, "family": family,
                                 "can_browse": _can_browse(member), "reviewer": is_reviewer(member),
                                 "min_age": MIN_AGE, "required": list(REQUIRED)})


def _interest_out(d: dict, row: dict, other_pid: str, my_pid: str) -> dict:
    other = _get(other_pid) or {"sk": other_pid}
    out = {"profile": _card(d, other), "status": row.get("status"), "at": row.get("at"), "mine": my_pid}
    if row.get("status") == "accepted" and other.get("status") in ("approved", "hidden"):
        out["contact"] = {"name": other.get("contact_name"), "phone": other.get("contact_phone")}
    return out


def route_save(event: dict, member: dict) -> dict:
    """Add or change a bio data. Every part of the bio data is needed before it goes for a check."""
    data = common.body_of(event)
    d = directory.load()
    pid = str(data.get("person_id", ""))
    p = d["people"].get(pid)
    old = _get(pid) or {}
    if not p or not _manages(member, p):
        return common.response(403, {"error": "Only the person, or their own father or mother, can add a bio data."})
    if p.get("gender") not in MIN_AGE:
        return common.response(400, {"error": "Please set this person's gender on their profile first."})
    if not old and not eligible(p):
        return common.response(400, {"error": "Matrimony is for unmarried men of 23+ and women of 21+. Please check the profile's date of birth and marital status."})
    own = member.get("person_id") == pid
    if not own and data.get("consent") is not True:
        return common.response(400, {"error": "Please confirm that they have agreed to be on matrimony."})
    bd = str(data.get("birth_date") or p.get("birth_date") or "")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", bd):
        return common.response(400, {"error": "Please give the full date of birth (day, month and year)."})
    age = _age_on(bd, None)
    if age is None:
        return common.response(400, {"error": "Please give the full date of birth (day, month and year)."})
    if age < MIN_AGE[p["gender"]]:
        return common.response(400, {"error": f"Matrimony here starts at {MIN_AGE[p['gender']]} for {'men' if p['gender'] == 'M' else 'women'}."})
    phone = common.phone_digits(str(data.get("contact_phone", "")))
    if not phone:
        return common.response(400, {"error": "Please give the number families should call once both sides agree."})
    try:
        height = int(data.get("height_cm") or 0) or None
    except (TypeError, ValueError):
        height = None
    if height is None or not 120 <= height <= 230:
        return common.response(400, {"error": "Please give the height in centimetres (e.g. 170)."})
    texts = {k: re.sub(r"\s+", " ", str(data.get(k, "") or "")).strip()[:n] for k, n in TEXT.items()}
    missing = [k for k in REQUIRED if not texts[k]]
    if missing:
        return common.response(400, {"error": "Please fill in every part of the bio data.", "missing": missing})
    now = common.now_utc().isoformat()
    item = {
        **old, **texts, "pk": "mat", "sk": pid, "ref": old.get("ref") or secrets.token_hex(8), "birth_date": bd, "birth_year": int(bd[:4]), "height_cm": height,
        "contact_phone": phone, "show_gotra": bool(data.get("show_gotra")), "updated_at": now,
        "updated_by": member["phone"], "created_by": old.get("created_by", member["phone"]),
        "created_at": old.get("created_at", now), "consent_by": member["phone"] if not own else None,
        "self_joined": own or old.get("self_joined", False),
        # any change is checked again before it shows
        "status": "pending",
    }
    _t().put_item(Item=item)
    common.audit(member["phone"], "matrimony_saved", pid)
    return common.response(200, {"ok": True, "status": "pending"})


def route_hide(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    pid = str(data.get("person_id", ""))
    prof, p = _get(pid), directory.load()["people"].get(pid)
    if not prof or not p or not _manages(member, p):
        return common.response(404, {"error": "Not found."})
    if data.get("delete"):
        for pk, mirror in ((f"matint#{pid}", "matout#"), (f"matout#{pid}", "matint#")):
            for row in _q(pk):
                _t().delete_item(Key={"pk": pk, "sk": row["sk"]})
                _t().delete_item(Key={"pk": f"{mirror}{row['sk']}", "sk": pid})
        for row in _q(f"matview#{pid}"):
            _t().delete_item(Key={"pk": f"matview#{pid}", "sk": row["sk"]})
        _t().delete_item(Key={"pk": "mat", "sk": pid})
        common.audit(member["phone"], "matrimony_deleted", pid)
        return common.response(200, {"ok": True, "deleted": True})
    hide = bool(data.get("hide"))
    if hide:
        prof["status"] = "hidden"
    elif prof.get("status") == "hidden":
        prof["status"] = "pending"  # shown again only after a fresh check
    _t().put_item(Item=prof)
    common.audit(member["phone"], "matrimony_hidden" if hide else "matrimony_unhidden", pid)
    return common.response(200, {"ok": True, "status": prof["status"]})


def route_browse(event: dict, member: dict) -> dict:
    if not _can_browse(member):
        return common.response(403, {"error": "Matrimony profiles are shown only to families who have an approved profile here."})
    qs = common.query_of(event)
    d = directory.load()
    mine = _my_profiles(member)
    genders = {(d["people"].get(m["sk"]) or {}).get("gender") for m in mine if _live(d, m)}
    want = {"M": "F", "F": "M"}
    show = {want[g] for g in genders if g in want} or ({"M", "F"} if is_reviewer(member) else set())
    if qs.get("gender") in show:
        show = {qs["gender"]}
    try:
        lo, hi = int(qs.get("min_age") or 0), int(qs.get("max_age") or 200)
    except ValueError:
        lo, hi = 0, 200
    text = (qs.get("q") or "").strip().lower()[:60]
    mine_ids = {m["sk"] for m in mine}
    out = []
    for prof in _q("mat"):
        if not _live(d, prof) or prof["sk"] in mine_ids:
            continue
        c = _card(d, prof)
        if c["gender"] not in show or c["age"] is None or not lo <= c["age"] <= hi:
            continue
        if text and not matching.match(" ".join(str(x or "") for x in (
                c.get("education"), c.get("work"), c.get("city"), *(c.get("native") or {}).values())), text):
            continue
        out.append(c)
    out.sort(key=lambda c: c["age"] or 0)
    return common.response(200, {"profiles": out})


def _viewer_pid(member: dict, d: dict, target_gender: str | None) -> str | None:
    for m in _my_profiles(member):
        if _live(d, m) and (d["people"].get(m["sk"]) or {}).get("gender") != target_gender:
            return m["sk"]
    return None


def route_view(event: dict, member: dict) -> dict:
    if not _can_browse(member):
        return common.response(403, {"error": "Matrimony profiles are shown only to families who have an approved profile here."})
    prof = _by_ref(common.query_of(event).get("id", ""))
    d = directory.load()
    reviewer = is_reviewer(member)
    if not prof or (not _live(d, prof) and not reviewer):
        return common.response(404, {"error": "This profile is not available."})
    pid = prof["sk"]
    target = d["people"].get(pid) or {}
    viewer_pid = _viewer_pid(member, d, target.get("gender"))
    if not viewer_pid and not reviewer:
        return common.response(403, {"error": "Matrimony profiles are shown only to families who have an approved profile here."})
    now = common.now_utc().isoformat()
    _t().put_item(Item={"pk": f"matview#{pid}", "sk": f"{now}#{member['phone'][-4:]}", "viewer_pid": viewer_pid,
                        "phone": member["phone"]})
    common.audit(member["phone"], "matrimony_viewed", pid)
    out = _card(d, prof, full=True)
    warnings = []
    if viewer_pid:
        vprof = _get(viewer_pid) or {}
        if prof.get("gotra") and vprof.get("gotra") and prof["gotra"].strip().lower() == vprof["gotra"].strip().lower():
            warnings.append("same_gotra")
        if _family_line(d, pid) == _family_line(d, viewer_pid) and all(_family_line(d, pid)):
            warnings.append("same_family_line")
        if target.get("household_id") and target["household_id"] == (d["people"].get(viewer_pid) or {}).get("household_id"):
            warnings.append("same_household")
        row = _t().get_item(Key={"pk": f"matint#{pid}", "sk": viewer_pid}).get("Item")
        back = _t().get_item(Key={"pk": f"matint#{viewer_pid}", "sk": pid}).get("Item")
        out["my_interest"] = (row or {}).get("status")
        out["their_interest"] = (back or {}).get("status")
        if "accepted" in ((row or {}).get("status"), (back or {}).get("status")):
            out["contact"] = {"name": prof.get("contact_name"), "phone": prof.get("contact_phone")}
    out.update(warnings=warnings, viewer_pid=viewer_pid, watermark=common.masked(member["phone"]))
    return common.response(200, {"profile": out})


def route_interest(event: dict, member: dict) -> dict:
    """action: send (to another profile), accept / decline (one received), withdraw (either side)."""
    data = common.body_of(event)
    action = str(data.get("action", ""))
    d = directory.load()
    mine = str(data.get("mine", ""))
    me = _get(mine)
    if not me or not _manages(member, d["people"].get(mine) or {}) or not _live(d, me):
        return common.response(403, {"error": "Your profile must be approved first."})
    them = _by_ref(str(data.get("other", "")))   # the other family is known only by its reference
    if not them:
        return common.response(404, {"error": "This profile is not available."})
    other = them["sk"]
    now = common.now_utc().isoformat()
    if action == "send":
        if not _live(d, them):
            return common.response(404, {"error": "This profile is not available."})
        if (d["people"].get(mine) or {}).get("gender") == (d["people"].get(other) or {}).get("gender"):
            return common.response(400, {"error": "Bad request."})
        if common.hit_limit(f"matint#{mine}", 20, 86400):
            return common.response(429, {"error": "That's a lot of interests for one day. Please try again tomorrow."})
        row = {"status": "sent", "at": now, "by": member["phone"]}
        _t().put_item(Item={"pk": f"matint#{other}", "sk": mine, **row})
        _t().put_item(Item={"pk": f"matout#{mine}", "sk": other, **row})
    elif action in ("accept", "decline"):
        got = _t().get_item(Key={"pk": f"matint#{mine}", "sk": other}).get("Item")
        if not got or got.get("status") not in ("sent", "accepted", "declined"):
            return common.response(404, {"error": "No interest to answer."})
        status = "accepted" if action == "accept" else "declined"
        _t().update_item(Key={"pk": f"matint#{mine}", "sk": other}, UpdateExpression="SET #s=:s, answered_at=:t",
                         ExpressionAttributeNames={"#s": "status"}, ExpressionAttributeValues={":s": status, ":t": now})
        _t().update_item(Key={"pk": f"matout#{other}", "sk": mine}, UpdateExpression="SET #s=:s, answered_at=:t",
                         ExpressionAttributeNames={"#s": "status"}, ExpressionAttributeValues={":s": status, ":t": now})
    elif action == "withdraw":
        for pk, sk in ((f"matint#{other}", mine), (f"matout#{mine}", other), (f"matint#{mine}", other), (f"matout#{other}", mine)):
            if _t().get_item(Key={"pk": pk, "sk": sk}).get("Item"):
                _t().update_item(Key={"pk": pk, "sk": sk}, UpdateExpression="SET #s=:s, answered_at=:t",
                                 ExpressionAttributeNames={"#s": "status"}, ExpressionAttributeValues={":s": "withdrawn", ":t": now})
    else:
        return common.response(400, {"error": "Bad request."})
    common.audit(member["phone"], f"matrimony_{action}", other, mine=mine)
    return common.response(200, {"ok": True})


# --- matrimony admins ----------------------------------------------------------------------------

def route_queue(event: dict, member: dict) -> dict:
    if not is_reviewer(member):
        return common.response(403, {"error": "Only matrimony admins can do this."})
    d = directory.load()
    out = []
    for prof in _q("mat"):
        if prof.get("status") == "pending":
            p = d["people"].get(prof["sk"]) or {}
            out.append({**_card(d, prof, full=True), "person_id": prof["sk"], "person_name": p.get("full_name"), "gotra_value": prof.get("gotra"),
                        "contact_name": prof.get("contact_name"), "contact_phone": prof.get("contact_phone"),
                        "self_joined": bool(prof.get("self_joined")), "consent_by": prof.get("consent_by"),
                        "created_by": prof.get("created_by")})
    return common.response(200, {"profiles": out})


def route_review(event: dict, member: dict) -> dict:
    if not is_reviewer(member):
        return common.response(403, {"error": "Only matrimony admins can do this."})
    data = common.body_of(event)
    pid = str(data.get("person_id", ""))
    prof = _get(pid)
    if not prof or prof.get("status") != "pending":
        return common.response(400, {"error": "This profile is not waiting for a check."})
    p = directory.load()["people"].get(pid) or {}
    if _manages(member, p):
        return common.response(403, {"error": "Someone outside the family must check this profile."})
    note = str(data.get("note", "")).strip()[:500]
    if not note:
        return common.response(400, {"error": "Please note what you checked (e.g. called the person or parent)."})
    prof["status"] = "approved" if data.get("decision") == "approve" else "rejected"
    prof.update(review_note=note, reviewed_by=member["phone"], reviewed_at=common.now_utc().isoformat())
    _t().put_item(Item=prof)
    common.audit(member["phone"], f"matrimony_{prof['status']}", pid)
    return common.response(200, {"status": prof["status"]})


def route_set_reviewer(event: dict, admin: dict) -> dict:
    """Super admin names or removes a matrimony admin."""
    if not common.is_super(admin):
        return common.response(403, {"error": "Only the super admin can choose matrimony admins."})
    data = common.body_of(event)
    phone = common.phone_digits(str(data.get("phone", "")))
    m = auth.get_member(phone) if phone else None
    if not m or m.get("role") not in common.APPROVED_ROLES:
        return common.response(404, {"error": "No approved login with that number."})
    m["matrimony_admin"] = bool(data.get("on"))
    _t().put_item(Item=m)
    common.audit(admin["phone"], "matrimony_admin_set", phone, on=m["matrimony_admin"])
    return common.response(200, {"member": auth.public_member(m)})


def route_reviewers(event: dict, admin: dict) -> dict:
    """Who checks bio data now (the super admin always does)."""
    if not common.is_super(admin):
        return common.response(403, {"error": "Only the super admin can choose matrimony admins."})
    d = directory.load()
    out = []
    from .admin import _all_members
    for m in _all_members():
        if m.get("matrimony_admin") and m.get("role") in common.APPROVED_ROLES:
            p = d["people"].get(m.get("person_id") or "") or {}
            out.append({"phone": m["phone"], "name": p.get("full_name") or m.get("claimed_name"), "gender": p.get("gender")})
    return common.response(200, {"reviewers": out})


def route_parents(event: dict, admin: dict) -> dict:
    """Matrimony admins: everyone who qualifies for matrimony now, with the parents found, so missing ones can be set."""
    if not is_reviewer(admin):
        return common.response(403, {"error": "Only matrimony admins can set parents."})
    d = directory.load()
    by_hand = _set_parents()
    out = []
    for p in d["people"].values():
        if eligible(p):
            par = parents_of(d, p["id"], by_hand)
            out.append({"id": p["id"], "no": p.get("no"), "name": p.get("full_name"), "age": person_age(p),
                        "by_hand": p["id"] in by_hand,
                        "parents": [{"id": x, "no": d["people"][x].get("no"), "name": d["people"][x].get("full_name")} for x in par]})
    out.sort(key=lambda r: (len(r["parents"]) >= 2, r.get("no") or 0))
    return common.response(200, {"people": out})


def route_set_parents(event: dict, admin: dict) -> dict:
    """Matrimony admins set a person's father and mother by their numbers (#). An empty list goes back to the guess.
    Nobody can make themselves someone's parent (that would open the person's matrimony to them)."""
    if not is_reviewer(admin):
        return common.response(403, {"error": "Only matrimony admins can set parents."})
    data = common.body_of(event)
    d = directory.load()
    pid = str(data.get("person_id", ""))
    if pid not in d["people"]:
        return common.response(404, {"error": "Not found."})
    if pid == admin.get("person_id") or (admin.get("household_id") and d["people"][pid].get("household_id") == admin["household_id"]):
        return common.response(403, {"error": "You can't set yourself or your own family as parents. Please ask another matrimony admin."})
    nos = [str(x).strip().lstrip("#") for x in (data.get("parent_nos") or []) if str(x).strip()][:2]
    if not nos:
        _t().delete_item(Key={"pk": "matparents", "sk": pid})
        common.audit(admin["phone"], "matrimony_parents_cleared", pid)
        return common.response(200, {"ok": True})
    ids = []
    for n in nos:
        q = d.get("by_no", {}).get(int(n)) if n.isdigit() else None
        qid = q.get("id") if isinstance(q, dict) else q
        if not qid or qid == pid or qid not in d["people"]:
            return common.response(400, {"error": f"No person with number #{n}."})
        q_hh = (d["people"].get(qid) or {}).get("household_id")
        if qid == admin.get("person_id") or (admin.get("household_id") and q_hh == admin["household_id"]):
            return common.response(403, {"error": "You can't set yourself or your own family as parents. Please ask another matrimony admin."})
        ids.append(qid)
    _t().put_item(Item={"pk": "matparents", "sk": pid, "parents": ids, "by": admin["phone"],
                        "at": common.now_utc().isoformat()})
    common.audit(admin["phone"], "matrimony_parents_set", pid, parents=ids)
    return common.response(200, {"ok": True})
