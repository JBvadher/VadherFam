"""Read side of the directory: search, person pages, map points. Members only.

The whole directory (a few thousand people) is read into memory and cached for a short time,
which keeps search simple and cheap on DynamoDB.

Rows in the directory table:
  PERSON#<id> / PERSON   from the printed list (import) or added on the website (id starts with "W-")
  PERSON#<id> / EDIT     changes made on the website; laid over the PERSON row, never touched by the import
  PERSON#<id> / GEO      map position of the person's own address (when it differs from the household's)
  HH#<id>     / HH, EDIT, GEO   the same for households
  PHONE#<digits> / PHONE numbers printed in the list;  PLACE#  reference data
"""
from __future__ import annotations

import re
import time
from collections import defaultdict

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from . import common, matching, professions
from .translit import loose_key, to_latin

CACHE_SECONDS = 30
_cache: dict = {"at": 0.0, "data": None}
_indexed: dict = {}


def invalidate() -> None:
    _cache.update(at=0.0, data=None)


def _apply(base: dict, edit: dict | None) -> dict:
    out = dict(base)
    for k, v in ((edit or {}).get("fields") or {}).items():
        if v is None or v == "" or v == []:
            out.pop(k, None)
        else:
            out[k] = v
    return out


LINK_FIELDS = ("first_name", "father_or_husband", "relation_en", "gender")


def link_value(p: dict, k: str):
    """The value used to work out family links: the printed book's for printed people, else the current one."""
    return (p.get("_link") or {}).get(k) or p.get(k)


MAX_RESULTS = 2500   # a whole village fits; the page shows them in steps


def _fill_name_parts(p: dict) -> None:
    """People added on the website type one full name ("surname own-name father's-name", the Gujarati order), so
    they group under the right clan in the tree and search without anyone filling in the parts."""
    words = (p.get("full_name") or "").split()
    if not words:
        return
    if not p.get("surname"):
        p["surname"] = words[0]
    if not p.get("first_name") and len(words) >= 2:
        p["first_name"] = words[1]
    if not p.get("father_or_husband") and len(words) >= 3:
        p["father_or_husband"] = words[2]


def _match_latin_surnames(data: dict) -> None:
    """A surname typed in English ("Vadher") joins the clan already written in Gujarati ("વાઢેર"), so the tree,
    filters and the matrimony same-family check see one clan, not two."""
    gu = {}
    for p in data["people"].values():
        sn = p.get("surname") or ""
        if sn and not sn.isascii():
            gu.setdefault(loose_key(to_latin(sn)), sn)
    for p in data["people"].values():
        sn = p.get("surname") or ""
        if sn and sn.isascii() and loose_key(sn) in gu:
            p["surname"] = gu[loose_key(sn)]
            p["search_text"] = search_text(p, data["households"].get(p.get("household_id", ""), {}), data)


def _index(texts: dict) -> matching.Index:
    """Built again only when someone's details changed, not on every reload."""
    if _indexed.get("texts") != texts:
        _indexed.update(texts=texts, index=matching.Index(texts))
    return _indexed["index"]


