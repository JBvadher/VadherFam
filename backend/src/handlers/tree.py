"""The clan tree, built from the printed lists.

Gujarati names are written "surname · own name · father's (or husband's) name", so each person hangs under the
member of their family whose own name is their father's or husband's name. Wives sit beside their husbands.
A family whose head's father has the same name as someone in another family with the same surname and
native village is shown under that person as a likely branch: likely, because names repeat. Admins confirm.

Every box hangs under exactly one other box (a "pointer": who, and as a child or as a wife/husband). Pointers come
from, strongest first: what an admin set, the printed family itself, the likely guess from names. What admins set:
  treelink / <household id or forefather id>   a whole family (or an added forefather) sits under parent_pid
  treeperson / <person id>                     one person, with everyone below them, sits under parent_pid
  treeanc / F-<id>                             a forefather who is not in any list, added to join branches
  treelog / <time>#<id>                        what each change replaced, so it can be undone
An empty parent_pid means "stands on their own".
"""
from __future__ import annotations

import os
import re
from collections import defaultdict

from boto3.dynamodb.conditions import Key

from . import common, directory
from .translit import loose_key, to_latin

WIFE = {"wife", "daughter-in-law", "grandson's wife", "brother's wife", "aunt (uncle's wife)"}


MIN_PARENT_GAP = 14   # a father or mother is at least this much older; closer than that, the name match is a coincidence
MAX_PARENT_GAP = 75


def _key(name: str | None) -> str:
    n = (name or "").strip()
    if not n:
        return ""
    k = loose_key(n if n.isascii() else to_latin(n))
    return re.sub(r"(bhay|bhai|ben)\b", "", k).strip()   # Pareshbhai -> paresh


def _node(p: dict) -> dict:
    hide = directory.hidden_fields(p)
    n = {"id": p["id"], "no": p.get("no"), "name": p.get("full_name"), "surname": p.get("surname"),
         "name_en": None if "full_name_en" in hide else p.get("full_name_en"),
         "relation": p.get("relation_to_head"), "relation_en": p.get("relation_en"),
         "gender": None if "gender" in hide else p.get("gender"),
         "birth_year": None if "birth_year" in hide else p.get("birth_year"), "late": bool(p.get("is_deceased"))}
    return {**{k: v for k, v in n.items() if v not in (None, "", False)}, "spouses": [], "children": [], "branches": []}


def _rows(pk: str) -> dict:
    t = common.app_table()
    out, kw = {}, {"KeyConditionExpression": Key("pk").eq(pk)}
    while True:
        r = t.query(**kw)
        out.update({it["sk"]: it for it in r.get("Items", [])})
        if "LastEvaluatedKey" not in r:
            return out
        kw["ExclusiveStartKey"] = r["LastEvaluatedKey"]


def links() -> dict:
    """Admin-made links between families: household id -> the person its head descends from ("" = stands alone).
    They override the name-based guesses."""
    return _rows("treelink")


def _rel(p: dict) -> str:
    return (directory.link_value(p, "relation_en") or "").lower()


def is_wife_rel(p: dict) -> bool:
    """Wife, daughter-in-law, granddaughter-in-law, brother's wife...: married into the family."""
    rel = _rel(p)
    if directory.link_value(p, "gender") == "M":
        return False
    return rel in WIFE or "wife" in rel or rel.endswith("daughter-in-law")


def _gap(parent: dict, child: dict) -> int | None:
    """Years between two people, when both birth years are known."""
    try:
        return int(child["birth_year"]) - int(parent["birth_year"])
    except (KeyError, TypeError, ValueError):
        return None


def _old_enough(parent: dict, child: dict) -> bool:
    g = _gap(parent, child)
    return g is None or g >= MIN_PARENT_GAP


def _reaches(ptr: dict, start: str, target: str) -> bool:
    """Is `target` the same as `start`, or anywhere above it?"""
    seen, cur = set(), start
    while cur and cur not in seen:
        if cur == target:
            return True
        seen.add(cur)
        cur = (ptr.get(cur) or ("",))[0]
    return False


