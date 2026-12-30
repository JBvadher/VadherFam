"""Spelling-tolerant matching in Gujarati and English, used by every search box.

match(text, query) -> 2 (what was typed is there), 1 (likely: sounds the same, e.g. Hemant / Himant / Haimant /
હેમંત, or one typing slip away) or 0. frontend/src/lib/match.ts follows the same rules; both are tested against
backend/reference/match_cases.json, so change them together.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

from .translit import DIGITS, loose_key, to_latin

EXACT, LIKELY, NO = 2, 1, 0
MAX_WORDS = 6
GUJ = re.compile(r"[\u0A80-\u0AFF]")
_SPLIT = re.compile(r"[^a-z0-9\u0A80-\u0AFF]+")
_SUFFIX = re.compile(r"^(.{3,}?)(bhai|bhay|sinhji|singhji|sinh|singh|kumar|ben|bahen|behn|kumari)$")
_WOMAN = {"ben", "bahen", "behn", "kumari"}


def clean(text: str | None) -> str:
    """Lower case, Gujarati digits as 0-9, and none of the invisible joiners phones put inside Gujarati words."""
    s = unicodedata.normalize("NFC", str(text or "")).lower()
    s = re.sub("[\u200b-\u200d\ufeff]", "", s)
    return s.translate({ord(g): str(i) for i, g in enumerate(DIGITS)})


def words(text: str | None) -> list[str]:
    return [w for w in _SPLIT.split(clean(text)) if w]


def _sound(s: str) -> str:
    """English spelling -> how it sounds: vowels in three groups (a, i, u), one letter per consonant sound."""
    s = re.sub(r"[^a-z]", "", s)
    s = re.sub(r"gny|dny|jny|gy|jn", "gn", s)
    s = s.replace("chh", "C").replace("ch", "C").replace("ph", "f").replace("x", "ks")
    s = re.sub(r"([bcdgjkstz])h", r"\1", s)
    s = s.replace("ck", "k").replace("c", "k").replace("q", "k").replace("w", "v").replace("z", "j").replace("C", "c")
    s = re.sub(r"([kgtdpbmnvsj])r[iu](?=[a-z])", r"\1ri", s)   # Krishna / Krushna
    s = re.sub(r"y(?![aeiou])", "i", s)
    s = re.sub(r"a?[ei]+", "i", s)
    s = re.sub(r"a?[ou]+", "u", s)
    s = re.sub(r"n(?=[pb])", "m", s)
    s = re.sub(r"(.)\1+", r"\1", s)
    return s[:-1] if len(s) > 3 and s.endswith("a") else s


@lru_cache(maxsize=60000)
def _forms(word: str) -> tuple[str, str, str, bool | None]:
    """(easy spelling, sound, sound without bhai/ben/sinh, is it a woman's ending) of one word."""
    latin = to_latin(word).lower() if GUJ.search(word) else word
    m = _SUFFIX.match(latin)
    return (loose_key(latin), _sound(latin), _sound(m.group(1)) if m else _sound(latin),
            (m.group(2) in _WOMAN) if m else None)


def _bones(s: str) -> str:
    return s.replace("a", "")


@lru_cache(maxsize=60000)
def sounds_like(q: str, w: str) -> bool:
    """Same name, another spelling."""
    _, qs, qstem, qf = _forms(q)
    _, ws, wstem, wf = _forms(w)
    if len(qs) < 3 or len(ws) < 3 or qs[0] != ws[0]:
        return False
    if qf is not None and wf is not None and qf != wf:   # Hemantbhai isn't Hemantben
        return False
    if qs == ws or (len(qs) >= 4 and ws.startswith(qs)):
        return True
    if len(qstem) < 3 or len(wstem) < 3:
        return False
    return qstem == wstem or (len(_bones(qstem)) >= 3 and _bones(qstem) == _bones(wstem))


@lru_cache(maxsize=60000)
def typo(q: str, w: str) -> bool:
    """One slip: a letter missing, extra or swapped, or a wrong vowel. Another consonant is another name
    (Ramesh, Rakesh), so that doesn't count."""
    (_, _, a, af), (_, _, b, bf) = _forms(q), _forms(w)
    if af is not None and bf is not None and af != bf:
        return False
    if min(len(a), len(b)) < 4 or abs(len(a) - len(b)) > 1 or a[0] != b[0] or a == b:
        return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    if len(a) == len(b):
        if a[i + 1:] == b[i + 1:]:
            return a[i] in "aiu" and b[i] in "aiu"
        return a[i:i + 2] == b[i:i + 2][::-1] and a[i + 2:] == b[i + 2:]
    return a[i + 1:] == b[i:] if len(a) > len(b) else a[i:] == b[i + 1:]


def query_words(query: str | None) -> list[str]:
    return clean(query).split()[:MAX_WORDS]


def _exact_forms(tok: str) -> set[str]:
    if GUJ.search(tok):
        return {tok, loose_key(to_latin(tok))} - {""}
    return {tok} | ({loose_key(tok)} if tok.isascii() else set()) - {""}


class Index:
    """The words of many texts, so one search looks at each different word once."""

    def __init__(self, texts: dict[str, str]):
        self.words = {k: set(words(t)) for k, t in texts.items()}
        self.text = {}
        self.vocab: set[str] = set().union(*self.words.values()) if self.words else set()
        for k, t in texts.items():
            t = clean(t)
            keys = " ".join(dict.fromkeys(_forms(w)[0] for w in words(t)))
            self.text[k] = f"{t} | {keys}"

    def token(self, tok: str) -> tuple[set[str], set[str]]:
        """(ids where the word is there, ids where a similar word is)."""
        forms = _exact_forms(tok)
        exact = {k for k, t in self.text.items() if any(f in t for f in forms)}
        parts = words(tok)
        if len(parts) != 1 or parts[0].isdigit():
            return exact, set()
        near = {w for w in self.vocab if sounds_like(parts[0], w)}
        if not near and not exact:   # nothing sounds like it: a typing slip?
            near = {w for w in self.vocab if typo(parts[0], w)}
        return exact, {k for k, ws in self.words.items() if ws & near} - exact if near else set()

    def search(self, query: str) -> dict[str, int]:
        """id -> EXACT or LIKELY, for the texts where every word of the query is found."""
        out: dict[str, int] | None = None
        for tok in query_words(query):
            exact, near = self.token(tok)
            hit = {**dict.fromkeys(near, LIKELY), **dict.fromkeys(exact, EXACT)}
            out = hit if out is None else {k: min(v, hit[k]) for k, v in out.items() if k in hit}
        return dict.fromkeys(self.text, EXACT) if out is None else out


def match(text: str | None, query: str | None) -> int:
    return Index({"x": str(text or "")}).search(query or "").get("x", NO)


def rank(rows: list, text_of, query: str | None) -> list[tuple[object, bool]]:
    """(row, is it only a likely match) for the rows that match, sure matches first."""
    hits = Index({str(i): text_of(r) for i, r in enumerate(rows)}).search(query or "")
    found = [(r, hits[str(i)] == LIKELY) for i, r in enumerate(rows) if str(i) in hits]
    return sorted(found, key=lambda x: x[1])