def load(force: bool = False) -> dict:
    if not force and _cache["data"] and time.time() - _cache["at"] < CACHE_SECONDS:
        return _cache["data"]
    t = common.directory_table()
    items, kwargs = [], {}
    while True:
        page = t.scan(**kwargs)
        items += page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    base_p, base_h, edits, geos = {}, {}, {}, {}
    data = {"people": {}, "households": {}, "places": {}, "phones": defaultdict(list)}
    for it in items:
        pk, kind = str(it.get("pk", "")), it.get("sk")
        if kind == "PERSON":
            base_p[it["id"]] = it
        elif kind == "HH":
            base_h[it["id"]] = it
        elif kind == "EDIT":
            edits[pk] = it
        elif kind == "GEO":
            geos[pk] = it
        elif kind == "PLACE":
            data["places"][it["id"]] = it
        elif pk.startswith("PHONE#"):
            data["phones"][it["household_id"]].append(it.get("display", ""))
    for hid, h in base_h.items():
        h = _apply(h, edits.get(f"HH#{hid}"))
        h["geo"] = geos.get(f"HH#{hid}")
        if h.get("phones"):  # numbers edited on the website replace the printed ones
            data["phones"][hid] = list(h["phones"])
        data["households"][hid] = h
    for hid in data["phones"]:
        data["phones"][hid] = sorted(dict.fromkeys(data["phones"][hid]))
    for pid, p in base_p.items():
        base = p
        p = _apply(p, edits.get(f"PERSON#{pid}"))
        if p.get("removed"):
            continue
        if base.get("source") != "web":   # the printed book decides who is related to whom, not later spelling fixes
            p["_link"] = {k: base.get(k) for k in LINK_FIELDS if base.get(k)}
            if p.get("relation_by_admin"):   # an admin corrected the relation: use it
                for k in ("father_or_husband", "relation_en"):
                    p["_link"].pop(k, None)
        p["geo"] = geos.get(f"PERSON#{pid}")
        _fill_name_parts(p)
        p["search_text"] = search_text(p, data["households"].get(p.get("household_id", ""), {}), data)
        data["people"][pid] = p
    _match_latin_surnames(data)
    nums = person_numbers(base_p)
    for pid, p in data["people"].items():
        p["no"] = nums.get(pid)
    data["index"] = _index({pid: p["search_text"] for pid, p in data["people"].items() if not p.get("is_deceased")})
    data["by_no"] = {p["no"]: pid for pid, p in data["people"].items() if p.get("no")}
    _cache.update(at=time.time(), data=data)
    return data


def person_numbers(base_p: dict) -> dict:
    """Every person gets a short number (1, 2, 3 …) that never changes or gets reused, so admins can find
    and link people quickly. Printed people are numbered first, in list order; people added later follow."""
    t = common.app_table()
    have, kw = {}, {"KeyConditionExpression": Key("pk").eq("pnum")}
    while True:
        r = t.query(**kw)
        have.update({it["sk"]: int(it["no"]) for it in r.get("Items", [])})
        if "LastEvaluatedKey" not in r:
            break
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]
    missing = sorted((pid for pid in base_p if pid not in have), key=lambda pid: (base_p[pid].get("source") == "web", pid))
    nxt = max(have.values(), default=0) + 1
    for pid in missing:
        # claim a number first (one row per number, so two requests can never take the same one) ...
        while True:
            try:
                t.put_item(Item={"pk": "pnumno", "sk": str(nxt), "pid": pid}, ConditionExpression="attribute_not_exists(pk)")
                break
            except ClientError as e:
                if e.response.get("Error", {}).get("Code") != "ConditionalCheckFailedException":
                    raise
                nxt += 1
        # ... then give it to the person, unless another request already numbered them (the claimed number stays unused)
        try:
            t.put_item(Item={"pk": "pnum", "sk": pid, "no": nxt}, ConditionExpression="attribute_not_exists(pk)")
            have[pid] = nxt
        except ClientError as e:
            if e.response.get("Error", {}).get("Code") != "ConditionalCheckFailedException":
                raise
            got = t.get_item(Key={"pk": "pnum", "sk": pid}).get("Item")
            if got:
                have[pid] = int(got["no"])
        nxt += 1
    return have


def search_text(p: dict, h: dict, data: dict) -> str:
    hide = hidden_fields(p)
    p = {k: v for k, v in p.items() if k not in hide}
    name = p.get("full_name") or ""
    name_en = p.get("full_name_en") or to_latin(name)
    native = place_label(data, h.get("native_place_id"))
    parts = [name, name_en, loose_key(name_en), p.get("education"), p.get("education_detail"), p.get("occupation"),
             p.get("occupation_type"), p.get("business_name"), p.get("business_details"), p.get("work_place"),
             *[x for c in p.get("occupations") or [] if c in professions.BY_CODE
               for x in (professions.BY_CODE[c].label_gu, professions.BY_CODE[c].label_en)],
             p.get("address_text"), p.get("city"),
             h.get("residence_text") if h.get("show_address") else "",
             to_latin(h.get("residence_text") or "") if h.get("show_address") else "",
             *[x for pl in [place_label(data, h.get("residence_place_id"))] if pl for x in (pl["name_gu"], pl["name_en"])],
             h.get("city"), p.get("relation_to_head"), p.get("relation_en"),
             native and native["name_gu"], native and native["name_en"]]
    return " ".join(str(x) for x in parts if x).lower()


