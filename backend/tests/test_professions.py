"""Occupation matching: the work lines below are generic words, never taken from a real family's entry."""
import pytest
from test_api import ADMIN, LISTED, api, call, login  # noqa: F401

from handlers import professions as pr


def codes(text):
    return set(pr.codes_of_text(text))


@pytest.mark.parametrize("text,has,hasnt", [
    ("સીએનસી મશીન", {"cnc"}, {"ca"}),                       # the reported mistake: સીએ inside સીએનસી
    ("CNC / Programmer", {"cnc"}, {"ca", "it"}),
    ("સી.એન.સી. પ્રોગ્રામર", {"cnc"}, {"ca", "it"}),
    ("C.A. practice", {"ca"}, {"ca_student", "accountant"}),
    ("સી.એ.", {"ca"}, {"cnc"}),
    ("એબીસી એન્જિનિયરિંગ વર્કસ", {"engineering_works"}, {"engineer"}),   # a workshop is not an engineer
    ("સોફ્ટવેર એન્જિનિયર", {"it", "engineer"}, {"engineering_works"}),
    ("ડ્રીલીંગ સર્વિસ", {"borewell"}, {"service"}),          # a drilling service is not a job
    ("પેટ્રોલ પંપ", {"petrol_pump"}, {"pump"}),
    ("ઝેરોક્ષ મશીન સર્વિસ", {"printer_service"}, {"stationery"}),
    ("મેડીકલ રીપ્રેઝન્ટેટીવ", {"medical_rep"}, {"medical_store"}),
    ("પશુ ડોક્ટર", {"vet"}, {"doctor"}),
    ("ડ્રાઇવિંગ સ્કૂલ", {"driving_school"}, {"driver"}),
    ("બોરીંગ", {"borewell"}, set()), ("બોરિંગ", {"borewell"}, set()), ("ટયુબવેલ", {"borewell"}, set()),
    ("ટ્રેકટર", {"tractor"}, set()), ("પંમ્પ", {"pump"}, set()),
])
def test_work_words(text, has, hasnt):
    got = codes(text)
    assert has <= got and not (hasnt & got), got


def test_degrees_count_as_studies_only():
    m = lambda edu, code: pr.matches({"education": edu}, pr.BY_CODE[code])
    assert m("C.A.", "ca") == "studies" and m("B.Com/LLB", "lawyer") == "studies" and m("BHMS", "doctor") == "studies"
    assert m("CA Aspirant", "ca") is None and m("CA Aspirant", "ca_student") == "studies"
    assert m("B.A. Eng.", "engineer") is None and m("B.Com", "accountant") is None


def test_list_is_sound():
    assert len(pr.BY_CODE) == len(pr.ALL)
    assert {o.group for o in pr.ALL} == {g[0] for g in pr.GROUPS}
    for o in pr.ALL:   # every label and code, typed in either language, finds its own occupation
        assert pr.find(o.label_en) is o and pr.find(o.label_gu) is o and pr.find(o.code) is o


def test_a_long_description_never_makes_someone_a_professional():
    p = {"business_name": "Test Hardware", "business_details": "Locks and handles for every doctor, CA and lawyer; plumbing parts"}
    assert pr.matches(p, pr.BY_CODE["ca"]) is None and pr.matches(p, pr.BY_CODE["doctor"]) is None
    assert pr.matches(p, pr.BY_CODE["plumber"]) == "work"


def test_picked_occupations_are_final_and_can_be_hidden(api):  # noqa: F811
    api_mod, sent = api
    tok, _ = login(api_mod, sent, LISTED)
    adm, _ = login(api_mod, sent, ADMIN)
    found = lambda t, **qs: {p["id"]: p.get("matched_by") for p in call(api_mod, "GET", "/api/search", token=t, qs=qs)[1]["people"]}
    assert found(adm, q="doctor") == {"T-01-01": "work"}
    save = lambda person: call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": person}, token=tok)
    assert save({"occupations": ["nonsense"]})[0] == 400
    st, out = save({"occupations": ["cnc", "hardware"], "education": "MBBS"})
    assert st == 200 and out["person"]["occupations"] == ["cnc", "hardware"]
    assert found(adm, occ="cnc") == {"T-01-01": "work"} == found(adm, q="CNC")
    assert found(adm, q="doctor") == {"T-01-01": "studies"}
    terms = {t["code"]: t["people"] for t in call(api_mod, "GET", "/api/overview", token=adm)[1]["terms"]}
    assert terms["cnc"] == 1 and terms["farming"] == 1
    assert save({"occupations": []})[0] == 200
    assert found(adm, occ="cnc") == {} and found(adm, q="doctor") == {"T-01-01": "work"}
    save({"occupations": ["cnc"], "hidden": ["occupation"]})
    assert found(adm, occ="cnc") == {}
    cat = call(api_mod, "GET", "/api/occupations", token=tok)[1]
    assert len(cat["items"]) > 100 and cat["max"] == pr.MAX_PICKS
