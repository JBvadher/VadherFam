"""Find map positions for every family's home address (Amazon Location Service, run once after an import).

    cd backend
    python scripts/geocode_households.py --table <DirectoryTableName>          # only families without a position
    python scripts/geocode_households.py --table <DirectoryTableName> --force  # look everything up again
                                         (replaces positions corrected by hand in the GEO rows; pins set by an
                                          admin on the website are kept)

Needs AWS credentials allowed to call geo-places:Geocode in ap-south-1. Positions are written to DynamoDB
(GEO rows) only; this prints counts, never addresses. Families whose address is just the village name keep
the village pin. A pin an admin set by hand on the website always wins.
"""
from __future__ import annotations

import argparse
import os
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--table", required=True)
    ap.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-south-1"))
    ap.add_argument("--endpoint", default=os.environ.get("DYNAMODB_ENDPOINT"))
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    os.environ["DIRECTORY_TABLE"] = args.table
    os.environ["AWS_DEFAULT_REGION"] = args.region
    if args.endpoint:
        os.environ["DYNAMODB_ENDPOINT"] = args.endpoint
    from handlers import common, directory, geo, profiles

    data = directory.load(force=True)
    t = common.directory_table()
    client = geo._client()
    counts = Counter()
    for hid, h in sorted(data["households"].items()):
        addr = (h.get("residence_text") or "").strip()
        if not addr or not re.search(r"[,\d]", addr):  # just a village or town name
            counts["village/town pin"] += 1
            continue
        if h.get("geo") and not args.force:
            counts["already had a position"] += 1
            continue
        found = geo.geocode(addr, h.get("city", ""), profiles._place_near(data, h), client=client)
        if found:
            t.put_item(Item={"pk": f"HH#{hid}", "sk": "GEO", **{k: str(v) for k, v in found.items()}})
            counts[found["precision"]] += 1
        else:
            counts["not found (town pin)"] += 1
    print("Families by map precision:", dict(counts))


if __name__ == "__main__":
    main()