# --- who may see and change what ---------------------------------------------------------------

def can_edit_household(member: dict, hid: str | None) -> bool:
    if common.is_admin(member):
        return True
    return bool(hid) and member.get("role") == "member" and member.get("household_id") == hid


def can_edit_person(member: dict, p: dict) -> bool:
    if common.is_admin(member):
        return True
    if member.get("role") != "member":
        return False
    return member.get("person_id") == p.get("id") or can_edit_household(member, p.get("household_id"))


# --- shaping -------------------------------------------------------------------------------------

PERSON_FIELDS = ("id", "no", "household_id", "member_no", "full_name", "full_name_en", "surname", "first_name",
                 "father_or_husband", "relation_to_head", "relation_en", "gender", "birth_year", "education",
                 "education_detail", "marital_status", "is_deceased", "occupation", "occupations", "occupation_type",
                 "occupation_from_list", "business_name", "business_details", "work_place", "mobile", "whatsapp",
                 "email", "blood_group", "about", "address_text", "city", "country", "source", "inlaws_text")
PRIVATE_FIELDS = ("birth_date", "anniversary_date", "hide_contact", "hidden", "show_address", "show_contact")
CONTACT_FIELDS = ("mobile", "whatsapp", "email")
# what each "hide" choice removes for people outside the family (admins and the family still see it)
HIDE_GROUPS = {
    "contact": CONTACT_FIELDS,
    "birth": ("birth_year", "birth_date", "anniversary_date"),
    "address": ("address_text",),   # city, state and country always show; only the full address can be hidden
    "work": ("occupation", "occupations", "occupation_type", "occupation_from_list", "business_name", "business_details", "work_place"),
    "education": ("education", "education_detail"),
    "inlaws": ("inlaws_text",),
    "about": ("about",),
}


def hidden_groups(p: dict) -> set[str]:
    groups = set(p.get("hidden") or [])
    if p.get("hide_contact"):
        groups.add("contact")
    return groups


# single details a family can hide one by one (the lock next to each box on the edit form)
HIDEABLE_FIELDS = {f for fs in HIDE_GROUPS.values() for f in fs} | {"blood_group", "marital_status", "father_or_husband",
                                                                    "gender", "full_name_en"}


MINOR_AGE = 20


def _age(p: dict) -> int | None:
    y = str(p.get("birth_date") or "")[:4] or p.get("birth_year")
    try:
        return common.now_utc().year - int(y)
    except (TypeError, ValueError):
        return None


def hidden_fields(p: dict) -> set[str]:
    """What other members don't see. Hidden unless the family chooses to show it: the full address, and the
    numbers of anyone under 20 (or whose age isn't known). Decided by age each time, so it ends at 20."""
    one_by_one = {x for x in (p.get("hidden") or []) if x in HIDEABLE_FIELDS}
    out = {f for g in hidden_groups(p) for f in HIDE_GROUPS.get(g, ())} | one_by_one
    if "occupation" in out:   # the picked occupations say the same thing as the line of text
        out.add("occupations")
    if not p.get("show_address"):
        out.add("address_text")
    a = _age(p)
    if (a is None or a < MINOR_AGE) and not p.get("show_contact"):
        out |= set(CONTACT_FIELDS)
    return out


def address_visible(h: dict, viewer: dict | None) -> bool:
    """A family's full home address shows only to the family and admins, unless the family chooses to show it."""
    return bool(h.get("show_address")) or (bool(viewer) and can_edit_household(viewer, h.get("id")))


