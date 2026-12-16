"""The clan tree, built from the printed lists.

Gujarati names are written "surname · own name · father's (or husband's) name", so each person hangs under the
member of their family whose own name is their father's or husband's name. Wives sit beside their husbands.
A family whose head's father has the same name as someone in another family with the same surname and
native village is shown under that person as a likely branch: likely, because names repeat. Admins confirm.
"""
from __future__ import annotations

import os
import re
from collections import defaultdict

from boto3.dynamodb.conditions import Key

from . import common, directory
from .translit import loose_key, to_latin

WIFE = {"wife", "daughter-in-law", "grandson's wife", "brother's wife", "aunt (uncle's wife)"}


def _key(name: str | None) -> str:
    n = (name or "").strip()
    if not n:
        return ""
    k = loose_key(n if n.isascii() else to_latin(n))
    return re.sub(r"(bhay|bhai|ben)\b", "", k).strip()   # Pareshbhai -> paresh


def _node(p: dict) -> dict:
    hide = directory.hidden_fields(p)
    return {"id": p["id"], "no": p.get("no"), "name": p.get("full_name"),
            "name_en": None if "full_name_en" in hide else p.get("full_name_en"),
            "relation": p.get("relation_to_head"), "relation_en": p.get("relation_en"),
            "gender": None if "gender" in hide else p.get("gender"),
            "birth_year": None if "birth_year" in hide else p.get("birth_year"), "late": bool(p.get("is_deceased")),
            "spouses": [], "children": [], "branches": []}


def links() -> dict:
    """Admin-made links between families: household id -> the person its head descends from ("" = stands alone).
    They override the name-based guesses."""
    t = common.app_table()
    out, kw = {}, {"KeyConditionExpression": Key("pk").eq("treelink")}
    while True:
        r = t.query(**kw)
        out.update({it["sk"]: it for it in r.get("Items", [])})
        if "LastEvaluatedKey" not in r:
            return out
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def _rel(p: dict) -> str:
    return (directory.link_value(p, "relation_en") or "").lower()


def is_wife_rel(p: dict) -> bool:
    """Wife, daughter-in-law, granddaughter-in-law, brother's wife...: married into the family."""
    rel = _rel(p)
    if directory.link_value(p, "gender") == "M":
        return False
    return rel in WIFE or "wife" in rel or rel.endswith("daughter-in-law")


def household_tree(data: dict, hid: str) -> tuple[dict | None, dict]:
    members = directory.family_of(data, hid)
    if not members:
        return None, {}
    nodes = {p["id"]: _node(p) for p in members}
    by_first = defaultdict(list)
    for p in members:   # printed and current spelling both count, so a fix on either side still matches
        for k in {_key(directory.link_value(p, "first_name")), _key(p.get("first_name"))}:
            by_first[k].append(p)
    # the head's own father or mother, when listed, stands above the head
    father = next((p for p in members[1:] if _rel(p) == "father"), None)
    mother = next((p for p in members[1:] if _rel(p) == "mother"), None)
    top = father or mother or members[0]
    root = nodes[top["id"]]
    for p in members:
        if p is top:
            continue
        n = nodes[p["id"]]
        if p is members[0]:
            root["children"].append(n)
            continue
        if p is mother and father:
            root["spouses"].append(n)
            continue
        wife = is_wife_rel(p)
        # the member whose own name is this person's father's / husband's name (never themselves)
        cands = [c for c in by_first.get(_key(directory.link_value(p, "father_or_husband")), []) if c["id"] != p["id"]]
        if wife:
            cands = [c for c in cands if directory.link_value(c, "gender") != "F"] or cands
        parent = nodes[cands[0]["id"]] if cands else nodes[members[0]["id"]]
        (parent["spouses"] if wife else parent["children"]).append(n)
    return root, nodes