def _household_pointers(members: list[dict]) -> tuple[str, dict]:
    """Who hangs under whom inside one printed family: (id of the top person, {person id: (parent id, kind)})."""
    by_first = defaultdict(list)
    for p in members:   # printed and current spelling both count, so a fix on either side still matches
        for k in {_key(directory.link_value(p, "first_name")), _key(p.get("first_name"))}:
            by_first[k].append(p)
    # the head's own father or mother, when listed, stands above the head
    head = members[0]
    father = next((p for p in members[1:] if _rel(p) == "father"), None)
    mother = next((p for p in members[1:] if _rel(p) == "mother"), None)
    top = father or mother or head
    ptr = {}
    if top is not head:
        ptr[head["id"]] = (top["id"], "child")
    if mother and father:
        ptr[mother["id"]] = (father["id"], "spouse")
    for p in members:
        if p is top or p is head or p["id"] in ptr:
            continue
        wife = is_wife_rel(p)
        # the member whose own name is this person's father's / husband's name (never themselves)
        cands = [c for c in by_first.get(_key(directory.link_value(p, "father_or_husband")), []) if c["id"] != p["id"]]
        if wife:
            cands = [c for c in cands if directory.link_value(c, "gender") != "F"] or cands
        else:
            cands = [c for c in cands if _old_enough(c, p)]
        cands = [c for c in cands if not _reaches(ptr, c["id"], p["id"])]   # a grandson named after his grandfather
        ptr[p["id"]] = (cands[0]["id"] if cands else head["id"], "spouse" if wife else "child")
    return top["id"], ptr


def _attach(nodes: dict, ptr: dict, order: list[str], branch: set[str]) -> None:
    """Hang every box under the one it points to. Children of a wife show under the couple, that is her husband."""
    for pid in order:
        if pid not in ptr:
            continue
        parent, kind = ptr[pid]
        up = ptr.get(parent)
        if up and up[1] == "spouse":
            parent = up[0]
        nodes[parent]["spouses" if kind == "spouse" else "branches" if pid in branch else "children"].append(nodes[pid])


def household_tree(data: dict, hid: str) -> tuple[dict | None, dict]:
    """One printed family on its own, without links to other families."""
    members = directory.family_of(data, hid)
    if not members:
        return None, {}
    nodes = {p["id"]: _node(p) for p in members}
    top, ptr = _household_pointers(members)
    _attach(nodes, ptr, [p["id"] for p in members], set())
    return nodes[top], nodes


def _forefather(row: dict) -> dict:
    """An added forefather, shaped like a person row."""
    return {"id": row["sk"], "full_name": row.get("name"), "full_name_en": row.get("name_en"), "surname": row.get("surname"),
            "first_name": row.get("first_name"), "father_or_husband": row.get("father"), "gender": "M", "is_deceased": True}


def _place_index(data: dict) -> dict:
    out = {}
    for pid, pl in data["places"].items():
        for name in (pl.get("name_gu"), pl.get("name_en")):
            if name:
                out[_place_key(name)] = pid
    return out


def _place_key(name: str) -> str:
    n = (name or "").strip()
    return loose_key(n if n.isascii() else to_latin(n))


