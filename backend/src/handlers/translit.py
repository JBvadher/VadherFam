"""Gujarati script -> simple English spelling, so people can search "Mohanbhai Vadher".

A schwa-deletion rule turns ધનશ્યામભાઈ into "Dhanshyambhai", not "Dhanashyaamabhaaii".
"""
from __future__ import annotations

import re

CONS = {
    "ક": "k", "ખ": "kh", "ગ": "g", "ઘ": "gh", "ઙ": "n", "ચ": "ch", "છ": "chh", "જ": "j", "ઝ": "z", "ઞ": "n",
    "ટ": "t", "ઠ": "th", "ડ": "d", "ઢ": "dh", "ણ": "n", "ત": "t", "થ": "th", "દ": "d", "ધ": "dh", "ન": "n",
    "પ": "p", "ફ": "f", "બ": "b", "ભ": "bh", "મ": "m", "ય": "y", "ર": "r", "લ": "l", "ળ": "l", "વ": "v",
    "શ": "sh", "ષ": "sh", "સ": "s", "હ": "h",
}
VOWELS = {"અ": "a", "આ": "a", "ઇ": "i", "ઈ": "i", "ઉ": "u", "ઊ": "u", "એ": "e", "ઐ": "ai", "ઓ": "o", "ઔ": "au",
          "ઋ": "ru", "ઍ": "e", "ઑ": "o"}
MATRAS = {"ા": "a", "િ": "i", "ી": "i", "ુ": "u", "ૂ": "u", "ે": "e", "ૈ": "ai", "ો": "o", "ૌ": "au", "ૃ": "ru",
          "ૅ": "e", "ૉ": "o"}
DIGITS = "૦૧૨૩૪૫૬૭૮૯"
HALANT = "્"


def _word(w: str) -> str:
    units: list[dict] = []
    i, pending = 0, ""
    while i < len(w):
        ch = w[i]
        nxt = w[i + 1] if i + 1 < len(w) else ""
        if ch in CONS:
            if nxt == HALANT:
                pending += CONS[ch]
                i += 2
                continue
            onset, conjunct, pending = pending + CONS[ch], bool(pending), ""
            if nxt in MATRAS:
                units.append(dict(onset=onset, vowel=MATRAS[nxt], implicit=False, tail="", conjunct=conjunct))
                i += 2
            else:
                units.append(dict(onset=onset, vowel="a", implicit=True, tail="", conjunct=conjunct))
                i += 1
        elif ch in VOWELS:
            units.append(dict(onset=pending, vowel=VOWELS[ch], implicit=False, tail="", conjunct=False))
            pending, i = "", i + 1
        elif ch in "ંઁ":
            if units:
                units[-1]["tail"] += "n"
            i += 1
        elif ch == "ઃ":
            if units:
                units[-1]["tail"] += "h"
            i += 1
        else:
            onset = pending + (str(DIGITS.index(ch)) if ch in DIGITS else ch)
            units.append(dict(onset=onset, vowel="", implicit=False, tail="", conjunct=False))
            pending, i = "", i + 1
    if pending:
        units.append(dict(onset=pending, vowel="", implicit=False, tail="", conjunct=False))
    deleted = [False] * len(units)
    last = len(units) - 1
    if last > 0 and units[last]["implicit"] and not units[last]["tail"]:
        deleted[last] = True
    for k in range(last - 1, 0, -1):
        u = units[k]
        if not u["implicit"] or u["tail"] or u["conjunct"] or not u["onset"]:
            continue
        prev, nxt = units[k - 1], units[k + 1]
        if prev["vowel"] and not deleted[k - 1] and nxt["onset"] and nxt["vowel"] and not deleted[k + 1]:
            deleted[k] = True
    out = []
    for k, u in enumerate(units):
        tail = u["tail"]
        if tail == "n" and k + 1 < len(units) and re.match(r"[pbm]", units[k + 1]["onset"]):
            tail = "m"
        out.append(u["onset"] + ("" if deleted[k] else u["vowel"]) + tail)
    return "".join(out)


def to_latin(text: str) -> str:
    if not text:
        return ""
    parts = re.split(r"(\s+)", text)
    out = []
    for p in parts:
        if not p or p.isspace():
            out.append(p)
            continue
        w = _word(p)
        out.append(w[:1].upper() + w[1:])
    return "".join(out)


def loose_key(text: str) -> str:
    """Spelling-tolerant key: "Jaydeep", "Jaideep" and "Jaydip" all give "jaydip"."""
    s = re.sub(r"[^a-z0-9 ]", "", (text or "").lower())
    s = re.sub(r"ee|ii", "i", s)
    s = re.sub(r"oo|uu", "u", s)
    s = s.replace("aa", "a").replace("ai", "ay").replace("w", "v")
    return re.sub(r"(.)\1+", r"\1", s)
