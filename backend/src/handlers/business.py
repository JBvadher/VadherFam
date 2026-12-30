"""Community businesses: a full listing (what, where, when, how to reach, photos) linked to the people who run it.

Rows share the board's "post" partition (kind = "business"), so the admin's approval list is the same one.
  - A member's new listing waits for an admin. An admin's own shows at once.
  - Changing a live listing keeps the old version live; the change waits in `draft` until an admin approves it.
  - The person who added it, the families of its owners, and admins can change it.
  - Photos are small JPEGs kept one per row (pk bizphoto#<id>), served only to approved members.
  - Recommendations are positive only, one per member, with the member's name.
"""
from __future__ import annotations

import base64
import binascii
import os
import re
import time

from boto3.dynamodb.conditions import Attr, Key
from botocore.exceptions import ClientError

from . import common, directory, professions

SUBS = {"shop", "service", "manufacturing", "professional", "contractor", "wholesale", "online", "farming", "other"}
TEXT = {"title": 140, "title_en": 140, "tagline": 160, "body": 3000, "trade": 160, "city": 80, "area": 120, "address": 300,
        "service_area": 200, "contact_name": 80, "hours_note": 160, "member_offer": 300, "hiring_note": 300}
PHONES = ("contact", "contact2", "whatsapp")
# each link must point at the site it says it is, so a listing can't send members somewhere unexpected
LINKS = {"link": None, "instagram": ("instagram.com",), "facebook": ("facebook.com", "fb.com"),
         "youtube": ("youtube.com", "youtu.be"),
         "map_link": ("google.com", "google.co.in", "goo.gl", "openstreetmap.org", "maps.apple.com")}
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
PAYMENTS = {"cash", "upi", "card", "bank", "credit", "emi"}
FEATURES = {"home_delivery", "home_visit", "online_orders", "ships_india", "wholesale", "custom_orders", "emergency",
            "free_quote", "warranty", "repair", "rental", "gst_bill", "parking", "women_run", "home_based", "hiring",
            "trainees", "member_discount"}
FLAGS = {"open_24x7", "by_appointment"}
MAX_OFFERS, MAX_OWNERS, MAX_PHOTOS = 30, 6, 6
PHOTO_BYTES, THUMB_BYTES = 200_000, 12_000
DAY = 86400
# only ordinary host names, and no backslash anywhere: browsers read "\\" as "/", so "https://a.com\\.b.com" opens a.com
URL = re.compile(r"^https://([A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)(?:[/?#][^\s<>\"'\\]*)?\Z")
TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
CONTENT = (*TEXT, *PHONES, *LINKS, "sub", "email", "pincode", "year", "occupations", "days", "open", "close", "payments",
           "features", "offers", "owner_pids", "photos", *sorted(FLAGS))
BUSY = {"error": "Someone else changed this post just now. Please refresh."}


class Invalid(ValueError):
    pass


def _t():
    return common.app_table()


def _query(pk: str, **kw) -> list[dict]:
    items = []
    kw["KeyConditionExpression"] = kw.pop("cond", Key("pk").eq(pk))
    while True:
        r = _t().query(**kw)
        items += r.get("Items", [])
        if "LastEvaluatedKey" not in r:
            return items
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def _get(bid) -> dict | None:
    row = _t().get_item(Key={"pk": "post", "sk": str(bid)}).get("Item") if bid else None
    return row if row and row.get("kind") == "business" and row.get("status") != "removed" else None


def _save(row: dict) -> bool:
    from .board import _save as save
    return save(row)


# --- checking what was typed -----------------------------------------------------------------------

def _choices(v, allowed) -> list[str]:
    if v in (None, ""):
        return []
    if not isinstance(v, list) or any(x not in allowed for x in v):
        raise Invalid("Bad request.")
    return [x for x in allowed if x in v] if isinstance(allowed, tuple) else sorted(set(v))


