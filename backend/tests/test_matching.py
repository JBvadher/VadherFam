import json
from pathlib import Path

import pytest

from handlers.matching import Index, match, rank

CASES = json.loads((Path(__file__).resolve().parents[1] / "reference" / "match_cases.json").read_text())["cases"]


@pytest.mark.parametrize("text,query,want", CASES)
def test_match(text, query, want):
    assert match(text, query) == want


def test_sure_matches_come_first_and_slips_only_when_nothing_else_fits():
    rows = ["Himant", "Hemant", "Himat"]
    assert rank(rows, str, "hemant") == [("Hemant", False), ("Himant", True)]   # Himat is another name
    assert Index({"a": "Himat"}).search("hemant") == {"a": 1}