def build(data: dict, made: dict | None = None) -> list[dict]:
    """Surname -> native village -> family trees, with admin links and likely branches nested."""
    made = links() if made is None else made
    trees, all_nodes, meta = {}, {}, {}
    for hid, h in data["households"].items():
        root, nodes = household_tree(data, hid)
        if not root:
            continue
        head = data["people"][root["id"]]
        root["household_id"] = hid
        root["residence"] = (directory.place_label(data, h.get("residence_place_id")) or {}).get("name_en")
        trees[hid] = root
        meta[hid] = (head.get("surname") or "", h.get("native_place_id") or "", _key(directory.link_value(head, "father_or_husband")))
        for pid, n in nodes.items():
            all_nodes[pid] = (n, hid)
    placed = set()
    # links made by admins come first
    def _is_inside(hid: str, node: dict) -> bool:   # would linking create a loop?
        return any(b.get("household_id") == hid or _is_inside(hid, b) for b in node["branches"]) or \
            any(_is_inside(hid, c) for c in node["children"] + node["spouses"])
    for hid, row in made.items():
        if hid not in trees:
            continue
        parent = all_nodes.get(row.get("parent_pid") or "")
        if parent and parent[1] != hid and not _is_inside(parent[1], trees[hid]):
            trees[hid]["link"] = "admin"
            parent[0]["branches"].append(trees[hid])
        placed.add(hid)   # placed, or kept on its own by an admin
    # likely branches: the head's father is a man of the same surname and native village in another family
    index = defaultdict(list)
    for pid, (n, hid) in all_nodes.items():
        p = data["people"][pid]
        if directory.link_value(p, "gender") != "F" and not is_wife_rel(p):
            index[(meta[hid][0], meta[hid][1], _key(directory.link_value(p, "first_name")))].append((n, hid))
    for hid, (surname, native, father) in meta.items():
        if not father or hid in made:
            continue
        cands = [(n, h2) for n, h2 in index.get((surname, native, father), []) if h2 != hid]
        if len(cands) == 1 and not _is_inside(cands[0][1], trees[hid]):   # one man only, and never a loop
            trees[hid]["link"] = "likely"
            cands[0][0]["branches"].append(trees[hid])
            placed.add(hid)
    groups: dict = defaultdict(lambda: defaultdict(list))
    for hid, root in trees.items():
        if hid in placed:
            continue
        surname, native, _ = meta[hid]
        groups[surname][native].append(root)
    out = []
    for surname in sorted(groups, key=lambda s: -sum(len(v) for v in groups[s].values())):
        villages = []
        for native, roots in sorted(groups[surname].items(), key=lambda kv: -len(kv[1])):
            pl = directory.place_label(data, native) or {"name_gu": native or "—", "name_en": native or "Unknown"}
            villages.append({"native": pl, "families": sorted(roots, key=lambda r: r.get("name") or "")})
        out.append({"surname": surname, "surname_en": to_latin(surname) if surname else "", "villages": villages})
    return out


def route_tree(event: dict, member: dict) -> dict:
    """Every approved member sees the clan tree. Names, relations and age only; details people hid stay hidden."""
    common.audit(member["phone"], "view_tree")
    return common.response(200, {"tree": build(directory.load()), "can_manage": common.is_admin(member)})


def _apply_link(hid: str, parent_pid: str, by: str, why: str) -> str | None:
    data = directory.load()
    if hid not in data["households"]:
        return "Family not found."
    if parent_pid:
        p = data["people"].get(parent_pid)
        if not p:
            return "Person not found."
        if p.get("household_id") == hid:
            return "A family can't be linked under one of its own members."
        # no loops: the new parent must not sit inside this family's own branch
        def inside(node: dict) -> bool:
            return node["id"] == parent_pid or any(inside(x) for x in node["children"] + node["spouses"] + node["branches"])
        root = _find_family(build(data), hid)
        if root and inside(root):
            return "That would put the family inside itself."
    common.app_table().put_item(Item={"pk": "treelink", "sk": hid, "parent_pid": parent_pid, "by": by,
                                      "at": common.now_utc().isoformat(), "why": why[:300]})
    common.audit(by, "tree_link", hid, parent=parent_pid or "-")
    return None


def _find_family(groups: list[dict], hid: str) -> dict | None:
    def walk(n: dict):
        if n.get("household_id") == hid:
            return n
        for x in n["children"] + n["branches"]:
            f = walk(x)
            if f:
                return f
        return None
    for g in groups:
        for v in g["villages"]:
            for r in v["families"]:
                f = walk(r)
                if f:
                    return f
    return None