class Clan:
    """The whole clan as pointers, before it is drawn. Used to draw it, and to check a change before saving it."""

    def __init__(self, data: dict, made: dict | None = None, people_made: dict | None = None, added: dict | None = None):
        self.data = data
        self.made = links() if made is None else made
        self.people_made = _rows("treeperson") if people_made is None else people_made
        self.added_rows = _rows("treeanc") if added is None else added
        self.added = {k: _forefather(r) for k, r in self.added_rows.items()}
        self.people = {**data["people"], **self.added}
        self.top: dict[str, str] = {}        # household or forefather id -> its top person
        self.unit: dict[str, str] = {}       # top person -> household or forefather id
        self.home: dict[str, str] = {}       # person -> household id
        self.ptr: dict[str, tuple] = {}      # person -> (parent person, "child" | "spouse")
        self.link: dict[str, str] = {}       # person -> "admin" | "likely" | "alone"
        self.order: list[str] = []
        self.native: dict[str, str] = {}     # household or forefather id -> native village
        self._read_families()
        self._apply_made()
        self._guess()

    def _read_families(self) -> None:
        members = defaultdict(list)
        for p in self.data["people"].values():
            members[p.get("household_id")].append(p)
        for hid, h in self.data["households"].items():
            fam = sorted(members.get(hid, []), key=lambda x: int(x.get("member_no") or 99))
            if not fam:
                continue
            top, ptr = _household_pointers(fam)
            self.top[hid], self.unit[top] = top, hid
            self.native[hid] = h.get("native_place_id") or ""
            self.ptr.update(ptr)
            self.order += [p["id"] for p in fam]
            self.home.update({p["id"]: hid for p in fam})
        for fid, row in self.added_rows.items():
            self.top[fid], self.unit[fid] = fid, fid
            self.native[fid] = row.get("native_place_id") or ""
            self.order.append(fid)

    def _set(self, pid: str, row: dict) -> None:
        parent = row.get("parent_pid") or ""
        if not parent:
            self.ptr.pop(pid, None)
            self.link[pid] = "alone"
        elif parent in self.people and not _reaches(self.ptr, parent, pid):
            self.ptr[pid] = (parent, "spouse" if row.get("as") == "spouse" else "child")
            self.link[pid] = "admin"

    def _apply_made(self) -> None:
        todo = [(r.get("at", ""), pid, r) for pid, r in self.people_made.items() if pid in self.data["people"]]
        todo += [(r.get("at", ""), self.top[u], r) for u, r in self.made.items() if u in self.top]
        # detach everything first, so a chain of changes never looks like a loop halfway through
        for _, pid, r in todo:
            if not r.get("parent_pid") or r["parent_pid"] in self.people:
                self.ptr.pop(pid, None)
        for _, pid, r in sorted(todo, key=lambda x: (x[0], x[1])):
            self._set(pid, r)

    def _men(self) -> dict:
        """(surname, own name) -> men, to look up a head's father by name."""
        index = defaultdict(list)
        for pid in self.order:
            p = self.people[pid]
            if directory.link_value(p, "gender") != "F" and not is_wife_rel(p):
                index[(p.get("surname") or "", _key(directory.link_value(p, "first_name")))].append(pid)
        return index

    def native_of(self, pid: str) -> str:
        return self.native.get(self.home.get(pid) or pid, "")

    def _fathers(self, pid: str) -> list[str]:
        """Men in other families whose own name is this person's father's name, same surname, old enough."""
        p = self.people[pid]
        father = _key(directory.link_value(p, "father_or_husband"))
        if not father:
            return []
        return [c for c in self.men.get((p.get("surname") or "", father), [])
                if self.home.get(c, c) != self.home.get(pid, pid) and _old_enough(self.people[c], p)]

    def _guess(self) -> None:
        """Likely branches: the head's father is the one man of that name, surname and native village elsewhere."""
        self.men = self._men()
        for unit, pid in self.top.items():
            if pid in self.ptr or pid in self.link:
                continue
            cands = [c for c in self._fathers(pid) if self.native_of(c) == self.native[unit]]
            if len(cands) == 1 and not _reaches(self.ptr, cands[0], pid):   # one man only, and never a loop
                self.ptr[pid] = (cands[0], "child")
                self.link[pid] = "likely"

    def suggestions(self, pid: str) -> list[dict]:
        """Who this family may come from, best first, with the reasons."""
        p, out = self.people[pid], []
        current = (self.ptr.get(pid) or ("",))[0]
        for c in self._fathers(pid):
            if c == current or _reaches(self.ptr, c, pid):
                continue
            why = ["name"]
            if self.native_of(c) and self.native_of(c) == self.native_of(pid):
                why.append("native")
            g = _gap(self.people[c], p)
            if g is not None and g <= 50:
                why.append("age")
            out.append({"id": c, "why": why})
        return sorted(out, key=lambda x: -len(x["why"]))[:6]

    def brothers(self) -> dict:
        """Heads who stand alone and share surname, father's name and native village: maybe brothers, whose father
        is in no list. Adding him as a forefather joins them."""
        same = defaultdict(list)
        for unit, pid in self.top.items():
            if pid in self.ptr or self.link.get(pid) == "alone":
                continue
            p = self.people[pid]
            father = _key(directory.link_value(p, "father_or_husband"))
            # a woman's second name may be her husband's, so only men count here
            if father and directory.link_value(p, "gender") != "F":
                same[(p.get("surname") or "", father, self.native[unit])].append(pid)
        return {pid: [x for x in pids if x != pid][:6] for pids in same.values() if len(pids) > 1 for pid in pids}

    def places(self) -> dict:
        """Person -> place id where they live. A town typed on someone's own profile counts for them, their wife and
        the children listed with them; everyone else lives where the family's address is."""
        index, out, extra = _place_index(self.data), {}, {}

        def find(text: str) -> str:
            pid = index.get(_place_key(text))
            if not pid:
                pid = "c:" + _place_key(text)
                extra.setdefault(pid, {"id": pid, "name_gu": text, "name_en": text if text.isascii() else to_latin(text)})
            return pid

        def place(pid: str, depth: int = 0) -> str:
            if pid in out:
                return out[pid]
            hid = self.home.get(pid)
            if not hid:
                got = self.native.get(pid, "")
            elif self.people[pid].get("city"):
                got = find(self.people[pid]["city"])
            else:
                parent = (self.ptr.get(pid) or ("",))[0]
                if parent and self.home.get(parent) == hid and depth < 50:
                    got = place(parent, depth + 1)
                else:
                    h = self.data["households"][hid]
                    got = find(h["city"]) if h.get("city") else h.get("residence_place_id") or ""
            out[pid] = got
            return got

        for pid in self.order:
            place(pid)
        self.extra_places = extra
        return out

    def issues(self, pid: str) -> list[str]:
        """Things that look wrong, for admins to check."""
        p, out = self.people[pid], []
        up = self.ptr.get(pid)
        if up and up[1] == "child":
            g = _gap(self.people[up[0]], p)
            if g is not None and g < MIN_PARENT_GAP:
                out.append("parent_young")
            elif g is not None and g > MAX_PARENT_GAP:
                out.append("parent_old")
        first = re.sub(r"\s", "", p.get("first_name") or "")
        if (p.get("gender") == "M" and re.search(r"(બેન|બા)$", first)) or \
                (p.get("gender") == "F" and re.search(r"(ભાઈ|ભાઇ|સિંહ|ભા)$", first)):
            out.append("gender")
        return out