def clean(data: dict) -> dict:
    out = {}
    for k, limit in TEXT.items():
        s = str(data.get(k) or "").strip()
        s = s if k == "body" else re.sub(r"\s+", " ", s)
        if len(s) > limit:
            raise Invalid(f"Too long (max {limit} characters).")
        out[k] = s
    if not out["title"]:
        raise Invalid("Please give the business name.")
    out["sub"] = str(data.get("sub") or "service")
    if out["sub"] not in SUBS:
        raise Invalid("Please choose what kind of business this is.")
    try:
        out["occupations"] = professions.clean_codes(data.get("occupations"))
    except ValueError as e:
        raise Invalid(str(e)) from e
    for k in PHONES:
        raw = str(data.get(k) or "").strip()
        out[k] = (common.phone_digits(raw) or "") if raw else ""
        if raw and not out[k]:
            raise Invalid("Please check the contact number.")
    for k, hosts in LINKS.items():
        s = str(data.get(k) or "").strip()
        m = URL.match(s) if s and len(s) <= 400 else None
        if s and not m:
            raise Invalid("The link must start with https://")
        host = m.group(1).lower() if m else ""
        if hosts and s and not any(host == h or host.endswith("." + h) for h in hosts):
            raise Invalid(f"That is not a {'Google Maps' if k == 'map_link' else k.capitalize()} link.")
        out[k] = s
    out["email"] = str(data.get("email") or "").strip()[:120]
    if out["email"] and not re.fullmatch(r"[^@\s<>\"']+@[^@\s<>\"']+\.[^@\s<>\"']+", out["email"]):
        raise Invalid("That email address doesn't look right.")
    out["pincode"] = str(data.get("pincode") or "").strip()[:10]
    if out["pincode"] and not re.fullmatch(r"[0-9A-Za-z -]{3,10}", out["pincode"]):
        raise Invalid("Please check the PIN code.")
    year = str(data.get("year") or "").strip()
    if year and not (re.fullmatch(r"\d{4}", year) and 1850 <= int(year) <= common.now_utc().year):
        raise Invalid("Please check the year it started.")
    out["year"] = int(year) if year else ""
    out["days"] = _choices(data.get("days"), DAYS)
    out["payments"] = _choices(data.get("payments"), PAYMENTS)
    out["features"] = _choices(data.get("features"), FEATURES)
    for k in ("open", "close"):
        out[k] = str(data.get(k) or "")
        if out[k] and not TIME.match(out[k]):
            raise Invalid("Please check the opening hours.")
    for k in FLAGS:
        out[k] = bool(data.get(k))
    offers = data.get("offers") or []
    if not isinstance(offers, list) or any(not isinstance(o, dict) for o in offers):
        raise Invalid("Bad request.")
    offers = [{"name": str(o.get("name") or "").strip()[:100], "price": str(o.get("price") or "").strip()[:40]} for o in offers]
    out["offers"] = [o for o in offers if o["name"]][:MAX_OFFERS]
    if not (out["contact"] or out["whatsapp"] or out["link"] or out["email"]):
        raise Invalid("Please say how people can reach you.")
    return out


# --- who runs it -----------------------------------------------------------------------------------

def owners_of(row: dict) -> list[str]:
    return list(row.get("owner_pids") or [x for x in (row.get("owner_pid") or row.get("source_pid"),) if x])


def can_edit(d: dict, row: dict, member: dict) -> bool:
    if common.is_admin(member) or row.get("by") == member["phone"]:
        return True
    return any(p in d["people"] and directory.can_edit_person(member, d["people"][p]) for p in owners_of(row))


def _owners(d: dict, member: dict, data: dict, row: dict | None) -> list[str]:
    raw = data.get("owner_pids")
    if raw is None:
        raw = [data["owner_pid"]] if data.get("owner_pid") else owners_of(row or {})
    if not isinstance(raw, list) or len(raw) > MAX_OWNERS:
        raise Invalid("Bad request.")
    before, out = set(owners_of(row or {})), []
    for pid in dict.fromkeys(str(x) for x in raw):
        p = d["people"].get(pid)
        # someone already on it may stay; adding a person needs the right to edit them
        if pid not in before and (not p or not directory.can_edit_person(member, p)):
            raise PermissionError
        if p:
            out.append(pid)
    return out