def own_inlaws(p: dict, h: dict) -> str | None:
    """In-laws belong to a person. The printed family line describes the head's, so only the head inherits it."""
    if p.get("inlaws_text"):
        return p["inlaws_text"]
    if int(p.get("member_no") or 0) == 1 and p.get("source") != "web":
        return h.get("inlaws_text")
    return None


def family_phones(data: dict, h: dict, viewer: dict | None) -> list[str]:
    if h.get("hide_phones") and not (viewer and can_edit_household(viewer, h.get("id"))):
        return []
    return data["phones"].get(h.get("id", ""), [])


def place_label(data: dict, pid: str | None) -> dict | None:
    p = data["places"].get(pid or "")
    return {"id": p["id"], "name_gu": p["name_gu"], "name_en": p["name_en"],
            "district": p.get("district"), "state": p.get("state")} if p else None


def location(data: dict, h: dict, p: dict | None = None, exact: bool | None = None) -> dict | None:
    """Best known map position: own address > household pin set by hand > household address > place pin.
    A family's exact spot is used only when its address may be seen; otherwise the town or village pin."""
    if exact is None:
        exact = bool(h.get("show_address"))
    if p and p.get("geo") and p.get("address_text") and "address_text" not in hidden_fields(p):
        g = p["geo"]
        return {"lat": float(g["lat"]), "lng": float(g["lng"]), "precision": g.get("precision"), "label": g.get("label")}
    if exact and h.get("lat") not in (None, "") and h.get("lng") not in (None, ""):
        return {"lat": float(h["lat"]), "lng": float(h["lng"]), "precision": "pin", "label": h.get("pin_label")}
    if exact and h.get("geo"):
        g = h["geo"]
        return {"lat": float(g["lat"]), "lng": float(g["lng"]), "precision": g.get("precision"), "label": g.get("label")}
    for pid in (h.get("residence_place_id"), h.get("native_place_id")):
        pl = data["places"].get(pid or "")
        if pl and pl.get("lat") is not None:
            return {"lat": float(pl["lat"]), "lng": float(pl["lng"]),
                    "precision": "village" if pl.get("approximate") else "town", "label": pl["name_en"]}
    return None


def household_out(data: dict, h: dict, viewer: dict | None = None) -> dict:
    return {
        "id": h.get("id"), "source": h.get("source"),
        "residence_text": h.get("residence_text") if address_visible(h, viewer) else None, "city": h.get("city"),
        "note": h.get("note"),
        "show_address": bool(h.get("show_address")) if viewer and can_edit_household(viewer, h.get("id")) else None,
        "residence": place_label(data, h.get("residence_place_id")),
        "native": place_label(data, h.get("native_place_id")),
        "phones": family_phones(data, h, viewer),
        "hide_phones": bool(h.get("hide_phones")) if viewer and can_edit_household(viewer, h.get("id")) else None,
        "location": location(data, h, exact=address_visible(h, viewer)),
        "can_edit": bool(viewer) and can_edit_household(viewer, h.get("id")),
    }


def person_out(data: dict, p: dict, viewer: dict | None = None) -> dict:
    h = data["households"].get(p.get("household_id", ""), {})
    out = {k: p.get(k) for k in PERSON_FIELDS}
    out["inlaws_text"] = own_inlaws(p, h)
    editable = bool(viewer) and can_edit_person(viewer, p)
    if not editable:
        for k in hidden_fields(p):
            out[k] = None
    if editable:
        for k in PRIVATE_FIELDS:
            out[k] = p.get(k)
    out["occupation_labels"] = [f"{o.label_gu} · {o.label_en}" for o in map(professions.BY_CODE.get, out.get("occupations") or []) if o]
    out["can_edit"] = editable
    out["household"] = {
        "id": h.get("id"),
        "residence_text": h.get("residence_text") if address_visible(h, viewer) else None,
        "residence": place_label(data, h.get("residence_place_id")),
        "phones": family_phones(data, h, viewer),
    }
    return out