def draw(clan: Clan, admin: bool = False) -> list[dict]:
    """Surname -> native village -> family trees, with admin links and likely branches nested."""
    data, nodes = clan.data, {}
    place, brothers = clan.places(), clan.brothers()
    for pid in clan.order:
        p = clan.people[pid]
        n = nodes[pid] = _node(p)
        if place.get(pid):
            n["place"] = place[pid]
        if clan.link.get(pid):
            n["link"] = clan.link[pid]
        if pid in clan.added:
            n["forefather"] = True
        unit = clan.unit.get(pid)
        if unit:
            if pid not in clan.added:
                n["household_id"] = unit
                n["residence"] = (directory.place_label(data, data["households"][unit].get("residence_place_id")) or {}).get("name_en")
            n["native"] = clan.native[unit]
            if "father_or_husband" not in directory.hidden_fields(p) and p.get("father_or_husband"):
                n["father"] = p["father_or_husband"]
            if clan.link.get(pid) not in ("admin", "alone"):
                sug = clan.suggestions(pid)
                if sug:
                    n["suggest"] = sug
                if brothers.get(pid):
                    n["brothers"] = brothers[pid]
        if admin:
            bad = clan.issues(pid)
            if bad:
                n["issues"] = bad
    _attach(nodes, clan.ptr, clan.order, {p for p in clan.ptr if p in clan.unit})
    groups: dict = defaultdict(lambda: defaultdict(list))
    for pid in clan.order:
        if pid not in clan.ptr:
            groups[clan.people[pid].get("surname") or ""][clan.native_of(pid)].append(nodes[pid])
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
    clan = Clan(directory.load())
    admin = common.is_admin(member)
    tree = draw(clan, admin)
    places = {pid: directory.place_label(clan.data, pid) for pid in clan.data["places"]}
    return common.response(200, {"tree": tree, "can_manage": admin, "places": {**places, **clan.extra_places}})


