"""Load a family list into the directory table.

    cd backend
    python scripts/import_directory.py ../data/private/family-list-extracted.json --table <DirectoryTableName>

The JSON holds real people's details, so it stays in data/private/ (ignored by git). Run with AWS credentials
for the account (ap-south-1). Safe to run again: items are overwritten by their IDs.
Add --endpoint http://localhost:8000 to load a local DynamoDB instead.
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

RESIDENCE_PLACES = [
    (r"કરમસદ", "karamsad"),
    (r"વિદ્યાનગર|વિધાનગર", "vallabh-vidyanagar"),
    (r"નડીયાદ|નડિયાદ", "nadiad"),
    (r"મોગરી", "mogri"),
    (r"આણંદ|આંણદ", "anand"),
    (r"રાજકોટ", "rajkot"),
    (r"ભુપગઢ", "bhupgadh"),
]
NATIVE_PLACES = [(r"ભુપગઢ", "bhupgadh"), (r"અણીયારા|અણીયાળા", "aniyara"), (r"ભાડુઈ", "bhadui")]
STATUS = {"પરણિત": "married", "અપરણિત": "unmarried"}
LIST_YEAR = 2026  # ages in the printed lists are as of this year


def match(text: str, table) -> str | None:
    return next((pid for rx, pid in table if re.search(rx, text or "")), None)


def parse_birth(text: str, kind: str) -> dict:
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
            "native_place_id": native_id, "residence_place_id": match(residence, RESIDENCE_PLACES) or native_id,
            "residence_text": residence, "inlaws_text": inlaws, "occupation_text": occ, "note": note,
        }))
        for value in [v.strip() for v in (phones or "").split(",") if v.strip()]:
            d = phone_digits(value)
            if d:
                items.append({"pk": f"PHONE#{d}", "sk": "PHONE", "household_id": hid, "display": value})
    for p in data["people"]:
        (pid, hid, no, name, surname, first, fh, rel, rel_en, gender, birth, kind, edu, status_gu, _status_en,
         _native, _residence, _src) = p[:18]
        head = int(no or 0) == 1
        items.append(clean({
            "pk": f"PERSON#{pid}", "sk": "PERSON", "id": pid, "household_id": hid, "member_no": no,
            "full_name": name, "full_name_en": to_latin(name), "surname": surname, "first_name": first,
            "father_or_husband": fh, "relation_to_head": rel, "relation_en": rel_en,
            "gender": gender if gender in ("M", "F") else None, "birth_text": birth, "birth_kind": kind,
            **parse_birth(birth, kind), "education": edu if edu and edu != "-" else None,
            "marital_status": STATUS.get(status_gu),
            # The list prints one line of work per family. It belongs to the head (and sometimes also names
            # other members' jobs), so only the head carries it; everyone can fill in their own on the site.
            "occupation": occupation.get(hid) if head else None,
            "occupation_from_list": True if head and occupation.get(hid) else None,
        }))
    return items


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--table", default=os.environ.get("DIRECTORY_TABLE", "VadherDirectory"))
    ap.add_argument("--endpoint", default=os.environ.get("DYNAMODB_ENDPOINT"))
    ap.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-south-1"))
    args = ap.parse_args()

    import boto3
    data = json.loads(Path(args.file).read_text())
    places = json.loads((HERE.parent / "reference" / "places.json").read_text())
    terms = json.loads((HERE.parent / "reference" / "professions.json").read_text())
    items = build_items(data, places, terms)

    db = boto3.resource("dynamodb", region_name=args.region, endpoint_url=args.endpoint)
    table = db.Table(args.table)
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
