"""Read side of the directory: search, person pages, map counts. Members only.

The whole directory (a few thousand people) is read into memory and cached for a short time,
which keeps search simple and cheap on DynamoDB.
"""
from __future__ import annotations

import re
import time
from collections import Counter, defaultdict

from . import common
from .translit import loose_key

CACHE_SECONDS = 120
_cache: dict = {"at": 0.0, "data": None}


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
    data = {"people": {}, "households": {}, "places": {}, "terms": [], "phones": defaultdict(list)}
    for it in items:
        kind = it.get("sk")
        if kind == "PERSON":
            data["people"][it["id"]] = it
        elif kind == "HH":
            data["households"][it["id"]] = it
        elif kind == "PLACE":
            data["places"][it["id"]] = it
        elif kind == "TERM":
            data["terms"].append(it)
        elif str(it.get("pk", "")).startswith("PHONE#"):
            data["phones"][it["household_id"]].append(it.get("display", ""))
    for hid in data["phones"]:
        data["phones"][hid].sort()
    _cache.update(at=time.time(), data=data)
    return data


# --- shaping -------------------------------------------------------------------------------

PERSON_FIELDS = ("id", "household_id", "member_no", "full_name", "full_name_en", "surname", "first_name",
                 "father_or_husband", "relation_to_head", "relation_en", "gender", "birth_text", "birth_year",
                 "education", "marital_status", "is_deceased")


def place_label(data: dict, pid: str | None) -> dict | None:
    p = data["places"].get(pid or "")
    return {"id": p["id"], "name_gu": p["name_gu"], "name_en": p["name_en"]} if p else None


def person_out(data: dict, p: dict) -> dict:
    h = data["households"].get(p.get("household_id", ""), {})
    out = {k: p.get(k) for k in PERSON_FIELDS}
    out["household"] = {
        "id": h.get("id"),
        "occupation_text": h.get("occupation_text"),
        "residence_text": h.get("residence_text"),
        "residence": place_label(data, h.get("residence_place_id")),
        "phones": data["phones"].get(h.get("id", ""), []),
    }
    return out


# --- search --------------------------------------------------------------------------------

def _is_latin(s: str) -> bool:
    return all(32 <= ord(c) < 127 for c in s)


def find_term(q: str, terms: list[dict]) -> dict | None:
    v = q.strip().lower()
    if not v:
        return None
    for t in terms:
        words = {t["code"], t["label_en"].lower(), t["label_gu"], *[s.lower() for s in t.get("synonyms", [])]}
        if v in words:
            return t
    return None


def _word_match(text: str, word: str) -> bool:
    w = word.lower()
    if _is_latin(w) and len(re.sub(r"[^a-z]", "", w)) <= 3:
        return re.search(rf"(^|[^a-z0-9.]){re.escape(w)}([^a-z0-9.]|$)", text) is not None
    return w in text


def search(data: dict, q: str = "", place: str = "", surname: str = "") -> tuple[list[dict], dict | None]:
    term = find_term(q, data["terms"])
    tokens = [] if term else [t for t in q.strip().lower().split() if t][:6]
    out = []
    for p in data["people"].values():
        if p.get("is_deceased"):
            continue
        h = data["households"].get(p.get("household_id", ""), {})
        if place and h.get("residence_place_id") != place:
            continue
        if surname and p.get("surname") != surname:
            continue
        text = p.get("search_text", "")
        if term:
            words = [term["code"], term["label_en"], term["label_gu"], *term.get("synonyms", [])]
            if not any(_word_match(text, w) for w in words):
                continue
        else:
            ok = True
            for tok in tokens:
                forms = {tok, loose_key(tok)} if _is_latin(tok) else {tok}
                if not any(f and f in text for f in forms):
                    ok = False
                    break
            if not ok:
                continue
        out.append(p)
    out.sort(key=lambda p: (p.get("household_id", ""), int(p.get("member_no") or 0)))
    return [person_out(data, p) for p in out[:200]], term


# --- routes --------------------------------------------------------------------------------

def route_search(event: dict, member: dict) -> dict:
    qs = common.query_of(event)
    q, place, surname = (qs.get(k, "")[:100] for k in ("q", "place", "surname"))
    if not (q.strip() or place or surname):
        return common.response(400, {"error": "Type something to search."})
    data = load()
    people, term = search(data, q, place, surname)
    common.audit(member["phone"], "search", q, place=place, surname=surname, results=len(people))
    t = {"label_en": term["label_en"], "label_gu": term["label_gu"]} if term else None
    return common.response(200, {"people": people, "term": t})


def route_person(event: dict, member: dict) -> dict:
    pid = common.query_of(event).get("id", "")
    data = load()
    p = data["people"].get(pid)
    if not p:
        return common.response(404, {"error": "Not found."})
    h = data["households"].get(p.get("household_id", ""), {})
    family = sorted((x for x in data["people"].values() if x.get("household_id") == p.get("household_id")),
                    key=lambda x: int(x.get("member_no") or 0))
    common.audit(member["phone"], "view_person", pid)
    return common.response(200, {
        "person": person_out(data, p),
        "household": {
            "id": h.get("id"), "source": h.get("source"), "occupation_text": h.get("occupation_text"),
            "inlaws_text": h.get("inlaws_text"), "residence_text": h.get("residence_text"), "note": h.get("note"),
            "residence": place_label(data, h.get("residence_place_id")),
            "native": place_label(data, h.get("native_place_id")),
            "phones": data["phones"].get(h.get("id", ""), []),
        },
        "family": [{k: x.get(k) for k in PERSON_FIELDS} for x in family],
    })


def place_counts(data: dict) -> list[dict]:
    people = Counter()
    households = Counter()
    for h in data["households"].values():
        if h.get("residence_place_id"):
            households[h["residence_place_id"]] += 1
    for p in data["people"].values():
        h = data["households"].get(p.get("household_id", ""), {})
        if h.get("residence_place_id") and not p.get("is_deceased"):
            people[h["residence_place_id"]] += 1
    out = []
    for pid, n in people.most_common():
        pl = data["places"].get(pid, {})
        out.append({
            "id": pid, "name_gu": pl.get("name_gu", pid), "name_en": pl.get("name_en", pid),
            "lat": pl.get("lat"), "lng": pl.get("lng"), "approximate": bool(pl.get("approximate")),
            "people": n, "households": households[pid],
        })
    return out


def route_places(event: dict, member: dict) -> dict:
    return common.response(200, {"places": place_counts(load())})


def route_overview(event: dict, member: dict) -> dict:
    data = load()
    surnames = sorted({p.get("surname") for p in data["people"].values() if p.get("surname")})
    return common.response(200, {
        "people": len(data["people"]),
        "households": len(data["households"]),
        "places": place_counts(data),
        "surnames": surnames,
    })