# --- changing the tree (admins) ---------------------------------------------------------------------

class Refused(ValueError):
    pass


def _unit_key(clan: Clan, pid: str) -> tuple[str, str]:
    """Which row holds this box's place: the whole family's when it is at the top of one, else the person's own."""
    unit = clan.unit.get(pid)
    return ("treelink", unit) if unit else ("treeperson", pid)


def _change(by: str, what: str, pid: str, rows: dict, **about) -> str:
    """Save rows ({(pk, sk): item or None to remove}) and note what they replaced, so the change can be undone."""
    t = common.app_table()
    now = common.now_utc().isoformat()
    log = []
    for (pk, sk), item in rows.items():
        before = t.get_item(Key={"pk": pk, "sk": sk}).get("Item")
        log.append({"pk": pk, "sk": sk, "before": before, "gone": item is None})
    for (pk, sk), item in rows.items():
        if item is None:
            t.delete_item(Key={"pk": pk, "sk": sk})
        else:
            t.put_item(Item={**item, "pk": pk, "sk": sk, "by": by, "at": now})
    cid = f"{now}#{os.urandom(3).hex()}"
    t.put_item(Item={"pk": "treelog", "sk": cid, "by": by, "what": what, "pid": pid, "at": now, "rows": log, **about})
    common.audit(by, f"tree_{what}", pid, parent=about.get("parent_pid") or "-")
    return cid


def _new_forefather(like: dict, native: str, name: str, father: str = "") -> tuple[str, dict]:
    name, father = (re.sub(r"\s+", " ", str(x or "")).strip()[:60] for x in (name, father))
    if not name:
        raise Refused("Please type the forefather's name.")
    surname = like.get("surname") or ""
    if surname and not surname.isascii() and name.isascii():
        full_gu = " ".join(x for x in (name, father) if x)   # typed in English: shown as typed, under the same clan
        full_en = " ".join(x for x in (to_latin(surname), name, father) if x)
    else:
        full_gu = " ".join(x for x in (surname, name, father) if x)
        full_en = to_latin(full_gu)
    fid = f"F-{os.urandom(4).hex().upper()}"
    return fid, {"name": full_gu, "name_en": full_en, "surname": surname, "first_name": name, "father": father,
                 "native_place_id": native}