# --- photos ----------------------------------------------------------------------------------------

def _jpeg(v, limit: int) -> bytes | None:
    try:
        raw = base64.b64decode(str(v or ""), validate=True)
    except (binascii.Error, ValueError):
        return None
    return raw if raw[:3] == b"\xff\xd8\xff" and len(raw) <= limit else None


def _photo(pid: str) -> dict | None:
    return _t().get_item(Key={"pk": f"bizphoto#{pid}", "sk": "photo"}).get("Item")


def route_photo_add(event: dict, member: dict) -> dict:
    """One photo, already made small by the browser. It is deleted after a day unless a listing uses it."""
    data = common.body_of(event)
    raw, thumb = _jpeg(data.get("data"), PHOTO_BYTES), _jpeg(data.get("thumb"), THUMB_BYTES)
    if not raw or not thumb:
        return common.response(400, {"error": "That photo could not be used. Please try another one."})
    if common.hit_limit(f"bizphoto#{member['phone']}", 60, DAY):
        return common.response(429, {"error": "You have added a lot of photos today. Please try again tomorrow."})
    pid = os.urandom(8).hex()
    _t().put_item(Item={"pk": f"bizphoto#{pid}", "sk": "photo", "data": raw, "thumb": thumb, "by": member["phone"],
                        "ttl": int(time.time()) + DAY})
    return common.response(200, {"id": pid})


def _check_photos(ids, row: dict | None, member: dict) -> list[str]:
    if not isinstance(ids, list) or len(ids) > MAX_PHOTOS:
        raise Invalid(f"At most {MAX_PHOTOS} photos.")
    ids = list(dict.fromkeys(str(x) for x in ids))
    known = set((row or {}).get("photos") or []) | set(((row or {}).get("draft") or {}).get("photos") or [])
    for i in ids:
        if i not in known:
            ph = _photo(i)
            if not ph or ph.get("by") != member["phone"] or ph.get("biz"):
                raise Invalid("One of the photos has expired. Please add it again.")
    return ids


def _settle_photos(before: set, row: dict) -> None:
    """Keep the photos the listing uses; the ones it no longer uses go away by themselves."""
    used = set(row.get("photos") or []) | set((row.get("draft") or {}).get("photos") or [])
    for i in used - before:
        _t().update_item(Key={"pk": f"bizphoto#{i}", "sk": "photo"}, UpdateExpression="SET biz = :b REMOVE #t",
                         ExpressionAttributeNames={"#t": "ttl"}, ExpressionAttributeValues={":b": row["sk"]})
    for i in before - used:
        _t().update_item(Key={"pk": f"bizphoto#{i}", "sk": "photo"}, UpdateExpression="SET #t = :t",
                         ExpressionAttributeNames={"#t": "ttl"}, ExpressionAttributeValues={":t": int(time.time()) + DAY})


def _photos(row: dict) -> set:
    return set(row.get("photos") or []) | set((row.get("draft") or {}).get("photos") or [])


def _set_thumb(row: dict) -> None:
    first = next(iter(row.get("photos") or []), None)
    ph = _photo(first) if first else None
    row["thumb"] = ph["thumb"] if ph else None


def route_photo(event: dict, member: dict) -> dict:
    qs = common.query_of(event)
    row, pid = _get(qs.get("id")), str(qs.get("photo") or "")
    if not row or pid not in _photos(row):
        return common.response(404, {"error": "Not found."})
    public = row.get("status") == "approved" and not row.get("paused") and pid in (row.get("photos") or [])
    if not public and not can_edit(directory.load(), row, member):
        return common.response(404, {"error": "Not found."})
    ph = _photo(pid)
    if not ph:
        return common.response(404, {"error": "Not found."})
    return common.response(200, {"data": base64.b64encode(bytes(ph["data"])).decode()})


