"""Search filters, the "Our admins" list, businesses on a profile, and why matrimony is closed (invented data only)."""
from test_api import _approved, admin_token, api, call  # noqa: F401  (api is a fixture)


def test_search_filters_work_alone_and_respect_hidden_details(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    tok = _approved(api_mod, sup, "919800000301", "T-02-01")
    assert call(api_mod, "GET", "/api/search", token=tok, qs={})[0] == 400
    women = call(api_mod, "GET", "/api/search", token=tok, qs={"gender": "F"})[1]["people"]
    assert [p["id"] for p in women] == ["T-01-02"]
    single = call(api_mod, "GET", "/api/search", token=tok, qs={"marital": "unmarried"})[1]["people"]
    assert [p["id"] for p in single] == ["T-02-01"]
    assert call(api_mod, "GET", "/api/search", token=tok, qs={"surname": "ચાવડા", "gender": "M"})[1]["people"][0]["id"] == "T-01-01"
    assert call(api_mod, "GET", "/api/search", token=tok, qs={"age_min": "200"})[1]["people"] == []
    assert call(api_mod, "GET", "/api/search", token=tok, qs={"age_min": "abc"})[0] == 400   # bad numbers are dropped


def test_our_admins_never_shows_the_login_number(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    phone = "919800000302"
    _approved(api_mod, sup, phone, "T-01-01")
    assert call(api_mod, "POST", "/api/admin/role", {"phone": phone, "role": "admin"}, token=sup)[0] == 200
    member = _approved(api_mod, sup, "919800000303", "T-02-01")
    st, out = call(api_mod, "GET", "/api/admins", token=member)
    assert st == 200
    row = next(a for a in out["admins"] if a["person_id"] == "T-01-01")
    assert row["role"] == "admin" and "phone" not in row and phone[-10:] not in str(out)
    assert all(a["role"] == "admin" for a in out["admins"])
    assert call(api_mod, "GET", "/api/admins")[0] == 401


def test_business_on_own_profile_only(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    me = _approved(api_mod, sup, "919800000304", "T-01-01")
    other = _approved(api_mod, sup, "919800000305", "T-02-01")
    biz = {"kind": "business", "sub": "shop", "title": "Test hardware", "contact": "9800000399"}
    assert call(api_mod, "POST", "/api/board/post", {**biz, "owner_pid": "T-02-01"}, token=me)[0] == 403
    assert call(api_mod, "POST", "/api/board/post", {**biz, "owner_pid": "T-01-02"}, token=me)[0] == 200   # own family
    mine = call(api_mod, "GET", "/api/board", token=me, qs={"kind": "business", "person": "T-01-02"})[1]["items"]
    assert len(mine) == 1 and mine[0]["owner_pid"] == "T-01-02" and mine[0]["status"] == "pending"
    # others see it only after an admin approves it
    assert call(api_mod, "GET", "/api/board", token=other, qs={"kind": "business", "person": "T-01-02"})[1]["items"] == []
    assert call(api_mod, "GET", "/api/board", token=me, qs={"kind": "business", "person": "T-02-01"})[1]["items"] == []


def test_matrimony_says_why_it_is_closed(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    married = _approved(api_mod, sup, "919800000306", "T-01-01")
    out = call(api_mod, "GET", "/api/matrimony/mine", token=married)[1]
    assert out["visible"] is False and "status_married" in out["why_not"] and "no_child" in out["why_not"]
    unlinked = _approved(api_mod, sup, "919800000307")
    assert call(api_mod, "GET", "/api/matrimony/mine", token=unlinked)[1]["why_not"] == ["not_linked"]


def test_admin_request_goes_to_the_admin_inbox(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    tok = _approved(api_mod, sup, "919800000308", "T-02-01")
    assert call(api_mod, "POST", "/api/feedback", {"kind": "admin_request", "text": "I can give two hours a week"}, token=tok)[0] == 200
    items = call(api_mod, "GET", "/api/admin/feedback", token=sup)[1]["items"]
    assert any(i["kind"] == "admin_request" for i in items)


def test_english_surname_joins_the_gujarati_clan(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    tok = _approved(api_mod, sup, "919800000309", "T-02-01")
    st, out = call(api_mod, "POST", "/api/person/save", {"household_id": "T-02", "person": {
        "full_name": "Vadher Testbhai Jaybhai", "relation_en": "Son", "gender": "M"}}, token=tok)
    assert st == 200, out
    from handlers import directory
    directory._cache.update(at=0, data=None)
    p = directory.load()["people"][out["person"]["id"]]
    assert p["surname"] == "વાઢેર"
    clans = call(api_mod, "GET", "/api/overview", token=tok)[1]["surnames"]
    assert "Vadher" not in clans


def test_relations_follow_the_printed_book(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    tok = _approved(api_mod, sup, "919800000310", "T-01-01")
    # members can't change relations of printed people; admins can
    bad = {"person_id": "T-01-02", "person": {"relation_en": "Daughter"}}
    assert call(api_mod, "POST", "/api/person/save", bad, token=tok)[0] == 403
    same = {"person_id": "T-01-02", "person": {"relation_en": "Wife", "about": "Teacher"}}
    assert call(api_mod, "POST", "/api/person/save", same, token=tok)[0] == 200
    # a spelling fix to the head's name doesn't move his wife out of his place in the tree
    fix = {"person_id": "T-01-01", "person": {"first_name": "કમાલભાઈ", "full_name": "ચાવડા કમાલભાઈ નારણભાઈ"}}
    assert call(api_mod, "POST", "/api/person/save", fix, token=tok)[0] == 200
    from handlers import directory, tree
    directory._cache.update(at=0, data=None)
    root, _ = tree.household_tree(directory.load(), "T-01")
    assert root["id"] == "T-01-01" and [s["id"] for s in root["spouses"]] == ["T-01-02"]
    assert call(api_mod, "POST", "/api/person/save", bad, token=sup)[0] == 200
    directory._cache.update(at=0, data=None)
    root, _ = tree.household_tree(directory.load(), "T-01")   # the admin's correction now decides the tree
    assert [c["id"] for c in root["children"]] == ["T-01-02"] and root["spouses"] == []


def test_admin_spelling_fix_on_both_sides_keeps_the_link(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    for pid, fields in (("T-01-01", {"first_name": "કમાલભાઈ"}), ("T-01-02", {"father_or_husband": "કમાલભાઈ"})):
        assert call(api_mod, "POST", "/api/person/save", {"person_id": pid, "person": fields}, token=sup)[0] == 200
    from handlers import directory, tree
    directory._cache.update(at=0, data=None)
    root, _ = tree.household_tree(directory.load(), "T-01")
    assert [s["id"] for s in root["spouses"]] == ["T-01-02"]


def test_full_address_and_young_numbers_hidden_by_default(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    fam = _approved(api_mod, sup, "919800000311", "T-01-01")
    other = _approved(api_mod, sup, "919800000312", "T-02-01")
    young = {"full_name": "ચાવડા નાનુભાઈ કમલભાઈ", "relation_en": "Son", "gender": "M", "birth_year": common_year() - 15,
             "mobile": "9800000377", "address_text": "Room 4, Test Hostel", "city": "Testnagar"}
    st, out = call(api_mod, "POST", "/api/person/save", {"household_id": "T-01", "person": young}, token=fam)
    assert st == 200
    kid = out["person"]["id"]
    seen = call(api_mod, "GET", "/api/person", qs={"id": kid}, token=other)[1]
    assert seen["person"]["mobile"] is None and seen["person"]["address_text"] is None
    assert seen["person"]["city"] == "Testnagar"                       # the city always shows
    assert seen["household"]["residence_text"] is None and seen["household"]["native"]
    mine = call(api_mod, "GET", "/api/person", qs={"id": kid}, token=fam)[1]
    assert mine["person"]["mobile"] and mine["household"]["residence_text"]   # the family sees everything
    assert call(api_mod, "GET", "/api/search", qs={"q": "Test Hostel"}, token=other)[1]["people"] == []
    # the family can choose to show them
    assert call(api_mod, "POST", "/api/person/save", {"person_id": kid, "person": {"show_contact": True, "show_address": True},
                                                       "household": {"show_address": True}}, token=fam)[0] == 200
    seen = call(api_mod, "GET", "/api/person", qs={"id": kid}, token=other)[1]
    assert seen["person"]["mobile"] and seen["person"]["address_text"] and seen["household"]["residence_text"]


def common_year():
    from handlers import common
    return common.now_utc().year