# --- search --------------------------------------------------------------------------------------

def _is_latin(s: str) -> bool:
    return all(32 <= ord(c) < 127 for c in s)


def find_term(q: str) -> professions.Occupation | None:
    return professions.find(q)


def phone_matches(data: dict, p: dict, h: dict, digits: str, viewer: dict | None) -> bool:
    """Search by mobile number; numbers the family hid never match (so a search can't confirm them)."""
    hide = hidden_fields(p)
    own = [p.get(k) for k in ("mobile", "whatsapp") if k not in hide]
    # a printed family number finds the head of that family, not every member
    fam = family_phones(data, h, viewer) if int(p.get("member_no") or 0) == 1 else []
    nums = [re.sub(r"\D", "", str(n or "")) for n in own + fam]
    return any(n and digits in n for n in nums)


FILTERS = ("gender", "age_min", "age_max", "marital", "blood", "work", "native", "edu", "occ")


def _passes(p: dict, h: dict, f: dict) -> bool:
    """The extra search filters. A detail someone hid never counts as a match, so hiding can't be worked around."""
    if not f:
        return True
    hide = hidden_fields(p)
    if f.get("gender") and ("gender" in hide or p.get("gender") != f["gender"]):
        return False
    if f.get("age_min") or f.get("age_max"):
        if "birth_year" in hide or not p.get("birth_year"):
            return False
        a = common.now_utc().year - int(p["birth_year"])
        if f.get("age_min") and a < int(f["age_min"]):
            return False
        if f.get("age_max") and a > int(f["age_max"]):
            return False
    if f.get("marital") and ("marital_status" in hide or (p.get("marital_status") or "").lower() != f["marital"]):
        return False
    if f.get("blood") and ("blood_group" in hide or p.get("blood_group") != f["blood"]):
        return False
    if f.get("work") and ("occupation_type" in hide or p.get("occupation_type") != f["work"]):
        return False
    if f.get("native") and h.get("native_place_id") != f["native"]:
        return False
    if f.get("occ"):
        o = professions.BY_CODE.get(f["occ"])
        if not o or not professions.matches(p, o, hide):
            return False
    if f.get("edu"):
        e = "" if "education" in hide else f"{p.get('education') or ''} {p.get('education_detail') or ''}".lower()
        if not matching.match(e, f["edu"]):
            return False
    return True


def search(data: dict, q: str = "", place: str = "", surname: str = "", viewer: dict | None = None,
           filters: dict | None = None):
    """(people, profession word or None). People found only through a similar spelling come last, marked "likely"."""
    q = matching.clean(q)   # Gujarati digits work like 0-9
    # "#12" or a short number finds person number 12
    m = re.fullmatch(r"\s*#?\s*(\d{1,4})\s*", q or "")
    if m:
        pid = data.get("by_no", {}).get(int(m.group(1)))
        p = data["people"].get(pid or "")
        return ([person_out(data, p, viewer)] if p else []), None
    qd = re.sub(r"[\s+\-()]", "", q)
    digits = qd if qd.isdigit() and len(qd) >= 5 else ""
    if len(digits) > 10:
        digits = digits[-10:]
    term = None if digits else find_term(q)
    by_occ = term or professions.BY_CODE.get((filters or {}).get("occ", ""))
    tokens = [] if term or digits else matching.query_words(q)
    # "doctor rajkot": an occupation inside a longer search looks at people's own work, the rest at names and places
    work = {t: o for t in tokens if (o := find_term(t))} if len(tokens) > 1 else {}
    index = data["index"]
    found = index.search(" ".join(t for t in tokens if t not in work))
    out, how, likely = [], {}, set()
    for p in data["people"].values():
        if p.get("is_deceased"):
            continue
        h = data["households"].get(p.get("household_id", ""), {})
        if place and h.get("residence_place_id") != place:
            continue
        if surname and p.get("surname") != surname:
            continue
        if not _passes(p, h, filters or {}):
            continue
        if digits:
            if not phone_matches(data, p, h, digits, viewer):
                continue
        elif term:
            # an occupation looks only at the person's own work and degree, not the rest of the family's
            if not professions.matches(p, term, hidden_fields(p)):
                continue
        else:
            hit = found.get(p["id"], 0)
            if not hit or not all(t in index.words[p["id"]] or professions.matches(p, o, hidden_fields(p)) for t, o in work.items()):
                continue
            if hit == matching.LIKELY:
                likely.add(p["id"])
        if by_occ:
            how[p["id"]] = professions.matches(p, by_occ, hidden_fields(p))
        out.append(p)
    # sure matches first, then people who do this work before people who only have the degree
    out.sort(key=lambda p: (p["id"] in likely, how.get(p["id"]) == "studies", p.get("household_id", ""), int(p.get("member_no") or 99)))
    return [{**person_out(data, p, viewer), **({"matched_by": how[p["id"]]} if how.get(p["id"]) else {}),
             **({"likely": True} if p["id"] in likely else {})} for p in out[:MAX_RESULTS]], by_occ