def move(pid: str, parent: str, by: str, as_: str = "child", why: str = "", forefather: dict | None = None) -> str:
    """Put a box (and everyone below it) under another as a child or a wife/husband, beside another as a brother or
    sister, or on its own (no parent). Raises Refused with the reason when that can't be right."""
    clan = Clan(directory.load())
    if pid not in clan.people:
        raise Refused("Person not found.")
    key = _unit_key(clan, pid)
    if not parent:
        return _change(by, "alone", pid, {key: {"parent_pid": "", "why": why[:300]}})
    if parent not in clan.people:
        raise Refused("Person not found.")
    if parent == pid:
        raise Refused("Someone can't be linked to themselves.")
    if key[0] == "treelink" and clan.home.get(parent) == key[1]:
        raise Refused("A family can't be linked under one of its own members.")
    if _reaches(clan.ptr, parent, pid):
        raise Refused("That would put the family inside itself.")
    rows, target = {}, parent
    up = clan.ptr.get(parent)
    if as_ == "sibling":
        if up and up[1] == "spouse":
            raise Refused("This person is shown beside their wife or husband. Pick someone from the family they were born in.")
        if up:
            target = up[0]
            if _reaches(clan.ptr, target, pid):
                raise Refused("That would put the family inside itself.")
        else:
            f = forefather or {}
            target, row = _new_forefather(clan.people[parent], clan.native_of(parent), f.get("name", ""), f.get("father", ""))
            rows[("treeanc", target)] = row
            rows[_unit_key(clan, parent)] = {"parent_pid": target, "as": "child", "why": why[:300]}
        as_ = "child"
    elif as_ == "spouse":
        if up and up[1] == "spouse":
            raise Refused("This person is already shown as someone's wife or husband. Pick the other one.")
    elif as_ == "child":
        if up and up[1] == "spouse":   # children belong to the couple
            target = up[0]
            if _reaches(clan.ptr, target, pid):
                raise Refused("That would put the family inside itself.")
    else:
        raise Refused("Bad request.")
    rows[key] = {"parent_pid": target, "as": as_, "why": why[:300]}
    return _change(by, "link", pid, rows, parent_pid=target, **{"as": as_})


def _find_pid(data: dict, value, no) -> str:
    """A person id as sent, or the person with that #number."""
    if value or not no:
        return str(value or "")
    try:
        return data.get("by_no", {}).get(int(no)) or "?"
    except (TypeError, ValueError):
        return "?"


def _run(fn) -> dict:
    try:
        return common.response(200, {"ok": True, "change": fn()})
    except Refused as e:
        return common.response(400, {"error": str(e)})


def _reset(pid: str, by: str) -> str:
    clan = Clan(directory.load())
    if pid not in clan.people:
        raise Refused("Person not found.")
    return _change(by, "reset", pid, {_unit_key(clan, pid): None})


def route_move(event: dict, admin: dict) -> dict:
    """Admins: {id, parent_pid | parent_no, as: child|spouse|sibling, forefather?: {name, father}} or {id, reset: true}."""
    b = common.body_of(event)
    pid = str(b.get("id") or "")
    if b.get("reset"):
        return _run(lambda: _reset(pid, admin["phone"]))
    f = b.get("forefather") if isinstance(b.get("forefather"), dict) else None
    return _run(lambda: move(pid, _find_pid(directory.load(), b.get("parent_pid"), b.get("parent_no")), admin["phone"],
                             str(b.get("as") or "child"), str(b.get("why") or ""), f))


