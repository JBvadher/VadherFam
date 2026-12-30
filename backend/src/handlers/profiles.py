"""Changing the directory from the website: your own details, your family's, or (admins) anyone's.

Changes are stored as EDIT rows next to the imported rows, so importing a new edition of a printed list
never wipes what people typed in. Every change is written to the activity log.
"""
from __future__ import annotations

import re
import secrets

from . import common, directory, geo, professions

TEXT_LIMITS = {
    "full_name": 120, "full_name_en": 120, "surname": 60, "first_name": 60, "father_or_husband": 120,
    "relation_to_head": 60, "relation_en": 60, "education": 120, "education_detail": 200, "occupation": 160,
    "business_name": 120, "business_details": 400, "work_place": 160, "about": 800, "address_text": 300,
    "city": 80, "country": 60, "blood_group": 5, "email": 120, "mobile": 20, "whatsapp": 20, "birth_date": 10, "anniversary_date": 10,
    "inlaws_text": 400,
}
# details a family can hide from everyone except their own family and admins (see directory.HIDE_GROUPS)
HIDE_CHOICES = {"contact", "birth", "address", "work", "education", "inlaws", "about"}
CHOICES = {
    "gender": {"M", "F"},
    "marital_status": {"married", "unmarried", "widowed", "divorced", "engaged"},
    "occupation_type": {"job", "business", "farming", "profession", "student", "homemaker", "retired", "other"},
    "blood_group": {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"},
}
BOOLS = {"is_deceased", "hide_contact", "show_address", "show_contact"}
PERSON_EDITABLE = set(TEXT_LIMITS) | set(CHOICES) | BOOLS | {"birth_year", "hidden", "occupations"}
HOUSEHOLD_LIMITS = {"residence_text": 300, "city": 80, "note": 400, "pin_label": 120}
HOUSEHOLD_EDITABLE = set(HOUSEHOLD_LIMITS) | {"phones", "native_place_id", "lat", "lng", "hide_phones", "show_address"}
RELATION_FIELDS = ("father_or_husband", "relation_to_head", "relation_en")
ADMIN_ONLY_HOUSEHOLD = {"lat", "lng", "pin_label", "native_place_id"}


class Invalid(ValueError):
    pass


def _text(v, limit: int) -> str:
    s = re.sub(r"\s+", " ", str(v or "")).strip()
    if len(s) > limit:
        raise Invalid(f"Too long (max {limit} characters).")
    return s


def clean_person(fields: dict) -> dict:
    out = {}
    for k, v in (fields or {}).items():
        if k not in PERSON_EDITABLE:
            continue
        if k in BOOLS:
            out[k] = bool(v) or ""
        elif k == "hidden":
            items = [str(x) for x in (v or [])]
            from .directory import HIDEABLE_FIELDS
            if any(x not in HIDE_CHOICES and x not in HIDEABLE_FIELDS for x in items):
                raise Invalid("Unknown detail to hide.")
            out[k] = sorted(set(items))
        elif k == "occupations":   # picked from the list; they decide which work searches find this person
            try:
                out[k] = professions.clean_codes(v)
            except ValueError as e:
                raise Invalid(str(e)) from e
        elif k == "birth_year":
            if v in (None, ""):
                out[k] = ""
            else:
                y = int(v)
                if not 1900 <= y <= common.now_utc().year:
                    raise Invalid("Birth year looks wrong.")
                out[k] = y
        elif k in CHOICES and k != "blood_group":
            s = str(v or "")
            if s and s not in CHOICES[k]:
                raise Invalid(f"Unknown value for {k}.")
            out[k] = s
        else:
            s = _text(v, TEXT_LIMITS[k])
            if k == "blood_group" and s and s not in CHOICES["blood_group"]:
                raise Invalid("Unknown blood group.")
            if k == "birth_date" and s and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
                raise Invalid("Date of birth must look like 1990-05-31.")
            if k == "anniversary_date" and s and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
                raise Invalid("Wedding anniversary must look like 2015-02-14.")
            if k in ("mobile", "whatsapp") and s and not common.phone_digits(s):
                raise Invalid("That mobile number doesn't look right.")
            if k == "email" and s and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", s):
                raise Invalid("That email address doesn't look right.")
            out[k] = s
    if out.get("birth_date"):
        out["birth_year"] = int(out["birth_date"][:4])
    if out.get("full_name") and not out.get("full_name_en") and re.search(r"[઀-૿]", out["full_name"]):
        from .translit import to_latin
        out["full_name_en"] = to_latin(out["full_name"])
    if "occupation" in out:
        out["occupation_from_list"] = ""  # typed in by the person, no longer the printed family line
    return out


def clean_household(fields: dict, is_admin: bool) -> dict:
    out = {}
    for k, v in (fields or {}).items():
        if k not in HOUSEHOLD_EDITABLE or (k in ADMIN_ONLY_HOUSEHOLD and not is_admin):
            continue
        if k in ("hide_phones", "show_address"):
            out[k] = bool(v) or ""
        elif k == "phones":
            nums = [_text(x, 20) for x in (v or []) if str(x or "").strip()][:6]
            if any(not common.phone_digits(n) for n in nums):
                raise Invalid("One of the phone numbers doesn't look right.")
            out[k] = nums
        elif k in ("lat", "lng"):
            if v in (None, ""):
                out[k] = ""
            else:
                f = float(v)
                if not (-90 <= f <= 90 if k == "lat" else -180 <= f <= 180):
                    raise Invalid("Map position is out of range.")
                out[k] = str(round(f, 6))
        elif k == "native_place_id":
            out[k] = _text(v, 40)
        else:
            out[k] = _text(v, HOUSEHOLD_LIMITS[k])
    return out


def _save_edit(pk: str, fields: dict, by: str) -> None:
    if not fields:
        return
    t = common.directory_table()
    current = (t.get_item(Key={"pk": pk, "sk": "EDIT"}).get("Item") or {}).get("fields") or {}
    current.update(fields)
    t.put_item(Item={"pk": pk, "sk": "EDIT", "fields": current, "updated_by": by,
                     "updated_at": common.now_utc().isoformat()})


def _geocode_into(pk: str, address: str, city: str, near) -> None:
    t = common.directory_table()
    if not address:
        t.delete_item(Key={"pk": pk, "sk": "GEO"})
        return
    found = geo.geocode(address, city, near)
    if found:
        t.put_item(Item={"pk": pk, "sk": "GEO", **{k: str(v) for k, v in found.items()}})
    else:
        t.delete_item(Key={"pk": pk, "sk": "GEO"})


def _place_near(data: dict, h: dict):
    for pid in (h.get("residence_place_id"), h.get("native_place_id")):
        pl = data["places"].get(pid or "")
        if pl and pl.get("lat") is not None:
            return (float(pl["lat"]), float(pl["lng"]))
    return None


def _new_id(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(4).upper()}"


def route_save(event: dict, member: dict) -> dict:
    """Body: {person_id?, household_id?, new_household?, this_is_me?, person: {...}, household: {...}}"""
    body = common.body_of(event)
    data = directory.load(force=True)
    is_admin = common.is_admin(member)
    try:
        pfields = clean_person(body.get("person") or {})
        hfields = clean_household(body.get("household") or {}, is_admin)
    except (Invalid, ValueError, TypeError) as e:
        return common.response(400, {"error": str(e) if isinstance(e, Invalid) else "Please check the numbers you typed."})

    pid = str(body.get("person_id") or "")
    t = common.directory_table()
    created = None
    if pid:
        p = data["people"].get(pid)
        if not p:
            return common.response(404, {"error": "Not found."})
        if not directory.can_edit_person(member, p):
            return common.response(403, {"error": "You can change only your own family's details."})
        if not is_admin and p.get("source") != "web":
            # the printed book decides relations; a member asks an admin to change them
            for k in RELATION_FIELDS:
                if k in pfields and str(pfields[k] or "") != str(p.get(k) or ""):
                    return common.response(403, {"error": "Relations come from the printed family book. Please ask an admin to change them."})
                pfields.pop(k, None)
        elif p.get("source") != "web" and any(k in pfields and str(pfields[k] or "") != str(p.get(k) or "") for k in RELATION_FIELDS):
            pfields["relation_by_admin"] = member["phone"]   # an admin's correction now outranks the printed relation
        hid = p.get("household_id", "")
    else:
        if not pfields.get("full_name"):
            return common.response(400, {"error": "Please enter the name."})
        hid = str(body.get("household_id") or "")
        if body.get("new_household") or not hid:
            # a member with no family on record yet may start one for themselves; admins may start any
            if not is_admin and (member.get("household_id") or member.get("role") != "member"):
                return common.response(403, {"error": "Only an admin can add a new family."})
            hid = _new_id("W")
            t.put_item(Item={"pk": f"HH#{hid}", "sk": "HH", "id": hid, "source": "Added on the website",
                             "created_by": member["phone"], "created_at": common.now_utc().isoformat()})
            data["households"][hid] = {"id": hid}
            if not is_admin or body.get("this_is_me"):
                _link_member(member, hid, None)
        elif not directory.can_edit_household(member, hid) or hid not in data["households"]:
            return common.response(403, {"error": "You can add people only to your own family."})
        pid = _new_id("W")
        family = directory.family_of(data, hid)
        no = max([int(x.get("member_no") or 0) for x in family] + [0]) + 1
        t.put_item(Item={"pk": f"PERSON#{pid}", "sk": "PERSON", "id": pid, "household_id": hid, "member_no": no,
                         "source": "web", "created_by": member["phone"], "created_at": common.now_utc().isoformat()})
        created = pid
        if body.get("this_is_me") or (not is_admin and not member.get("person_id")):
            _link_member(member, hid, pid)

    _save_edit(f"PERSON#{pid}", pfields, member["phone"])
    if hfields:
        if not directory.can_edit_household(member, hid):
            return common.response(403, {"error": "You can change only your own family's details."})
        _save_edit(f"HH#{hid}", hfields, member["phone"])

    h = {**data["households"].get(hid, {}), **{k: v for k, v in hfields.items()}}
    near = _place_near(data, h)
    if "residence_text" in hfields:
        _geocode_into(f"HH#{hid}", hfields["residence_text"], h.get("city", ""), near)
    if "address_text" in pfields:
        _geocode_into(f"PERSON#{pid}", pfields["address_text"], pfields.get("city", ""), near if not pfields.get("city") else None)

    common.audit(member["phone"], "add_person" if created else "edit_person", pid,
                 fields=sorted(pfields), household_fields=sorted(hfields))
    directory.invalidate()
    data = directory.load(force=True)
    return common.response(200, {"person": directory.person_out(data, data["people"][pid], member)})


def _link_member(member: dict, hid: str, pid: str | None) -> None:
    member["household_id"] = hid
    if pid:
        member["person_id"] = pid
    common.app_table().put_item(Item=member)


def route_remove(event: dict, member: dict) -> dict:
    """Hide a person added by mistake (admins, or the family for people added on the website)."""
    pid = str(common.body_of(event).get("person_id") or "")
    data = directory.load(force=True)
    p = data["people"].get(pid)
    if not p:
        return common.response(404, {"error": "Not found."})
    if not (common.is_admin(member) or (p.get("source") == "web" and directory.can_edit_person(member, p))):
        return common.response(403, {"error": "Only an admin can remove this person."})
    _save_edit(f"PERSON#{pid}", {"removed": True}, member["phone"])
    common.audit(member["phone"], "remove_person", pid)
    directory.invalidate()
    return common.response(200, {"ok": True})


def route_claim(event: dict, member: dict) -> dict:
    """"This is me": pick yourself from your own family (the family an admin or the printed list linked you to)."""
    pid = str(common.body_of(event).get("person_id") or "")
    data = directory.load()
    p = data["people"].get(pid)
    if not p or not member.get("household_id") or p.get("household_id") != member.get("household_id"):
        return common.response(403, {"error": "You can pick only someone from your own family. Ask an admin to link you."})
    _link_member(member, member["household_id"], pid)
    common.audit(member["phone"], "claim_person", pid)
    return common.response(200, {"ok": True})


def route_my_family(event: dict, member: dict) -> dict:
    data = directory.load()
    hid = member.get("household_id") or ""
    return common.response(200, {"family": [directory.person_out(data, x, member) for x in directory.family_of(data, hid)] if hid else []})