# --- routes --------------------------------------------------------------------------------------

def route_search(event: dict, member: dict) -> dict:
    qs = common.query_of(event)
    q, place, surname = (qs.get(k, "")[:100] for k in ("q", "place", "surname"))
    filters = {k: str(qs.get(k, ""))[:40] for k in FILTERS if qs.get(k)}
    for k in ("age_min", "age_max"):
        if k in filters and not filters[k].isdigit():
            filters.pop(k)
    if not (q.strip() or place or surname or filters):
        return common.response(400, {"error": "Type something to search."})
    data = load()
    people, term = search(data, q, place, surname, member, filters)
    common.audit(member["phone"], "search", q, place=place, surname=surname, results=len(people), **filters)
    t = term.out() if term else None
    return common.response(200, {"people": people, "term": t})


def family_of(data: dict, hid: str) -> list[dict]:
    return sorted((x for x in data["people"].values() if x.get("household_id") == hid),
                  key=lambda x: int(x.get("member_no") or 99))


def route_person(event: dict, member: dict) -> dict:
    pid = common.query_of(event).get("id", "")
    data = load()
    p = data["people"].get(pid)
    if not p:
        return common.response(404, {"error": "Not found."})
    h = data["households"].get(p.get("household_id", ""), {})
    common.audit(member["phone"], "view_person", pid)
    from .community import likes_of
    return common.response(200, {
        "likes": likes_of(pid, member["phone"]),
        "person": person_out(data, p, member),
        "household": household_out(data, h, member),
        "family": [person_out(data, x, member) for x in family_of(data, p.get("household_id", ""))],
    })


def map_points(data: dict) -> list[dict]:
    """One point per distinct position, with how many households and people live there."""
    points: dict[tuple, dict] = {}
    for p in data["people"].values():
        if p.get("is_deceased"):
            continue
        h = data["households"].get(p.get("household_id", ""), {})
        loc = location(data, h, p)
        if not loc:
            continue
        key = (round(loc["lat"], 5), round(loc["lng"], 5))
        pt = points.setdefault(key, {"lat": key[0], "lng": key[1], "households": set(), "people": 0,
                                     "labels": set(), "precision": loc.get("precision")})
        pt["households"].add(h.get("id") or p["id"])
        pt["people"] += 1
        res = place_label(data, h.get("residence_place_id"))
        if loc.get("label"):
            pt["labels"].add(loc["label"])
        elif res:
            pt["labels"].add(res["name_en"])
    out = []
    for pt in points.values():
        out.append({**pt, "households": len(pt["households"]), "labels": sorted(pt["labels"])[:3]})
    out.sort(key=lambda x: -x["people"])
    return out