def route_forefather(event: dict, admin: dict) -> dict:
    """Admins: add a forefather who is in no list above someone ({above, name, father}), rename one ({id, name,
    father}) or take one away ({id, remove: true}); the families below then stand on their own again."""
    b = common.body_of(event)

    def go() -> str:
        clan = Clan(directory.load())
        fid = str(b.get("id") or "")
        if fid:
            row = common.app_table().get_item(Key={"pk": "treeanc", "sk": fid}).get("Item")
            if not row:
                raise Refused("Person not found.")
            if b.get("remove"):
                rows = {("treeanc", fid): None, ("treelink", fid): None}
                for pid, (parent, _kind) in clan.ptr.items():
                    if parent == fid and clan.link.get(pid) == "admin":
                        up = clan.ptr.get(fid)   # whoever was above him takes his place
                        rows[_unit_key(clan, pid)] = {"parent_pid": up[0], "as": up[1]} if up and clan.link.get(fid) == "admin" else None
                return _change(admin["phone"], "forefather_removed", fid, rows, name=row.get("name", ""))
            _, new = _new_forefather({"surname": row.get("surname")}, row.get("native_place_id") or "", b.get("name", ""), b.get("father", ""))
            return _change(admin["phone"], "forefather_renamed", fid, {("treeanc", fid): new}, name=new["name"])
        above = str(b.get("above") or "")
        if above not in clan.people:
            raise Refused("Person not found.")
        up = clan.ptr.get(above)
        if up and up[1] == "spouse":
            raise Refused("This person is shown beside their wife or husband. Pick someone from the family they were born in.")
        fid, row = _new_forefather(clan.people[above], clan.native_of(above), b.get("name", ""), b.get("father", ""))
        rows = {("treeanc", fid): row, _unit_key(clan, above): {"parent_pid": fid, "as": "child"}}
        if up and clan.link.get(above) != "likely":   # he goes between the two
            rows[("treelink", fid)] = {"parent_pid": up[0], "as": "child"}
        return _change(admin["phone"], "forefather", above, rows, parent_pid=fid, name=row["name"])
    return _run(go)


def route_log(event: dict, admin: dict) -> dict:
    """Admins: the latest changes to the tree, each with whether it can still be undone."""
    t = common.app_table()
    rows = t.query(KeyConditionExpression=Key("pk").eq("treelog"), ScanIndexForward=False, Limit=60).get("Items", [])
    d = directory.load()
    added = _rows("treeanc")
    members = {m: None for m in {r.get("by") for r in rows}}
    for ph in members:
        m = t.get_item(Key={"pk": f"member#{ph}", "sk": "member"}).get("Item") or {}
        members[ph] = (d["people"].get(m.get("person_id") or "") or {}).get("full_name") or m.get("claimed_name")

    def name(pid):
        p = d["people"].get(pid or "")
        return p.get("full_name") if p else (added.get(pid or "") or {}).get("name")
    return common.response(200, {"items": [
        {"id": r["sk"], "at": r.get("at"), "by": members.get(r.get("by")) or common.masked(r.get("by") or ""), "what": r.get("what"),
         "as": r.get("as"), "person": name(r.get("pid")) or r.get("name"), "no": (d["people"].get(r.get("pid") or "") or {}).get("no"),
         "parent": name(r.get("parent_pid")) or (r.get("name") if r.get("what") == "forefather" else None), "undone": bool(r.get("undone"))}
        for r in rows if r.get("what") != "undo"]})


def route_undo(event: dict, admin: dict) -> dict:
    """Admins: put back what a change replaced, unless the same boxes were changed again since."""
    cid = str(common.body_of(event).get("id") or "")
    t = common.app_table()
    row = t.get_item(Key={"pk": "treelog", "sk": cid}).get("Item")
    if not row or row.get("undone"):
        return common.response(400, {"error": "This change is already undone."})
    for r in row["rows"]:
        cur = t.get_item(Key={"pk": r["pk"], "sk": r["sk"]}).get("Item")
        if (cur is None) != bool(r.get("gone")) or (cur and cur.get("at") != row["at"]):
            return common.response(400, {"error": "This was changed again later. Undo the later change first."})
    for r in row["rows"]:
        if r.get("before"):
            t.put_item(Item=r["before"])
        else:
            t.delete_item(Key={"pk": r["pk"], "sk": r["sk"]})
    t.put_item(Item={**row, "undone": admin["phone"]})
    common.audit(admin["phone"], "tree_undo", row.get("pid") or "-")
    return common.response(200, {"ok": True})


def route_link(event: dict, admin: dict) -> dict:
    """Admins: the same for a whole family by its household id."""
    b = common.body_of(event)
    clan = Clan(directory.load())
    pid = clan.top.get(str(b.get("household_id") or ""))
    if not pid:
        return common.response(400, {"error": "Family not found."})
    if b.get("undo"):
        return _run(lambda: _reset(pid, admin["phone"]))
    parent = _find_pid(clan.data, b.get("parent_pid"), b.get("parent_no"))
    if parent == "?":
        return common.response(404, {"error": "No person has that number."})
    return _run(lambda: move(pid, parent, admin["phone"], why=str(b.get("why") or "")))


