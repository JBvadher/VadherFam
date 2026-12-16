"""Matrimony and mentoring (invented test data only)."""
from test_api import _approved, admin_token, api, call  # noqa: F401  (api is a fixture)

BIO = {"height_cm": 172, "education": "B.E.", "work": "Engineer", "city": "Testpur", "about": "Calm, likes reading",
       "looking_for": "Educated, kind family", "family_note": "Parents and one sister", "contact_name": "Father",
       "contact_phone": "9800000201", "father_name": "Test father", "mother_name": "Test mother"}


def _add(api_mod, tok, name, gender, born, rel="Son", marital="unmarried"):
    st, out = call(api_mod, "POST", "/api/person/save", {"household_id": "T-01", "person": {
        "full_name": name, "relation_en": rel, "gender": gender, "birth_date": born, "marital_status": marital}}, token=tok)
    assert st == 200, out
    return out["person"]["id"]


def test_matrimony_only_for_eligible_person_and_parents(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    dad = _approved(api_mod, sup, "919800000201", "T-01-01")
    son = _add(api_mod, dad, "ચાવડા રવિભાઈ કમલભાઈ", "M", "2000-01-01")
    young = _add(api_mod, dad, "ચાવડા નાનોભાઈ કમલભાઈ", "M", "2005-01-01")    # 21: under 23 for men
    mom = _approved(api_mod, sup, "919800000202", "T-01-02")
    son_tok = _approved(api_mod, sup, "919800000203", son)
    young_tok = _approved(api_mod, sup, "919800000204", young)
    single = _approved(api_mod, sup, "919800000205", "T-02-01")              # unmarried, 40+: eligible himself
    for tok in (dad, mom, son_tok, single):
        assert call(api_mod, "GET", "/api/matrimony/mine", token=tok)[1]["visible"] is True
    assert call(api_mod, "GET", "/api/matrimony/mine", token=young_tok)[1]["visible"] is False
    fam = call(api_mod, "GET", "/api/matrimony/mine", token=mom)[1]["family"]
    assert [f["id"] for f in fam] == [son]
    # bio data is mandatory, with a full date of birth
    assert call(api_mod, "POST", "/api/matrimony/save", {"person_id": son, **BIO, "about": ""}, token=son_tok)[0] == 400
    assert call(api_mod, "POST", "/api/matrimony/save", {"person_id": young, **BIO}, token=young_tok)[0] == 400
    # a parent adds it only with the child's consent; others can't at all
    assert call(api_mod, "POST", "/api/matrimony/save", {"person_id": son, **BIO}, token=mom)[0] == 400
    assert call(api_mod, "POST", "/api/matrimony/save", {"person_id": son, **BIO}, token=single)[0] == 403
    assert call(api_mod, "POST", "/api/matrimony/save", {"person_id": son, **BIO, "consent": True}, token=mom)[1]["status"] == "pending"
    # not browsable until a matrimony admin outside the family checks it
    assert call(api_mod, "GET", "/api/matrimony/browse", token=son_tok)[0] == 403
    q = call(api_mod, "GET", "/api/matrimony/queue", token=sup)[1]["profiles"]
    assert [x["id"] for x in q] == [son]
    assert call(api_mod, "POST", "/api/matrimony/review", {"person_id": son, "decision": "approve"}, token=sup)[0] == 400
    assert call(api_mod, "POST", "/api/matrimony/review", {"person_id": son, "decision": "approve", "note": "Called father"}, token=sup)[0] == 200
    assert call(api_mod, "GET", "/api/matrimony/browse", token=dad)[0] == 200
    assert call(api_mod, "GET", "/api/matrimony/queue", token=dad)[0] == 403


def test_mentoring_request_accept_with_promise_notes_and_close(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    fam = _approved(api_mod, sup, "919800000211", "T-01-01")
    mentor = _approved(api_mod, sup, "919800000212", "T-02-01")
    req = {"student_pid": "T-01-02", "mentor_pid": "T-02-01", "topic": "Commerce after 12th", "message": "Please guide"}
    assert call(api_mod, "POST", "/api/mentoring/request", {**req, "student_pid": "T-02-01", "mentor_pid": "T-01-01"}, token=fam)[0] == 403
    assert call(api_mod, "POST", "/api/mentoring/request", {**req, "message": ""}, token=fam)[0] == 400
    st, out = call(api_mod, "POST", "/api/mentoring/request", req, token=fam)
    assert st == 200
    rid = out["id"]
    assert call(api_mod, "POST", "/api/mentoring/request", req, token=fam)[0] == 400   # already open
    item = call(api_mod, "GET", "/api/mentoring", token=mentor)[1]["items"][0]
    assert item["i_am_mentor"] and "student_contact" not in item
    # only the person asked can answer, and accepting needs the promise
    assert call(api_mod, "POST", "/api/mentoring/answer", {"id": rid, "decision": "accept", "promise": True}, token=fam)[0] == 404
    assert call(api_mod, "POST", "/api/mentoring/answer", {"id": rid, "decision": "accept"}, token=mentor)[0] == 400
    it = call(api_mod, "POST", "/api/mentoring/answer", {"id": rid, "decision": "accept", "promise": True}, token=mentor)[1]["item"]
    assert it["status"] == "accepted" and it["student_contact"] == "919800000211" and it["mentor_contact"] == "919800000212"
    assert call(api_mod, "POST", "/api/mentoring/note", {"id": rid, "note": "First call: subjects"}, token=mentor)[0] == 200
    assert len(call(api_mod, "GET", "/api/mentoring", token=sup)[1]["all"]) == 1     # admins see every pair
    assert call(api_mod, "POST", "/api/mentoring/close", {"id": rid}, token=fam)[0] == 400
    assert call(api_mod, "POST", "/api/mentoring/close", {"id": rid, "note": "Got admission"}, token=fam)[1]["item"]["status"] == "closed"
    # someone without a login can't be asked
    assert call(api_mod, "POST", "/api/mentoring/request", {**req, "student_pid": "T-01-01", "mentor_pid": "T-01-02"}, token=sup)[0] in (400, 403)
