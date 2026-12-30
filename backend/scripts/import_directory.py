"""Load a family list into the directory table.

    cd backend
    python scripts/import_directory.py ../data/private/family-list-extracted.json --table <DirectoryTableName>

The JSON holds real people's details, so it stays in data/private/ (ignored by git). Run with AWS credentials
for the account (ap-south-1). Safe to run again: items are overwritten by their IDs.
Add --endpoint http://localhost:8000 to load a local DynamoDB instead.

To add another list to a live site, use --new-only. It checks first and prints what it would do; add --apply to
write. It never changes or removes anything already there: it stops if any family or person ID exists, and a
number already listed under another family stays with that family.

    python scripts/import_directory.py ../data/private/<new-list>.json --table <DirectoryTableName> --new-only
    (then the same again with --app-table <AppTableName> --apply)
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "src"))

from handlers.common import phone_digits  # noqa: E402
from handlers.translit import to_latin  # noqa: E402

RESIDENCE_PLACES = [   # first match wins, so towns come before the district city that follows them in an address
    (r"કરમસદ", "karamsad"),
    (r"વિદ્યાનગર|વિધાનગર", "vallabh-vidyanagar"),
    (r"નડીયાદ|નડિયાદ", "nadiad"),
    (r"મોગરી", "mogri"),
    (r"આણંદ|આંણદ", "anand"),
    (r"રાજકોટ", "rajkot"),
    (r"ભુપગઢ", "bhupgadh"),
    (r"કામરેજ", "kamrej"),
    (r"કિમ(?![\u0A80-\u0AFF])", "kim"),
    (r"પલસાણા", "palsana"),
    (r"માંડવી", "mandvi-surat"),
    (r"વેસ્મા", "vesma"),
    (r"અંકલેશ્વર", "ankleshwar"),
    (r"ભરૂચ", "bharuch"),
    (r"સુરેન્દ્રનગર", "surendranagar"),
    (r"ખાત્રજ", "khatraj"),
    (r"સાણંદ", "sanand"),
    (r"અમદાવાદ|કાશીન્દ્રા", "ahmedabad"),
    (r"કુવાડવા", "kuvadva"),
    (r"ત્રંબા", "tramba"),
    (r"ન્યુ મુંબઈ|નવી મુંબઈ", "navi-mumbai"),
    (r"સુરત", "surat"),
]
NATIVE_PLACES = [(r"ભુપગઢ", "bhupgadh"), (r"અણીયારા|અણીયાળા", "aniyara"), (r"ભાડુઈ", "bhadui"),
                 (r"^સર$", "sar"), (r"વેજાગામ", "vejagam"), (r"નાના ઉંમવાડા", "nana-umvada"),
                 (r"રાજસમઢીયાળા", "raj-samadhiyala"), (r"કોટડાસાંગણી", "kotda-sangani")]
STATUS = {"પરણિત": "married", "અપરણિત": "unmarried", "widow": "widowed"}
LIST_YEAR = 2026  # ages in the printed lists are as of this year


def match(text: str, table) -> str | None:
    return next((pid for rx, pid in table if re.search(rx, text or "")), None)


def residence_place(text: str) -> str | None:
    """Where the family lives: "now: <town>" beats the village, and a village address may mention other towns."""
    now = re.search(r"હાલ\s*:?\s*(.+)", text or "")
    if now:
        return match(now.group(1), RESIDENCE_PLACES)
    if "ભુપગઢ" in (text or ""):
        return "bhupgadh"
    return match(text, RESIDENCE_PLACES)


def parse_birth(text: str, kind: str) -> dict:
    if kind == "check":   # misprinted or impossible: keep the printed text, but no year
        return {}
    m = re.fullmatch(r"(\d{1,2})-(\d{1,2})-(\d{4})", text or "")
    if m:
        return {"birth_year": int(m.group(3))}
    if re.fullmatch(r"\d{4}", text or ""):
        return {"birth_year": int(text)}
    a = re.match(r"(\d{1,3})", text or "")
    if (kind or "").startswith("age") and a:
        return {"birth_year": LIST_YEAR - int(a.group(1))}
    return {}


def clean(d: dict) -> dict:
    out = {}
    for k, v in d.items():
        if v is None or v == "":
            continue
        out[k] = Decimal(str(v)) if isinstance(v, float) else v
    return out


def build_items(data: dict, places: list, terms: list) -> list[dict]:
    """Rows written by the import. Edits made on the website live in separate EDIT rows and are never touched."""
    items = [clean({"pk": f"PLACE#{p['id']}", "sk": "PLACE", **p}) for p in places]
    items += [clean({"pk": f"TERM#{t['code']}", "sk": "TERM", **t}) for t in terms]
    occupation = {}
    for h in data["households"]:
        hid, source, page, no, _head, _n, native, residence, inlaws, occ, phones, note = h
        native_id = match(native, NATIVE_PLACES)
        occupation[hid] = occ if occ and occ.strip() not in ("-", "") else None
        items.append(clean({
            "pk": f"HH#{hid}", "sk": "HH", "id": hid, "source": source, "source_page": page, "printed_no": no,
            "native_place_id": native_id, "residence_place_id": residence_place(residence) or native_id,
            "residence_text": residence, "inlaws_text": inlaws, "occupation_text": occ, "note": note,
        }))
        for value in [v.strip() for v in (phones or "").split(",") if v.strip()]:
            d = phone_digits(value)
            if d:
                items.append({"pk": f"PHONE#{d}", "sk": "PHONE", "household_id": hid, "display": value})
    for p in data["people"]:
        (pid, hid, no, name, surname, first, fh, rel, rel_en, gender, birth, kind, edu, status_gu, _status_en,
         _native, _residence, _src) = p[:18]
        extra = p[18] if len(p) > 18 else {}
        head = int(no or 0) == 1
        items.append(clean({
            "pk": f"PERSON#{pid}", "sk": "PERSON", "id": pid, "household_id": hid, "member_no": no,
            "full_name": name, "full_name_en": to_latin(name), "surname": surname, "first_name": first,
            "father_or_husband": fh, "relation_to_head": rel, "relation_en": rel_en,
            "gender": gender if gender in ("M", "F") else None, "birth_text": birth, "birth_kind": kind,
            **parse_birth(birth, kind), "education": edu if edu and edu != "-" else None,
            "is_deceased": True if extra.get("is_deceased") else None,
            "marital_status": STATUS.get(status_gu),
            # The list prints one line of work per family. It belongs to the head (and sometimes also names
            # other members' jobs), so only the head carries it; everyone can fill in their own on the site.
            "occupation": occupation.get(hid) if head else None,
            "occupation_from_list": True if head and occupation.get(hid) else None,
        }))
    return items


def scan(table) -> list[dict]:
    rows, kw = [], {}
    while True:
        page = table.scan(**kw)
        rows += page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            return rows
        kw["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def number_people(items: list[dict], live: list[dict], app_table: str, endpoint: str | None, region: str) -> None:
    """Give the new people their short numbers now, before anyone can see them. The website would do it on its
    next page view, but for a long list that takes longer than one request may last."""
    os.environ["AWS_DEFAULT_REGION"] = region
    if endpoint:
        os.environ["DYNAMODB_ENDPOINT"] = endpoint
    from handlers import common, directory
    common.APP_TABLE = app_table   # read once when the module loads, so an environment variable is too late here
    directory.person_numbers({i["id"]: i for i in live + items if i["sk"] == "PERSON"})


def add_new(table, items: list[dict], apply: bool, before_write=None) -> list[dict]:
    """Add a list next to what is already there. Returns the rows written (or that would be written)."""
    live = scan(table)
    have = {(i["pk"], i["sk"]) for i in live}
    clash = sorted(i["id"] for i in items if i["sk"] in ("HH", "PERSON") and (i["pk"], i["sk"]) in have)
    if clash:
        raise SystemExit(f"Stopped, nothing written: {len(clash)} IDs already exist, e.g. {', '.join(clash[:5])}")
    new, seen = [], set(have)
    for i in items:
        key = (i["pk"], i["sk"])
        if key in seen:
            if i["sk"] == "PHONE":
                print(f"  number of {i['household_id']} is already listed under another family; left there")
            continue
        seen.add(key)
        new.append(i)
    # the same person may already have been typed in on the website, or have a login on a listed number
    edits = {i["pk"]: i.get("fields") or {} for i in live if i["sk"] == "EDIT"}
    names = {}
    for i in live:
        if i["sk"] == "PERSON":
            for n in {i.get("full_name"), edits.get(i["pk"], {}).get("full_name")} - {None, ""}:
                names.setdefault(" ".join(n.split()), []).append(i["id"])
    for i in new:
        if i["sk"] == "PERSON" and i["full_name"] in names:
            print(f"  same name: {i['id']} and {', '.join(names[i['full_name']])}")
    edited = {phone_digits(str(v)): pk for pk, f in edits.items() if pk.startswith("HH#") for v in f.get("phones") or []}
    for i in new:
        if i["sk"] == "PHONE" and i["pk"][6:] in edited:
            print(f"  number of {i['household_id']} was typed on the website for {edited[i['pk'][6:]]}")
    if apply:
        if before_write:
            before_write(new, live)
        with table.batch_writer() as b:
            for i in new:
                b.put_item(Item=i)
    return new


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--table", default=os.environ.get("DIRECTORY_TABLE", "VadherDirectory"))
    ap.add_argument("--endpoint", default=os.environ.get("DYNAMODB_ENDPOINT"))
    ap.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-south-1"))
    ap.add_argument("--new-only", action="store_true", help="add families without touching anything already there")
    ap.add_argument("--app-table", help="with --new-only --apply: the AppTableName output")
    ap.add_argument("--apply", action="store_true", help="with --new-only: write (otherwise only check)")
    args = ap.parse_args()

    import boto3
    data = json.loads(Path(args.file).read_text())
    places = json.loads((HERE.parent / "reference" / "places.json").read_text())
    terms = json.loads((HERE.parent / "reference" / "professions.json").read_text())
    items = build_items(data, places, terms)

    db = boto3.resource("dynamodb", region_name=args.region, endpoint_url=args.endpoint)
    table = db.Table(args.table)
    if args.new_only:
        if args.apply and not args.app_table:
            ap.error("--apply needs --app-table, to number the new people")
        new = add_new(table, items, args.apply,
                      lambda n, live: number_people(n, live, args.app_table, args.endpoint, args.region))
        kinds = {}
        for it in new:
            kinds[it["sk"]] = kinds.get(it["sk"], 0) + 1
        print(("Added" if args.apply else "Would add (nothing written yet)") + f": {kinds}")
        return
    # numbers can change between editions: drop old phone rows of the households in this file first
    hids = {h[0] for h in data["households"]}
    old, kw = [], {"FilterExpression": "sk = :p", "ExpressionAttributeValues": {":p": "PHONE"}}
    while True:
        page = table.scan(**kw)
        old += [i for i in page.get("Items", []) if i.get("household_id") in hids]
        if "LastEvaluatedKey" not in page:
            break
        kw["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    with table.batch_writer(overwrite_by_pkeys=["pk", "sk"]) as b:
        for i in old:
            b.delete_item(Key={"pk": i["pk"], "sk": i["sk"]})
    with table.batch_writer(overwrite_by_pkeys=["pk", "sk"]) as b:
        for it in items:
            b.put_item(Item=it)
    kinds = {}
    for it in items:
        kinds[it["sk"]] = kinds.get(it["sk"], 0) + 1
    unplaced = [i["id"] for i in items if i["sk"] == "HH" and not i.get("residence_place_id")]
    print(f"Wrote {len(items)} items to {args.table}: {kinds}")
    if unplaced:
        print("No map place for:", ", ".join(unplaced))


if __name__ == "__main__":
    main()