# --- members ask for a change; admins approve -----------------------------------------------------

def route_request(event: dict, member: dict) -> dict:
    """A member's suggestion: words, and (when they pressed or dragged a box) who should go where."""
    data = common.body_of(event)
    text = str(data.get("text", "")).strip()[:1000]
    d = directory.load()
    clan = Clan(d)
    pid = _find_pid(d, data.get("id"), data.get("no"))
    if pid not in clan.people:
        pid = clan.top.get(str(data.get("household_id") or ""), "")
    parent = _find_pid(d, data.get("parent_pid"), data.get("parent_no"))
    parent = parent if parent in clan.people else ""
    as_ = data.get("as") if data.get("as") in ("child", "spouse", "sibling") else "child"
    if not text and not (pid and parent):
        return common.response(400, {"error": "Please say what should change."})
    if common.hit_limit(f"treereq#{member['phone']}", 10, 86400):
        return common.response(429, {"error": "You have sent a lot today. Please try again tomorrow."})
    f = data.get("forefather") if isinstance(data.get("forefather"), dict) else {}
    now = common.now_utc().isoformat()
    common.app_table().put_item(Item={"pk": "treereq", "sk": f"{now}#{os.urandom(3).hex()}", "phone": member["phone"],
                                      "pid": pid, "household_id": clan.unit.get(pid, ""), "parent_pid": parent, "as": as_,
                                      "forefather": {k: str(f.get(k) or "")[:60] for k in ("name", "father")},
                                      "text": text, "status": "open"})
    common.audit(member["phone"], "tree_request", pid or "-")
    return common.response(200, {"ok": True})


def route_requests(event: dict, admin: dict) -> dict:
    t = common.app_table()
    rows = t.query(KeyConditionExpression=Key("pk").eq("treereq"), ScanIndexForward=False, Limit=200).get("Items", [])
    clan = Clan(directory.load())

    def name(pid):
        return (clan.people.get(pid or "") or {}).get("full_name")
    out = []
    for r in rows:
        pid = r.get("pid") or clan.top.get(r.get("household_id") or "")
        out.append({"id": r["sk"], "at": r["sk"].split("#")[0], "phone": r.get("phone"), "text": r.get("text"),
                    "household_id": r.get("household_id") or None, "pid": pid or None, "family": name(pid),
                    "parent_pid": r.get("parent_pid") or None, "parent": name(r.get("parent_pid")), "as": r.get("as") or "child",
                    "status": r.get("status"), "note": r.get("note")})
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
    pid = row.get("pid") or Clan(directory.load()).top.get(row.get("household_id") or "")
    if decision == "approve" and pid and row.get("parent_pid"):
        try:
            move(pid, row["parent_pid"], admin["phone"], row.get("as") or "child", f"request {sk}", row.get("forefather"))
        except Refused as e:
            return common.response(400, {"error": str(e)})
    elif decision == "approve":   # only words: nothing here can be applied by itself
        return common.response(400, {"error": "This suggestion doesn't say who goes where. Make the change in the tree, then press Done by hand."})
    elif decision == "reject" and not note:
        return common.response(400, {"error": "Please give the reason, so the member knows."})
    elif decision not in ("reject", "done"):
        return common.response(400, {"error": "Bad request."})
    row.update(status={"approve": "approved", "reject": "rejected", "done": "done"}[decision], note=note,
               answered_by=admin["phone"], answered_at=common.now_utc().isoformat())
    t.put_item(Item=row)
    common.audit(admin["phone"], f"tree_request_{row['status']}", sk)
    return common.response(200, {"status": row["status"]})