# --- shaping ---------------------------------------------------------------------------------------

def out(d: dict, row: dict, member: dict, recs: dict | None = None, full: bool = False) -> dict:
    mine = can_edit(d, row, member)
    r = {k: row.get(k) for k in CONTENT if k != "owner_pids"}
    thumb = row.get("thumb")
    phones = (recs or {}).get(row["sk"], [])
    owners = [d["people"][p] for p in owners_of(row) if p in d["people"]]
    r.update(id=row["sk"], kind="business", status=row.get("status"), created_at=row.get("created_at"),
             updated_at=row.get("updated_at") or row.get("created_at"), paused=bool(row.get("paused")), can_edit=mine,
             by=(d["people"].get(row.get("by_pid") or "") or {}).get("full_name") or "A member",
             thumb=base64.b64encode(bytes(thumb)).decode() if thumb else None,
             owners=[{"id": p["id"], "name": p.get("full_name"), "name_en": p.get("full_name_en")} for p in owners],
             recommends=len(phones), recommended=member["phone"] in phones)
    if mine:
        r.update(review_note=row.get("review_note"), has_draft=bool(row.get("draft")), draft_note=row.get("draft_note"))
    if full:
        r["recommended_by"] = [n for n in (_member_name(d, ph) for ph in phones) if n]
        if mine:
            r["draft"] = row.get("draft")
    return r


def _member_name(d: dict, phone: str) -> str | None:
    m = _t().get_item(Key={"pk": f"member#{phone}", "sk": "member"}).get("Item") or {}
    return (d["people"].get(m.get("person_id") or "") or {}).get("full_name")


def _recs(bid: str | None = None) -> dict:
    cond = Key("pk").eq("bizrec")
    rows = _query("bizrec", cond=cond & Key("sk").begins_with(bid + "|") if bid else cond)
    out_: dict = {}
    for r in rows:
        b, _, ph = r["sk"].rpartition("|")
        out_.setdefault(b, []).append(ph)
    return out_


# --- routes ----------------------------------------------------------------------------------------

def route_list(event: dict, member: dict) -> dict:
    """Every listing the member may see (the page filters them), or one person's with ?person=."""
    person = str(common.query_of(event).get("person") or "")
    d, recs = directory.load(), _recs()
    items = []
    for row in _query("post", ScanIndexForward=False, FilterExpression=Attr("kind").eq("business")):
        if row.get("status") == "removed" or (person and person not in owners_of(row)):
            continue
        if (row.get("status") != "approved" or row.get("paused")) and not can_edit(d, row, member):
            continue
        items.append(out(d, row, member, recs))
    res = {"items": items}
    if not person:   # for "people who do this work", next to the listed businesses
        res["people"] = {t["code"]: t["people"] for t in directory.term_counts(d) if t["people"]}
    return common.response(200, res)


def route_one(event: dict, member: dict) -> dict:
    row = _get(common.query_of(event).get("id"))
    d = directory.load()
    if not row or ((row.get("status") != "approved" or row.get("paused")) and not can_edit(d, row, member)):
        return common.response(404, {"error": "Not found."})
    return common.response(200, {"item": out(d, row, member, _recs(row["sk"]), full=True)})