def route_link(event: dict, admin: dict) -> dict:
    """Admins: put a family under a person (drag and drop), keep it on its own, or undo back to the guess."""
    data = common.body_of(event)
    hid = str(data.get("household_id", ""))
    if data.get("undo"):
        common.app_table().delete_item(Key={"pk": "treelink", "sk": hid})
        common.audit(admin["phone"], "tree_unlink", hid)
        return common.response(200, {"ok": True})
    pid = str(data.get("parent_pid") or "")
    if not pid and data.get("parent_no"):
        try:
            pid = directory.load().get("by_no", {}).get(int(data["parent_no"])) or ""
        except (TypeError, ValueError):
            pid = ""
        if not pid:
            return common.response(404, {"error": "No person has that number."})
    err = _apply_link(hid, pid, admin["phone"], str(data.get("why", "")))
    return common.response(400, {"error": err}) if err else common.response(200, {"ok": True})


# --- members ask for a change; admins approve -----------------------------------------------------

def route_request(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    text = str(data.get("text", "")).strip()[:1000]
    if not text:
        return common.response(400, {"error": "Please say what should change."})
    if common.hit_limit(f"treereq#{member['phone']}", 10, 86400):
        return common.response(429, {"error": "You have sent a lot today. Please try again tomorrow."})
    d = directory.load()
    hid = str(data.get("household_id") or "")
    pid = str(data.get("parent_pid") or "")
    if data.get("parent_no") and not pid:
        try:
            pid = d.get("by_no", {}).get(int(data["parent_no"])) or ""
        except (TypeError, ValueError):
            pid = ""
    now = common.now_utc().isoformat()
    common.app_table().put_item(Item={"pk": "treereq", "sk": f"{now}#{os.urandom(3).hex()}", "phone": member["phone"],
                                      "household_id": hid if hid in d["households"] else "",
                                      "parent_pid": pid if pid in d["people"] else "", "text": text, "status": "open"})
    common.audit(member["phone"], "tree_request", hid or "-")
    return common.response(200, {"ok": True})


def route_requests(event: dict, admin: dict) -> dict:
    t = common.app_table()
    rows = t.query(KeyConditionExpression=Key("pk").eq("treereq"), ScanIndexForward=False, Limit=200).get("Items", [])
    d = directory.load()
    def head(hid):
        fam = directory.family_of(d, hid) if hid else []
        return fam[0].get("full_name") if fam else None
    out = [{"id": r["sk"], "at": r["sk"].split("#")[0], "phone": r.get("phone"), "text": r.get("text"),
            "household_id": r.get("household_id") or None, "family": head(r.get("household_id")),
            "parent_pid": r.get("parent_pid") or None,
            "parent": (d["people"].get(r.get("parent_pid") or "") or {}).get("full_name"),
            "status": r.get("status"), "note": r.get("note")} for r in rows]
    return common.response(200, {"items": out})


def route_answer(event: dict, admin: dict) -> dict:
    data = common.body_of(event)
    sk = str(data.get("id", ""))
    t = common.app_table()
    row = t.get_item(Key={"pk": "treereq", "sk": sk}).get("Item")
    if not row or row.get("status") != "open":
        return common.response(400, {"error": "This request is not open."})
    decision = data.get("decision")
    note = str(data.get("note", "")).strip()[:300]
    if decision == "approve" and row.get("household_id"):
        err = _apply_link(row["household_id"], row.get("parent_pid") or "", admin["phone"], f"request {sk}")
        if err:
            return common.response(400, {"error": err})
    elif decision == "reject" and not note:
        return common.response(400, {"error": "Please give the reason, so the member knows."})
    elif decision not in ("approve", "reject", "done"):
        return common.response(400, {"error": "Bad request."})
    row.update(status={"approve": "approved", "reject": "rejected", "done": "done"}[decision], note=note,
               answered_by=admin["phone"], answered_at=common.now_utc().isoformat())
    t.put_item(Item=row)
    common.audit(admin["phone"], f"tree_request_{row['status']}", sk)
    return common.response(200, {"status": row["status"]})
