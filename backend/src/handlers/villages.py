"""Village pages (families by native village, with a short history and temple note kept by admins) and the
daily birthday and anniversary list admins can share on WhatsApp."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from . import common, directory

IST = timezone(timedelta(hours=5, minutes=30))
INFO = {"temple": 1000, "history": 3000, "notes": 1500}


def _info(pid: str) -> dict:
    return common.app_table().get_item(Key={"pk": "village", "sk": pid}).get("Item") or {}


def _head(d: dict, hid: str) -> dict | None:
    fam = directory.family_of(d, hid)
    return fam[0] if fam else None


def route_list(event: dict, member: dict) -> dict:
    d = directory.load()
    by: dict[str, dict] = {}
    for h in d["households"].values():
        pid = h.get("native_place_id")
        if not pid or pid not in d["places"]:
            continue
        v = by.setdefault(pid, {"place": directory.place_label(d, pid), "households": 0, "people": 0, "surnames": set()})
        v["households"] += 1
        fam = directory.family_of(d, h["id"])
        v["people"] += len(fam)
        v["surnames"].update(p.get("surname") for p in fam if p.get("surname"))
    out = [{**v, "surnames": sorted(v["surnames"])} for v in by.values()]
    out.sort(key=lambda v: -v["households"])
    return common.response(200, {"villages": out})


def route_one(event: dict, member: dict) -> dict:
    pid = common.query_of(event).get("id", "")
    d = directory.load()
    if pid not in d["places"]:
        return common.response(404, {"error": "Not found."})
    families = []
    for h in d["households"].values():
        if h.get("native_place_id") != pid:
            continue
        head = _head(d, h["id"])
        families.append({
            "household_id": h["id"], "members": len(directory.family_of(d, h["id"])),
            "head_id": (head or {}).get("id"), "head_name": (head or {}).get("full_name"),
            "head_name_en": (head or {}).get("full_name_en"), "surname": (head or {}).get("surname"),
            "residence": directory.place_label(d, h.get("residence_place_id")), "residence_text": h.get("residence_text") if directory.address_visible(h, member) else None,
        })
    families.sort(key=lambda f: (f.get("surname") or "", f.get("head_name") or ""))
    info = _info(pid)
    return common.response(200, {
        "place": directory.place_label(d, pid), "families": families,
        "info": {k: info.get(k, "") for k in INFO}, "updated_at": info.get("updated_at"),
        "can_edit": common.is_admin(member),
    })


def route_save(event: dict, admin: dict) -> dict:
    data = common.body_of(event)
    pid = str(data.get("id", ""))
    if pid not in directory.load()["places"]:
        return common.response(404, {"error": "Not found."})
    item = {"pk": "village", "sk": pid, "updated_at": common.now_utc().isoformat(), "updated_by": admin["phone"]}
    for k, n in INFO.items():
        item[k] = str(data.get(k, "")).strip()[:n]
    common.app_table().put_item(Item=item)
    common.audit(admin["phone"], "village_saved", pid)
    return common.response(200, {"ok": True})


def _same_day(value: str | None, day: date) -> bool:
    return bool(value) and len(value) == 10 and value[5:] == day.strftime("%m-%d")


def _day(raw: str) -> date | None:
    try:
        return date.fromisoformat(raw) if raw else datetime.now(IST).date()
    except ValueError:
        return None


def _lists(d: dict, day: date) -> tuple[list[dict], list[dict]]:
    """Birthdays and wedding anniversaries on a day, from dates members entered. People who hid their
    birth details are left out, because these lists are shown to everyone and shared."""
    birthdays, anniversaries = [], []
    for p in d["people"].values():
        if p.get("is_deceased") or "birth_date" in directory.hidden_fields(p):
            continue
        row = {"id": p["id"], "name": p.get("full_name"), "name_en": p.get("full_name_en")}
        if _same_day(p.get("birth_date"), day):
            birthdays.append({**row, "age": day.year - int(p["birth_date"][:4])})
        if _same_day(p.get("anniversary_date"), day):
            anniversaries.append({**row, "years": day.year - int(p["anniversary_date"][:4])})
    return birthdays, anniversaries


def route_birthdays_today(event: dict, member: dict) -> dict:
    """For every member: today's (or another day's) birthdays and anniversaries, with the person's own
    number for wishes when they show it."""
    day = _day(common.query_of(event).get("date", ""))
    if not day:
        return common.response(400, {"error": "Bad date."})
    d = directory.load()
    birthdays, anniversaries = _lists(d, day)
    for row in birthdays + anniversaries:
        p = d["people"].get(row["id"]) or {}
        hide = directory.hidden_fields(p)
        row["mobile"] = next((p[k] for k in ("whatsapp", "mobile") if p.get(k) and k not in hide), None)
    return common.response(200, {"date": day.isoformat(), "birthdays": birthdays, "anniversaries": anniversaries})


def route_birthdays(event: dict, admin: dict) -> dict:
    """For admins: the same lists with a message ready to share in the community's WhatsApp groups."""
    day = _day(common.query_of(event).get("date", ""))
    if not day:
        return common.response(400, {"error": "Bad date."})
    birthdays, anniversaries = _lists(directory.load(), day)
    lines = [f"🌸 {day.strftime('%d-%m-%Y')} · રાજપૂત નાડોદા પરિવાર"]
    if birthdays:
        lines += ["", "🎂 જન્મદિવસની શુભેચ્છા · Happy birthday"] + [f"• {b['name']}" for b in birthdays]
    if anniversaries:
        lines += ["", "💐 લગ્નતિથિની શુભેચ્છા · Happy anniversary"] + [f"• {a['name']}" for a in anniversaries]
    return common.response(200, {"date": day.isoformat(), "birthdays": birthdays, "anniversaries": anniversaries,
                                 "message": "\n".join(lines) if birthdays or anniversaries else ""})