def route_start(event: dict, member: dict) -> dict:
    """What the form already knows: who it can be linked to, and details from that person's profile."""
    d = directory.load()
    pid = str(common.query_of(event).get("owner") or member.get("person_id") or "")
    p = d["people"].get(pid)
    names = lambda ps: [{"id": x["id"], "name": x.get("full_name"), "name_en": x.get("full_name_en")} for x in ps]
    if not p:   # linked to a family but not yet to a person: they choose who runs it
        mine = directory.family_of(d, member["household_id"]) if member.get("household_id") else []
        return common.response(200, {"family": names(x for x in mine if not x.get("is_deceased")), "prefill": {}})
    if not directory.can_edit_person(member, p):
        return common.response(403, {"error": "You can add a business only for yourself or your own family."})
    h = d["households"].get(p.get("household_id", ""), {})
    family = [x for x in directory.family_of(d, p.get("household_id", "")) if not x.get("is_deceased")] or [p]
    place = directory.place_label(d, h.get("residence_place_id")) or {}
    work = f"{p.get('occupation') or ''} / {p.get('business_name') or ''}"
    # farming and a plain job are on many family lines but are rarely the business being listed
    codes = p.get("occupations") or [c for c in professions.codes_of_text(work) if c in professions.BUSINESS_CODES]
    phone = p.get("mobile") or next(iter(directory.family_phones(d, h, member)), "")
    return common.response(200, {
        "owner": pid, "work_line": p.get("occupation") or "",
        "family": names(family),
        "prefill": {"title": p.get("business_name") or "", "occupations": codes[:professions.MAX_PICKS],
                    "body": p.get("business_details") or "", "contact": phone,
                    "whatsapp": p.get("whatsapp") or "", "city": p.get("work_place") or place.get("name_en") or p.get("city") or ""}})


def save(data: dict, member: dict) -> dict:
    d, admin = directory.load(), common.is_admin(member)
    row = None
    if data.get("id"):
        row = _get(data["id"])
        if not row:
            return common.response(404, {"error": "Not found."})
        if not can_edit(d, row, member):
            return common.response(403, {"error": "Only the family that runs it or an admin can change this."})
    try:
        item = clean(data)
        item["owner_pids"] = _owners(d, member, data, row)
        item["photos"] = _check_photos(data.get("photos") or [], row, member)
    except PermissionError:
        return common.response(403, {"error": "You can add a business only for yourself or your own family."})
    except Invalid as e:
        return common.response(400, {"error": str(e)})
    if common.hit_limit(f"biz#{member['phone']}", 300 if admin else 20, DAY):
        return common.response(429, {"error": "You have posted a lot today. Please try again tomorrow."})
    now = common.now_utc().isoformat()
    before = _photos(row or {})
    if not row:
        row = {"pk": "post", "sk": f"{now}#{os.urandom(3).hex()}", "kind": "business", "by": member["phone"],
               "by_pid": member.get("person_id"), "created_at": now, "status": "approved" if admin else "pending", **item}
        if admin:
            row.update(reviewed_by=member["phone"], review_note="Posted by an admin")
    elif row.get("status") == "approved" and not admin:
        row.update(draft=item, draft_by=member["phone"], draft_at=now, draft_note=None)
    else:
        row.update(item, updated_at=now)
        if admin:   # an admin's save is the reviewed version
            row.update(status="approved", reviewed_by=member["phone"], review_note="", draft=None, draft_note=None)
        else:
            row.update(status="pending", review_note="")
    _set_thumb(row)
    if not _save(row):
        return common.response(409, BUSY)
    _settle_photos(before, row)
    common.audit(member["phone"], "business_changed" if data.get("id") else "posted_business", row["sk"])
    return common.response(200, {"ok": True, "id": row["sk"], "status": "draft" if row.get("draft") else row["status"]})


def route_save(event: dict, member: dict) -> dict:
    return save(common.body_of(event), member)


def route_pause(event: dict, member: dict) -> dict:
    """Closed for a while: hidden from others, and back with one press. Needs no approval."""
    data = common.body_of(event)
    row = _get(data.get("id"))
    if not row:
        return common.response(404, {"error": "Not found."})
    if not can_edit(directory.load(), row, member):
        return common.response(403, {"error": "Only the family that runs it or an admin can change this."})
    row["paused"] = bool(data.get("paused"))
    if not _save(row):
        return common.response(409, BUSY)
    common.audit(member["phone"], "business_paused" if row["paused"] else "business_resumed", row["sk"])
    return common.response(200, {"ok": True, "paused": row["paused"]})


