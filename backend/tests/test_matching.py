import json
from pathlib import Path

import pytest
from test_api import api  # noqa: F401

from handlers.matching import Index, match, rank

CASES = json.loads((Path(__file__).resolve().parents[1] / "reference" / "match_cases.json").read_text())["cases"]


@pytest.mark.parametrize("text,query,want", CASES)
def test_match(text, query, want):
    assert match(text, query) == want


def test_sure_matches_come_first_and_slips_only_when_nothing_else_fits():
    rows = ["Himant", "Hemant", "Himat"]
    assert rank(rows, str, "hemant") == [("Hemant", False), ("Himant", True)]   # Himat is another name
    assert Index({"a": "Himat"}).search("hemant") == {"a": 1}


def test_search_marks_similar_spellings_as_likely(api):
    from test_api import ADMIN, call, login
    api_mod, sent = api
    token, _ = login(api_mod, sent, ADMIN)

    def find(**qs):
        return {p["id"]: bool(p.get("likely")) for p in call(api_mod, "GET", "/api/search", token=token, qs=qs)[1]["people"]}
    kamal = {"T-01-01", "T-01-02"}
    assert find(q="kamal") == dict.fromkeys(kamal, False)
    assert find(q="komal") == find(q="કોમલ") == dict.fromkeys(kamal, True)      # nothing else fits: one wrong vowel
    assert find(q="kamalbhai chavda") == dict.fromkeys(kamal, False)
    assert find(q="chavada") == dict.fromkeys(kamal, True)
    assert find(q="doctor anand") == {"T-01-01": False}                    # profession and place together
    assert find(q="doctor bhupgadh") == {"T-01-01": False}
    assert find(q="farming anand") == {}
    no = next(p["no"] for p in call(api_mod, "GET", "/api/search", token=token, qs={"q": "jaybhai"})[1]["people"])
    guj = "".join("૦૧૨૩૪૫૬૭૮૯"[int(c)] for c in str(int(no)))
    assert find(q=f"#{guj}") == {"T-02-01": False}
    assert find(q="૯૮૦૦૦૦૦૦૦૧") == find(q="9800000001")


def test_other_search_boxes_accept_both_scripts(api):
    from test_api import ADMIN, call, login
    api_mod, sent = api
    token, _ = login(api_mod, sent, ADMIN)
    post = {"kind": "job", "sub": "job", "title": "હિસાબનીશ જોઈએ", "city": "રાજકોટ", "contact": "9800000001"}
    assert call(api_mod, "POST", "/api/board/post", post, token)[0] == 200

    def board(**qs):
        return [bool(i.get("likely")) for i in call(api_mod, "GET", "/api/board", token=token, qs={"kind": "job", **qs})[1]["items"]]
    assert board(city="rajkot") == [False] and board(city="surat") == []
    assert board(q="હિસાબનીશ") == board(q="hisabnish") == [False]
    assert board(q="hesabnish") == [True]
    call(api_mod, "GET", "/api/search", token=token, qs={"q": "doctor"})
    assert call(api_mod, "GET", "/api/admin/audit", token=token, qs={"who": "zzzz"})[1]["events"] == []
