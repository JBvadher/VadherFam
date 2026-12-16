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
    assert [x["person_id"] for x in q] == [son]
    assert call(api_mod, "POST", "/api/matrimony/review", {"person_id": son, "decision": "approve"}, token=sup)[0] == 400
    assert call(api_mod, "POST", "/api/matrimony/review", {"person_id": son, "decision": "approve", "note": "Called father"}, token=sup)[0] == 200
    assert call(api_mod, "GET", "/api/matrimony/browse", token=dad)[0] == 200
    # other families see it only by a random reference, never the directory id
    sup_list = call(api_mod, "GET", "/api/matrimony/browse", token=sup)[1]["profiles"]
    assert len(sup_list) == 1 and sup_list[0]["id"] != son and sup_list[0]["id"]
    assert call(api_mod, "GET", "/api/matrimony/view", qs={"id": son}, token=sup)[0] == 404
    assert call(api_mod, "GET", "/api/matrimony/view", qs={"id": sup_list[0]["id"]}, token=sup)[0] == 200
    # matrimony activity is for matrimony admins only
    adm_phone = "919800000206"
    adm = _approved(api_mod, sup, adm_phone)
    assert call(api_mod, "POST", "/api/admin/role", {"phone": adm_phone, "role": "admin"}, token=sup)[0] == 200
    adm = call(api_mod, "POST", "/api/auth/password", {"phone": adm_phone, "password": "family-pass-77"})[1]["token"]
    acts = lambda tok: [e["action"] for e in call(api_mod, "GET", "/api/admin/audit", token=tok)[1]["events"]]
    assert any(a.startswith("matrimony_") for a in acts(sup)) and not any(a.startswith("matrimony_") for a in acts(adm))
    # once married, the profile drops out
    assert call(api_mod, "POST", "/api/person/save", {"person_id": son, "person": {"marital_status": "married"}}, token=dad)[0] == 200
    assert call(api_mod, "GET", "/api/matrimony/browse", token=sup)[1]["profiles"] == []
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
    pairs = call(api_mod, "GET", "/api/mentoring", token=sup)[1]["all"]     # admins see every pair, not the talks
    assert len(pairs) == 1 and "notes" not in pairs[0] and "student_contact" not in pairs[0]
    assert call(api_mod, "POST", "/api/mentoring/close", {"id": rid}, token=fam)[0] == 400
    assert call(api_mod, "POST", "/api/mentoring/close", {"id": rid, "note": "Got admission"}, token=fam)[1]["item"]["status"] == "closed"
    # someone without a login can't be asked
    assert call(api_mod, "POST", "/api/mentoring/request", {**req, "student_pid": "T-01-01", "mentor_pid": "T-01-02"}, token=sup)[0] in (400, 403)


def test_admin_sets_parents_by_hand(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    other = _approved(api_mod, sup, "919800000221", "T-01-02")     # not a parent of T-02-01 by the names
    assert call(api_mod, "GET", "/api/matrimony/mine", token=other)[1]["visible"] is False
    rows = call(api_mod, "GET", "/api/matrimony/parents", token=sup)[1]["people"]
    assert [r["id"] for r in rows] == ["T-02-01"] and rows[0]["parents"] == []
    assert call(api_mod, "GET", "/api/matrimony/parents", token=other)[0] == 403
    no = call(api_mod, "GET", "/api/person", qs={"id": "T-01-02"}, token=sup)[1]["person"]["no"]
    assert call(api_mod, "POST", "/api/matrimony/parents", {"person_id": "T-02-01", "parent_nos": ["#999"]}, token=sup)[0] == 400
    assert call(api_mod, "POST", "/api/matrimony/parents", {"person_id": "T-02-01", "parent_nos": [f"#{no}"]}, token=sup)[0] == 200
    fam = call(api_mod, "GET", "/api/matrimony/mine", token=other)[1]
    assert fam["visible"] is True and [f["id"] for f in fam["family"]] == ["T-02-01"]
    assert call(api_mod, "POST", "/api/matrimony/parents", {"person_id": "T-02-01", "parent_nos": []}, token=sup)[0] == 200
    # an ordinary admin can't set parents, and nobody can make themselves a parent
    adm = _approved(api_mod, sup, "919800000222", "T-01-01")
    assert call(api_mod, "POST", "/api/admin/role", {"phone": "919800000222", "role": "admin"}, token=sup)[0] == 200
    adm = call(api_mod, "POST", "/api/auth/password", {"phone": "919800000222", "password": "family-pass-77"})[1]["token"]
    my_no = call(api_mod, "GET", "/api/person", qs={"id": "T-01-01"}, token=sup)[1]["person"]["no"]
    assert call(api_mod, "POST", "/api/matrimony/parents", {"person_id": "T-02-01", "parent_nos": [f"#{my_no}"]}, token=adm)[0] == 403
    assert call(api_mod, "POST", "/api/admin/matrimony-admin", {"phone": "919800000222", "on": True}, token=sup)[0] == 200
    assert call(api_mod, "POST", "/api/matrimony/parents", {"person_id": "T-02-01", "parent_nos": [f"#{my_no}"]}, token=adm)[0] == 403
    assert call(api_mod, "GET", "/api/matrimony/mine", token=other)[1]["visible"] is False


def test_admins_cannot_link_into_matrimony_families(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    adm = _approved(api_mod, sup, "919800000231", "T-01-01")
    assert call(api_mod, "POST", "/api/admin/role", {"phone": "919800000231", "role": "admin"}, token=sup)[0] == 200
    adm = call(api_mod, "POST", "/api/auth/password", {"phone": "919800000231", "password": "family-pass-77"})[1]["token"]
    # an ordinary admin can't relink their own login (or another admin's)
    assert call(api_mod, "POST", "/api/admin/link", {"phone": "919800000231", "person_id": "T-01-02"}, token=adm)[0] == 403
    # T-02-01 qualifies for matrimony, so only the super admin can link a login to him
    _approved(api_mod, sup, "919800000232")
    assert call(api_mod, "POST", "/api/admin/link", {"phone": "919800000232", "person_id": "T-02-01"}, token=adm)[0] == 403
    assert call(api_mod, "POST", "/api/admin/link", {"phone": "919800000232", "person_id": "T-01-02"}, token=adm)[0] == 200
    assert call(api_mod, "POST", "/api/admin/link", {"phone": "919800000232", "person_id": "T-02-01"}, token=sup)[0] == 200
    # "this is me" can't tie an already-linked login to a new person in someone else's family
    assert call(api_mod, "POST", "/api/person/save", {"household_id": "T-02", "this_is_me": True,
                                                      "person": {"full_name": "Test new person"}}, token=adm)[0] == 403
    # a matrimony admin with the ordinary member role can use the parents list
    mem = _approved(api_mod, sup, "919800000233", "T-01-02")
    assert call(api_mod, "GET", "/api/matrimony/parents", token=mem)[0] == 403
    assert call(api_mod, "POST", "/api/admin/matrimony-admin", {"phone": "919800000233", "on": True}, token=sup)[0] == 200
    assert call(api_mod, "GET", "/api/matrimony/parents", token=mem)[0] == 200