def place_counts(data: dict) -> list[dict]:
    """Totals per town or village (households first, then people), for the home page."""
    hh, people = defaultdict(set), defaultdict(int)
    for p in data["people"].values():
        h = data["households"].get(p.get("household_id", ""), {})
        pid = h.get("residence_place_id")
        if pid and not p.get("is_deceased"):
            hh[pid].add(h["id"])
            people[pid] += 1
    out = []
    for pid in sorted(hh, key=lambda k: (-len(hh[k]), -people[k])):
        pl = data["places"].get(pid, {})
        out.append({"id": pid, "name_gu": pl.get("name_gu", pid), "name_en": pl.get("name_en", pid),
                    "households": len(hh[pid]), "people": people[pid]})
    return out


def native_counts(data: dict) -> list[dict]:
    """Native villages (vatan) with how many families come from each, for the search filter."""
    n = defaultdict(int)
    for h in data["households"].values():
        if h.get("native_place_id"):
            n[h["native_place_id"]] += 1
    out = []
    for pid in sorted(n, key=lambda k: -n[k]):
        pl = data["places"].get(pid, {})
        out.append({"id": pid, "name_gu": pl.get("name_gu", pid), "name_en": pl.get("name_en", pid), "households": n[pid]})
    return out


def term_counts(data: dict) -> list[dict]:
    """Every occupation with how many people match, for the quick buttons and the work filter."""
    people = [(p, hidden_fields(p)) for p in data["people"].values() if not p.get("is_deceased")]
    out = [{**o.out(), "people": sum(1 for p, hide in people if professions.matches(p, o, hide))} for o in professions.ALL]
    out.sort(key=lambda t: -t["people"])
    return out


def route_occupations(event: dict, member: dict) -> dict:
    """The full list to pick from, with the words each occupation is known by (for typing in either language)."""
    return common.response(200, professions.catalogue())


def route_places(event: dict, member: dict) -> dict:
    data = load()
    return common.response(200, {"points": map_points(data), "places": place_counts(data)})


def _latin(text: str) -> str:
    from .translit import to_latin
    return to_latin(text)


def route_overview(event: dict, member: dict) -> dict:
    data = load()
    surnames = sorted({p.get("surname") for p in data["people"].values() if p.get("surname")})
    me = data["people"].get(member.get("person_id") or "")
    return common.response(200, {
        "households": len(data["households"]),
        "people": len(data["people"]),
        "places": place_counts(data),
        "surnames": surnames,
        "surnames_en": {sn: _latin(sn) for sn in surnames},
        "natives": native_counts(data),
        "terms": term_counts(data),
        "me": person_out(data, me, member) if me else None,
    })


# --- matching a sign-up to the directory -----------------------------------------------------------

def _name_words(name: str) -> set[str]:
    latin = name if _is_latin(name) else to_latin(name)
    return {w for w in loose_key(latin).split() if len(w) >= 3}


def match_signup(data: dict, phone: str, name: str) -> dict | None:
    """Suggest who a new sign-up is. The mobile number is the first key: a number in the directory points to
    that family (and to the person whose own number it is). The name then picks the person in that family.
    Only a suggestion: an admin confirms it, because signing up doesn't prove the number is theirs."""
    digits = phone[-10:]
    words = _name_words(name or "")
    hid, pid, how = "", "", ""
    for p in data["people"].values():
        if any(re.sub(r"\D", "", str(p.get(k) or ""))[-10:] == digits for k in ("mobile", "whatsapp")):
            hid, pid, how = p.get("household_id", ""), p["id"], "own number"
            break
    if not hid:
        for h_id, nums in data["phones"].items():
            if any(re.sub(r"\D", "", n)[-10:] == digits for n in nums):
                hid, how = h_id, "family number"
                break
    if hid and not pid and words:
        best = 0
        for p in family_of(data, hid):
            score = len(words & _name_words(p.get("full_name_en") or p.get("full_name") or ""))
            if score > best:
                best, pid = score, p["id"]
        how += " + name" if pid else ""
    if not hid:
        return None
    p = data["people"].get(pid) if pid else None
    return {"household_id": hid, "person_id": pid or None, "how": how,
            "person_name": p.get("full_name") if p else None,
            "head_name": next((x.get("full_name") for x in family_of(data, hid)), None)}
