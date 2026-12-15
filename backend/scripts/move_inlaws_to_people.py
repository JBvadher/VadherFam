"""One-off: in-laws used to be saved once per family; now each person has their own.

For every family whose in-laws were edited on the website, the edited text moves to the person who typed it
(if they belong to that family), otherwise to the head; the family goes back to its printed line, which only
the head inherits. Prints counts only. Dry run unless --apply.

    python scripts/move_inlaws_to_people.py --directory <DirectoryTable> --app <AppTable> [--apply]
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--directory", required=True)
    ap.add_argument("--app", required=True)
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--endpoint", default=os.environ.get("DYNAMODB_ENDPOINT"))
    args = ap.parse_args()
    os.environ.update(DIRECTORY_TABLE=args.directory, APP_TABLE=args.app)
    os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
    if args.endpoint:
        os.environ["DYNAMODB_ENDPOINT"] = args.endpoint
    from handlers import auth, common, directory

    t = common.directory_table()
    data = directory.load(force=True)
    moved = 0
    for hid in data["households"]:
        edit = t.get_item(Key={"pk": f"HH#{hid}", "sk": "EDIT"}).get("Item")
        text = ((edit or {}).get("fields") or {}).get("inlaws_text")
        if not text:
            continue
        editor = auth.get_member(edit.get("updated_by", "")) or {}
        family = directory.family_of(data, hid)
        target = next((p for p in family if p["id"] == editor.get("person_id")), family[0] if family else None)
        if not target:
            continue
        moved += 1
        if args.apply:
            pk = f"PERSON#{target['id']}"
            pe = t.get_item(Key={"pk": pk, "sk": "EDIT"}).get("Item") or {"pk": pk, "sk": "EDIT", "fields": {}}
            pe["fields"].setdefault("inlaws_text", text)
            pe.update(updated_by=edit.get("updated_by", "migration"), updated_at=common.now_utc().isoformat())
            t.put_item(Item=pe)
            del edit["fields"]["inlaws_text"]
            t.put_item(Item=edit)
    print(f"{'Moved' if args.apply else 'Would move'} in-laws for {moved} families.")


if __name__ == "__main__":
    main()
