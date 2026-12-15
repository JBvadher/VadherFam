"""The clan tree, built from the printed lists.

Gujarati names are written "surname · own name · father's (or husband's) name", so each person hangs under the
member of their family whose own name is their father's or husband's name. Wives sit beside their husbands.
A family whose head's father has the same name as someone in another family with the same surname and
native village is shown under that person as a likely branch: likely, because names repeat. Admins confirm.
"""
from __future__ import annotations

import re
from collections import defaultdict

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
    return {"id": p["id"], "name": p.get("full_name"), "name_en": p.get("full_name_en"),
            "relation": p.get("relation_to_head"), "relation_en": p.get("relation_en"),
            "gender": p.get("gender"), "birth_year": p.get("birth_year"), "late": bool(p.get("is_deceased")),
            "spouses": [], "children": [], "branches": []}


def household_tree(data: dict, hid: str) -> tuple[dict | None, dict]:
    members = directory.family_of(data, hid)
    if not members:
        return None, {}
    nodes = {p["id"]: _node(p) for p in members}
    by_first = defaultdict(list)
    for p in members:
        by_first[_key(p.get("first_name"))].append(p)
    root = nodes[members[0]["id"]]
    for p in members[1:]:
        n = nodes[p["id"]]
        is_wife = (p.get("relation_en") or "").lower() in WIFE or (p.get("gender") == "F" and (p.get("relation_en") or "").lower().endswith("wife"))
        # the member whose own name is this person's father's / husband's name (never themselves)
        cands = [c for c in by_first.get(_key(p.get("father_or_husband")), []) if c["id"] != p["id"]]
        parent = nodes[cands[0]["id"]] if cands else root
        (parent["spouses"] if is_wife else parent["children"]).append(n)
    return root, nodes


def build(data: dict) -> list[dict]:
    """Surname -> native village -> family trees, with likely branches nested."""
    trees, all_nodes, meta = {}, {}, {}
    for hid, h in data["households"].items():
        root, nodes = household_tree(data, hid)
        if not root:
            continue
        head = data["people"][root["id"]]
        root["household_id"] = hid
        root["residence"] = (directory.place_label(data, h.get("residence_place_id")) or {}).get("name_en")
        trees[hid] = root
        meta[hid] = (head.get("surname") or "", h.get("native_place_id") or "", _key(head.get("father_or_husband")))
        for pid, n in nodes.items():
            all_nodes[pid] = (n, hid)
    # likely branches: the head's father is a man of the same surname and native village in another family
    placed = set()
    index = defaultdict(list)
    for pid, (n, hid) in all_nodes.items():
        p = data["people"][pid]
        if p.get("gender") != "F":
            index[(meta[hid][0], meta[hid][1], _key(p.get("first_name")))].append((n, hid))
    for hid, (surname, native, father) in meta.items():
        if not father:
            continue
        cands = [(n, h2) for n, h2 in index.get((surname, native, father), []) if h2 != hid]
        if len(cands) == 1:   # only when the name points to exactly one man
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
    if not common.is_super(member):
        return common.response(403, {"error": "Only the super admin can see the whole clan tree."})
    common.audit(member["phone"], "view_tree")
    return common.response(200, {"tree": build(directory.load())})
