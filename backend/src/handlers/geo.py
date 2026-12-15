"""Turn a home address into a map position with Amazon Location Service (Places, ap-south-1).

Addresses in the family lists are written in Gujarati, often as "society, near/opposite <landmark>, area,
city". We try the full address first, then each landmark, then the society or area, each in Gujarati and in
English letters, and keep the first good match within reach of the town the household lives in. If nothing
fits, the caller falls back to the town or village pin.

Results are stored (IntendedUse=Storage), so they are written to DynamoDB only, never to the repository.
"""
from __future__ import annotations

import math
import os
import re

from . import common
from .translit import loose_key, to_latin

GOOD_TYPES = {
    "PointAddress": "address", "InterpolatedAddress": "address", "SecondaryAddress": "address",
    "InferredSecondaryAddress": "address", "PointOfInterest": "landmark", "Street": "street",
    "Intersection": "street", "Block": "area", "SubBlock": "area", "SubDistrict": "area", "District": "area",
}
RANK = {"address": 0, "landmark": 1, "street": 2, "area": 3}
LANDMARK_WORDS = r"(સામે|પાસે|પાછળ|નજીક|બાજુમાં|ની બાજુમાં|opp\.?|opposite|near|behind|nr\.?)"
GUJ_DIGITS = str.maketrans("૦૧૨૩૪૫૬૭૮૯", "0123456789")


GENERIC = {"society", "soc", "residency", "residence", "park", "nagar", "road", "marg", "near", "opp", "opposite",
           "behind", "flat", "flats", "apartment", "apartments", "bungalow", "bungalows", "banglo", "banglojh", "tenament",
           "tenaments", "complex", "street", "gali", "chowk", "colony", "vihar", "plot", "sector", "india", "gujarat",
           "anand", "nadiad", "rajkot", "vidyanagar", "karamsad", "vallabh", "city", "village", "gam", "taluka", "dist"}


def _words(text: str) -> set[str]:
    latin = to_latin(text) if re.search(r"[\u0A80-\u0AFF]", text) else text
    return {loose_key(w) for w in re.findall(r"[A-Za-z]{4,}", latin) if w.lower() not in GENERIC} - {""}


def names_match(query: str, title: str) -> bool:
    """The found place must share a distinctive word with what we searched for (not just "Society")."""
    want = _words(query.split(",")[0]) or _words(query)
    got = _words(title)
    return bool(want) and any(w in got or any(w[:5] == g[:5] for g in got if len(g) >= 5) for w in want)


def enabled() -> bool:
    return os.environ.get("GEOCODE", "on") == "on"


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def candidates(address: str, city: str = "") -> list[str]:
    """Search phrases, most specific first."""
    a = (address or "").translate(GUJ_DIGITS).strip().strip(".").strip()
    if not a:
        return []
    parts = [p.strip(" .()") for p in re.split(r"[,\n]", a) if p.strip(" .()")]
    tail = city or (parts[-1] if parts else "")
    out = [a]
    for p in parts:  # "<landmark> સામે" -> "<landmark>, <city>"
        m = re.match(rf"(.+?)\s*{LANDMARK_WORDS}\s*$", p, flags=re.I) or re.match(rf"^\s*{LANDMARK_WORDS}\s+(.+)$", p, flags=re.I)
        if m:
            lm = m.group(1) if not re.fullmatch(LANDMARK_WORDS, m.group(1), flags=re.I) else m.group(2)
            out.append(f"{lm}, {tail}")
    for p in parts[:-1]:
        if not re.search(r"^\W*[\dA-Za-z]{0,3}[-/ ]?\d+\W*$", p):  # skip bare house numbers
            out.append(f"{p}, {tail}")
    seen, result = set(), []
    for q in out:
        for v in (q, to_latin(q) if re.search(r"[઀-૿]", q) else None):
            if v and v.lower() not in seen:
                seen.add(v.lower())
                result.append(v)
    return result[:10]


def _client():
    import boto3
    return boto3.client("geo-places", region_name=os.environ.get("GEO_REGION", os.environ.get("AWS_REGION", "ap-south-1")))


def geocode(address: str, city: str = "", near: tuple[float, float] | None = None, max_km: float = 10.0,
            client=None) -> dict | None:
    """Returns {lat, lng, precision, label, query} or None."""
    if not enabled() or not (address or "").strip():
        return None
    client = client or _client()
    best = None
    for q in candidates(address, city):
        kw = {"QueryText": f"{q}, India", "MaxResults": 3, "Filter": {"IncludeCountries": ["IND"]},
              "IntendedUse": "Storage", "Language": "en"}
        if near:
            kw["BiasPosition"] = [near[1], near[0]]
        try:
            res = client.geocode(**kw)
        except Exception:  # noqa: BLE001 - a failed lookup must never break saving a profile
            common.log.warning("geocode failed", exc_info=True)
            return best
        for item in res.get("ResultItems", []):
            precision = GOOD_TYPES.get(item.get("PlaceType", ""))
            if not precision:
                continue
            lng, lat = item["Position"][:2]
            if near and km(near, (lat, lng)) > max_km:
                continue
            if precision in ("address", "landmark", "street") and not names_match(q, item.get("Title", "")):
                continue  # e.g. "Jala Vihar" must not land on "Dev Vihar"
            found = {"lat": round(lat, 6), "lng": round(lng, 6), "precision": precision,
                     "label": item.get("Title", "")[:120], "query": q}
            if best is None or RANK[precision] < RANK[best["precision"]]:
                best = found
            break
        if best and best["precision"] in ("address", "landmark"):
            return best
    return best