def route_remove(event: dict, member: dict) -> dict:
    row = _get(common.body_of(event).get("id"))
    if not row:
        return common.response(404, {"error": "Not found."})
    if not can_edit(directory.load(), row, member):
        return common.response(403, {"error": "Only the family that runs it or an admin can change this."})
    row.update(status="removed", removed_by=member["phone"], removed_at=common.now_utc().isoformat())
    if not _save(row):
        return common.response(409, BUSY)
    common.audit(member["phone"], "post_removed", row["sk"])
    return common.response(200, {"ok": True})


def route_recommend(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    row = _get(data.get("id"))
    if not row or row.get("status") != "approved" or row.get("paused"):
        return common.response(404, {"error": "Not found."})
    d = directory.load()
    own = row.get("by") == member["phone"] or any(
        p == member.get("person_id") or (d["people"].get(p) or {}).get("household_id") == (member.get("household_id") or "-")
        for p in owners_of(row))
    if own:
        return common.response(400, {"error": "You can't recommend your own family's business."})
    key = {"pk": "bizrec", "sk": f"{row['sk']}|{member['phone']}"}
    if data.get("on"):
        _t().put_item(Item={**key, "at": common.now_utc().isoformat()})
    else:
        _t().delete_item(Key=key)
    return common.response(200, {"item": out(d, row, member, _recs(row["sk"]), full=True)})


# --- admins ----------------------------------------------------------------------------------------

def pending_out(d: dict, row: dict, admin: dict) -> dict:
    """The version waiting for a decision; `is_edit` when a live listing is being changed."""
    shown = {**row, **(row.get("draft") or {})}
    return {**out(d, shown, admin), "status": "pending", "is_edit": bool(row.get("draft")), "ver": int(row.get("ver", 0)),
            "before": {k: row.get(k) for k in CONTENT} if row.get("draft") else None}


def review(row: dict, approve: bool, note: str, admin: dict) -> dict:
    before, now = _photos(row), common.now_utc().isoformat()
    if row.get("draft"):
        if approve:
            row.update(row["draft"], updated_at=now)
        row.update(draft=None, draft_note=None if approve else note)
    else:
        row.update(status="approved" if approve else "rejected", review_note=note)
    row.update(reviewed_by=admin["phone"], reviewed_at=now)
    _set_thumb(row)
    if not _save(row):
        return common.response(409, BUSY)
    _settle_photos(before, row)
    common.audit(admin["phone"], "post_approved" if approve else "post_rejected", row["sk"])
    return common.response(200, {"status": "approved" if approve else "rejected"})


def route_suggestions(event: dict, admin: dict) -> dict:
    """Work lines from the family list that look like a business. Nothing shows to members until an admin
    adds it (after checking with the family)."""
    d = directory.load()
    added = {p for r in _query("post", FilterExpression=Attr("kind").eq("business") & Attr("status").ne("removed"))
             for p in [*owners_of(r), r.get("source_pid")] if p}
    items = []
    for p in d["people"].values():
        if p.get("is_deceased") or p["id"] in added:
            continue
        text = " / ".join(str(p[k]) for k in ("business_name", "business_details", "occupation") if p.get(k))
        codes = [c for c in p.get("occupations") or professions.codes_of_text(text) if c in professions.BUSINESS_CODES]
        if not text and not codes or not (codes or p.get("business_name") or p.get("occupation_type") == "business"):
            continue
        h = d["households"].get(p.get("household_id", ""), {})
        items.append({"person_id": p["id"], "name": p.get("full_name"), "name_en": p.get("full_name_en"), "text": text,
                      "occupations": codes, "residence": directory.place_label(d, h.get("residence_place_id")),
                      "phones": directory.family_phones(d, h, admin)})
    items.sort(key=lambda r: r["name"] or "")
    return common.response(200, {"items": items})
