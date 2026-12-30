"""Community registers, the board, village pages and the birthday list (invented test data only)."""
from test_api import _approved, admin_token, api, call  # noqa: F401  (api is a fixture)


def test_registers_opt_in_pause_and_elders_seen_by_volunteers_only(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    dad = _approved(api_mod, sup, "919800000101", "T-01-01")
    other = _approved(api_mod, sup, "919800000102", "T-02-01")
    donor = {"kind": "blood", "person_id": "T-01-02", "blood_group": "O+", "city": "Testpur", "contact": "9800000101"}
    # only the family (or an admin) can list someone
    assert call(api_mod, "POST", "/api/registers/save", donor, token=other)[0] == 403
    assert call(api_mod, "POST", "/api/registers/save", {**donor, "blood_group": "Z"}, token=dad)[0] == 400
    assert call(api_mod, "POST", "/api/registers/save", donor, token=dad)[0] == 200
    items = call(api_mod, "GET", "/api/registers", qs={"kind": "blood", "blood_group": "O+"}, token=other)[1]["items"]
    assert [i["person_id"] for i in items] == ["T-01-02"] and items[0]["contact"] == "919800000101"
    assert call(api_mod, "GET", "/api/registers", qs={"kind": "blood", "blood_group": "A+"}, token=other)[1]["items"] == []
    # paused: hidden from others, still visible to the family
    assert call(api_mod, "POST", "/api/registers/save", {**donor, "active": False}, token=dad)[0] == 200
    assert call(api_mod, "GET", "/api/registers", qs={"kind": "blood"}, token=other)[1]["items"] == []
    assert len(call(api_mod, "GET", "/api/registers", qs={"kind": "blood"}, token=dad)[1]["items"]) == 1
    # elders: not for ordinary members; volunteers see them and note check-ins
    elder = {"kind": "elder", "person_id": "T-01-01", "city": "Testpur", "contact": "9800000101", "needs": "Lives alone"}
    assert call(api_mod, "POST", "/api/registers/save", elder, token=dad)[0] == 200
    assert call(api_mod, "GET", "/api/registers", qs={"kind": "elder"}, token=other)[1]["items"] == []
    assert call(api_mod, "POST", "/api/registers/checkin", {"person_id": "T-01-01", "note": "x"}, token=other)[0] == 403
    vol = {"kind": "volunteer", "person_id": "T-02-01", "city": "Testpur", "contact": "9800000102", "skills": "Driving"}
    assert call(api_mod, "POST", "/api/registers/save", vol, token=other)[0] == 200
    # a volunteer sees elders only after an admin approves them
    assert call(api_mod, "GET", "/api/registers", qs={"kind": "elder"}, token=other)[1]["items"] == []
    waiting = call(api_mod, "GET", "/api/admin/volunteers", token=sup)[1]["items"]
    assert [w["person_id"] for w in waiting] == ["T-02-01"]
    assert call(api_mod, "POST", "/api/admin/volunteers/approve", {"person_id": "T-02-01"}, token=other)[0] == 403
    assert call(api_mod, "POST", "/api/admin/volunteers/approve", {"person_id": "T-02-01"}, token=sup)[0] == 200
    # editing the listing keeps the approval
    assert call(api_mod, "POST", "/api/registers/save", {**vol, "skills": "Driving, cooking"}, token=other)[0] == 200
    assert call(api_mod, "GET", "/api/admin/volunteers", token=sup)[1]["items"] == []
    assert call(api_mod, "POST", "/api/registers/checkin", {"person_id": "T-01-01", "note": "Visited, all well"}, token=other)[0] == 200
    e = call(api_mod, "GET", "/api/registers", qs={"kind": "elder"}, token=other)[1]["items"][0]
    assert e["checkins"][0]["note"] == "Visited, all well"
    assert call(api_mod, "POST", "/api/registers/remove", {"kind": "elder", "person_id": "T-01-01"}, token=other)[0] == 404
    assert call(api_mod, "POST", "/api/registers/remove", {"kind": "elder", "person_id": "T-01-01"}, token=dad)[0] == 200


def test_board_needs_approval_rsvp_and_take_down(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000111", "T-01-01")
    other = _approved(api_mod, sup, "919800000112", "T-02-01")
    ev = {"kind": "event", "sub": "meeting", "title": "Samaj meeting", "date": "2099-01-26", "place": "Test hall"}
    assert call(api_mod, "POST", "/api/board/post", {**ev, "date": ""}, token=usr)[0] == 400
    assert call(api_mod, "POST", "/api/board/post", {**ev, "link": "http://x.test"}, token=usr)[0] == 400
    st, out = call(api_mod, "POST", "/api/board/post", ev, token=usr)
    assert st == 200 and out["status"] == "pending"
    pid = out["id"]
    # waiting: the poster sees it, others don't, and nobody can RSVP yet
    assert len(call(api_mod, "GET", "/api/board", qs={"kind": "event"}, token=usr)[1]["items"]) == 1
    assert call(api_mod, "GET", "/api/board", qs={"kind": "event"}, token=other)[1]["items"] == []
    assert call(api_mod, "POST", "/api/board/rsvp", {"id": pid, "status": "yes"}, token=other)[0] == 404
    assert call(api_mod, "POST", "/api/admin/board/review", {"id": pid, "decision": "approve"}, token=usr)[0] == 403
    assert call(api_mod, "POST", "/api/admin/board/review", {"id": pid, "decision": "approve"}, token=sup)[0] == 200
    r = call(api_mod, "POST", "/api/board/rsvp", {"id": pid, "status": "yes", "people": 3}, token=other)[1]["item"]
    assert r["rsvp"]["yes"] == 3 and r["my_rsvp"] == "yes"
    # only the poster or an admin can take it down
    assert call(api_mod, "POST", "/api/board/remove", {"id": pid}, token=other)[0] == 403
    assert call(api_mod, "POST", "/api/board/remove", {"id": pid}, token=usr)[0] == 200
    assert call(api_mod, "GET", "/api/board", qs={"kind": "event"}, token=other)[1]["items"] == []
    # a business needs a way to reach it; an admin's own post shows straight away
    biz = {"kind": "business", "sub": "shop", "title": "Test hardware", "trade": "Hardware", "city": "Testpur"}
    assert call(api_mod, "POST", "/api/board/post", biz, token=sup)[0] == 400
    assert call(api_mod, "POST", "/api/board/post", {**biz, "contact": "9800000111"}, token=sup)[1]["status"] == "approved"
    assert len(call(api_mod, "GET", "/api/board", qs={"kind": "business", "q": "hardware"}, token=other)[1]["items"]) == 1
    # rejections need a reason
    pid2 = call(api_mod, "POST", "/api/board/post", {"kind": "news", "sub": "birth", "title": "Baby boy"}, token=usr)[1]["id"]
    assert call(api_mod, "POST", "/api/admin/board/review", {"id": pid2, "decision": "reject"}, token=sup)[0] == 400
    assert call(api_mod, "POST", "/api/admin/board/review", {"id": pid2, "decision": "reject", "note": "Duplicate"}, token=sup)[0] == 200


def test_villages_and_birthday_list(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000121", "T-01-01")
    vs = call(api_mod, "GET", "/api/villages", token=usr)[1]["villages"]
    assert vs and vs[0]["households"] == 2 and vs[0]["people"] == 3
    vid = vs[0]["place"]["id"]
    assert call(api_mod, "POST", "/api/admin/village", {"id": vid, "temple": "Test temple"}, token=usr)[0] == 403
    assert call(api_mod, "POST", "/api/admin/village", {"id": vid, "temple": "Test temple"}, token=sup)[0] == 200
    one = call(api_mod, "GET", "/api/village", qs={"id": vid}, token=usr)[1]
    assert one["info"]["temple"] == "Test temple" and len(one["families"]) == 2 and not one["can_edit"]
    # birthdays come from dates the family entered; hidden birth details stay out
    me = {"birth_date": "1970-03-15", "anniversary_date": "1995-03-15"}
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": me}, token=usr)[0] == 200
    assert call(api_mod, "GET", "/api/admin/birthdays", qs={"date": "2026-03-15"}, token=usr)[0] == 403
    b = call(api_mod, "GET", "/api/admin/birthdays", qs={"date": "2026-03-15"}, token=sup)[1]
    assert b["birthdays"][0]["age"] == 56 and b["anniversaries"][0]["years"] == 31 and "🎂" in b["message"]
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": {"hidden": ["birth"]}}, token=usr)[0] == 200
    assert call(api_mod, "GET", "/api/admin/birthdays", qs={"date": "2026-03-15"}, token=sup)[1]["birthdays"] == []


def test_board_review_refuses_a_stale_write(api):
    api_mod, _ = api
    from handlers import board
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000131", "T-01-01")
    pid = call(api_mod, "POST", "/api/board/post", {"kind": "news", "sub": "other", "title": "Stale"}, token=usr)[1]["id"]
    first, second = board._get(pid), board._get(pid)
    assert board._save({**first, "status": "approved"}) is True
    assert board._save({**second, "status": "rejected"}) is False
    assert board._get(pid)["status"] == "approved"


def test_admins_are_volunteers_birthdays_for_all_businesses_from_list(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    adm, usr = "919800000141", "919800000142"
    tok_adm = _approved(api_mod, sup, adm, "T-02-01")
    assert call(api_mod, "POST", "/api/admin/role", {"phone": adm, "role": "admin"}, token=sup)[0] == 200
    tok_usr = _approved(api_mod, sup, usr, "T-01-01")
    vols = call(api_mod, "GET", "/api/registers", qs={"kind": "volunteer"}, token=tok_usr)[1]["items"]
    assert [v["person_id"] for v in vols] == ["T-02-01"] and vols[0]["admin"] and vols[0]["approved"]
    assert vols[0]["contact"] == ""   # never the admin's login number unless they put a mobile on their profile
    # members see today's birthdays without the admin page; hidden birth details stay out
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": {"birth_date": "1970-04-20", "mobile": "9800000142"}}, token=tok_usr)[0] == 200
    b = call(api_mod, "GET", "/api/birthdays", qs={"date": "2026-04-20"}, token=tok_usr)[1]
    assert b["birthdays"][0]["id"] == "T-01-01" and b["birthdays"][0]["mobile"].endswith("9800000142") and "message" not in b
    # businesses suggested from the family list, added only by an admin
    assert call(api_mod, "GET", "/api/admin/business-suggestions", token=tok_usr)[0] == 403
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": {"occupation_type": "business", "business_name": "Test Borewell"}}, token=tok_usr)[0] == 200
    sug = call(api_mod, "GET", "/api/admin/business-suggestions", token=sup)[1]["items"]
    assert [s["person_id"] for s in sug] == ["T-01-01"]
    assert call(api_mod, "POST", "/api/admin/business-from-list", {"person_id": "T-01-01", "title": "Test Borewell", "trade": "Borewell", "contact": "9800000142"}, token=sup)[0] == 200
    assert call(api_mod, "GET", "/api/admin/business-suggestions", token=sup)[1]["items"] == []
    assert len(call(api_mod, "GET", "/api/board", qs={"kind": "business"}, token=tok_adm)[1]["items"]) == 1


def test_help_request_without_upi(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000151", "T-01-01")
    body = {"title": "Fees", "story": "Fee receipt", "cause": "education", "beneficiary_name": "Test student", "amount_needed": "5000"}
    st, out = call(api_mod, "POST", "/api/help/raise", body, token=usr)
    assert st == 200
    assert call(api_mod, "GET", "/api/help/one", qs={"id": out["id"]}, token=usr)[1]["request"]["upi_id"] is None


def test_hide_one_detail_at_a_time(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    fam = _approved(api_mod, sup, "919800000161", "T-01-01")
    other = _approved(api_mod, sup, "919800000162", "T-02-01")
    me = {"mobile": "9800000161", "email": "test@example.test", "blood_group": "A+", "hidden": ["mobile", "blood_group"]}
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": me}, token=fam)[0] == 200
    seen = call(api_mod, "GET", "/api/person", qs={"id": "T-01-01"}, token=other)[1]["person"]
    assert seen["mobile"] is None and seen["blood_group"] is None and seen["email"] == "test@example.test"
    assert call(api_mod, "GET", "/api/person", qs={"id": "T-01-01"}, token=fam)[1]["person"]["mobile"] == "9800000161"
    # a hidden number can't be found by searching for it
    assert call(api_mod, "GET", "/api/search", qs={"q": "9800000161"}, token=other)[1]["people"] == []
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": {"hidden": ["nonsense"]}}, token=fam)[0] == 400


def _families(out):
    return {f.get("household_id"): f for g in out["tree"] for v in g["villages"] for f in v["families"]}


def _boxes(out):
    """Every box in the tree by id, each with the id it hangs under."""
    got = {}

    def walk(n, parent, kind):
        assert n["id"] not in got, "a person shows twice"
        got[n["id"]] = {**n, "under": parent, "kind": kind}
        for k in ("spouses", "children", "branches"):
            for c in n[k]:
                walk(c, n["id"], k)
    for g in out["tree"]:
        for v in g["villages"]:
            for f in v["families"]:
                walk(f, None, "root")
    return got


def test_tree_moves_people_forefathers_places_and_undo(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000172", "T-01-01")

    def tree(tok=sup):
        return _boxes(call(api_mod, "GET", "/api/tree", token=tok)[1])

    def move(body, tok=sup):
        return call(api_mod, "POST", "/api/admin/tree/move", body, token=tok)
    kid = {"full_name": "ચાવડા નાનુભાઈ કમલભાઈ", "relation_en": "Son", "gender": "M", "birth_year": 1995}
    kid = call(api_mod, "POST", "/api/person/save", {"household_id": "T-01", "person": kid}, token=sup)[1]["person"]["id"]
    assert tree()[kid]["under"] == "T-01-01"
    # any person can be moved, not only the head of a family; only admins can
    assert move({"id": kid, "parent_pid": "T-02-01"}, usr)[0] == 403
    assert move({"id": kid, "parent_pid": "T-02-01"})[0] == 200
    assert tree()[kid]["under"] == "T-02-01" and tree()[kid]["link"] == "admin"
    assert move({"id": "T-02-01", "parent_pid": kid})[0] == 400         # never inside itself
    assert move({"id": kid, "parent_pid": kid})[0] == 400
    assert move({"id": kid, "parent_pid": "T-01-02"})[0] == 200          # under the wife = under the couple
    assert tree()[kid]["under"] == "T-01-01"
    assert move({"id": kid, "parent_pid": ""})[0] == 200                 # on his own
    assert tree()[kid]["under"] is None
    # undo goes back one step at a time, newest first
    log = call(api_mod, "GET", "/api/admin/tree/log", token=sup)[1]["items"]
    assert [x["what"] for x in log] == ["alone", "link", "link"]
    assert call(api_mod, "POST", "/api/admin/tree/undo", {"id": log[1]["id"]}, token=sup)[0] == 400
    for x in log:
        assert call(api_mod, "POST", "/api/admin/tree/undo", {"id": x["id"]}, token=sup)[0] == 200
    assert call(api_mod, "POST", "/api/admin/tree/undo", {"id": log[0]["id"]}, token=sup)[0] == 400
    assert tree()[kid]["under"] == "T-01-01" and "link" not in tree()[kid]
    # brothers whose father is in no list: he is added above both
    assert move({"id": "T-02-01", "parent_pid": "T-01-01", "as": "sibling"})[0] == 400   # needs his name
    assert move({"id": "T-02-01", "parent_pid": "T-01-01", "as": "sibling", "forefather": {"name": "દાદાભાઈ", "father": "મૂળભાઈ"}})[0] == 200
    t = tree()
    f = t["T-01-01"]["under"]
    assert t["T-02-01"]["under"] == f and t[f]["forefather"] and t[f]["name"] == "ચાવડા દાદાભાઈ મૂળભાઈ"
    # his own father above him, then taken away again: the two stay together under him
    call(api_mod, "POST", "/api/admin/tree/forefather", {"above": f, "name": "મૂળભાઈ"}, token=sup)
    top = tree()[f]["under"]
    assert tree()[top]["under"] is None
    assert call(api_mod, "POST", "/api/admin/tree/forefather", {"id": top, "name": "મોટાભાઈ"}, token=sup)[0] == 200
    assert "મોટાભાઈ" in tree()[top]["name"]
    assert call(api_mod, "POST", "/api/admin/tree/forefather", {"id": f, "remove": True}, token=sup)[0] == 200
    t = tree()
    assert f not in t and t["T-01-01"]["under"] == top and t["T-02-01"]["under"] == top
    # a wife or husband link, and back to how the lists have it
    assert move({"id": "T-02-01", "reset": True})[0] == 200 and tree()["T-02-01"]["under"] is None
    assert move({"id": "T-02-01", "parent_pid": kid, "as": "spouse"})[0] == 200
    assert tree()["T-02-01"]["kind"] == "spouses"
    # where people live: a town typed on a profile counts for them and the wife and children listed with them
    assert tree()[kid]["place"] == tree()["T-01-01"]["place"] == "anand"
    call(api_mod, "POST", "/api/person/save", {"person_id": kid, "person": {"city": "Surat"}}, token=sup)
    out = call(api_mod, "GET", "/api/tree", token=usr)[1]
    assert _boxes(out)[kid]["place"] == "surat" and _boxes(out)["T-01-01"]["place"] == "anand" and out["places"]["surat"]["name_gu"]
    call(api_mod, "POST", "/api/person/save", {"person_id": kid, "person": {"city": "Testnagar"}}, token=sup)
    out = call(api_mod, "GET", "/api/tree", token=usr)[1]
    assert out["places"][_boxes(out)[kid]["place"]]["name_en"] == "Testnagar"


def test_tree_guesses_need_a_father_old_enough_and_suggest_the_rest(api):
    api_mod, _ = api
    sup = admin_token(api_mod)

    def family(name, year, **more):
        body = {"new_household": True, "person": {"full_name": name, "gender": "M", "relation_en": "Self (head)", "birth_year": year, **more}}
        return call(api_mod, "POST", "/api/person/save", body, token=sup)[1]["person"]["id"]
    son = family("ચાવડા રાજુભાઈ કમલભાઈ", 1995)
    father = family("ચાવડા કમલભાઈ મોહનભાઈ", 1965)
    twin = family("ચાવડા કમલભાઈ પરબતભાઈ", 1990)       # the right name, but five years older than the son
    t = _boxes(call(api_mod, "GET", "/api/tree", token=sup)[1])
    assert t[son]["under"] == father and t[son]["link"] == "likely"
    assert twin not in [s["id"] for s in t[son].get("suggest", [])]
    assert "T-01-01" in [s["id"] for s in t[son]["suggest"]]        # another village: only suggested
    # "not right": he stands on his own and isn't guessed again
    call(api_mod, "POST", "/api/admin/tree/move", {"id": son, "parent_pid": ""}, token=sup)
    assert _boxes(call(api_mod, "GET", "/api/tree", token=sup)[1])[son]["link"] == "alone"
    # two heads with the same father's name, who is in no list, are pointed out as possible brothers
    a, b = family("ચાવડા મનુભાઈ વેલાભાઈ", 1970), family("ચાવડા કનુભાઈ વેલાભાઈ", 1972)
    assert _boxes(call(api_mod, "GET", "/api/tree", token=sup)[1])[a]["brothers"] == [b]


def test_member_suggests_a_move_by_pressing_boxes(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000173", "T-01-01")
    ask = {"id": "T-02-01", "parent_pid": "T-01-01", "as": "sibling", "forefather": {"name": "દાદાભાઈ"}, "text": ""}
    assert call(api_mod, "POST", "/api/tree/request", ask, token=usr)[0] == 200
    assert call(api_mod, "POST", "/api/tree/request", {"text": ""}, token=usr)[0] == 400
    req = call(api_mod, "GET", "/api/admin/tree/requests", token=sup)[1]["items"][0]
    assert req["as"] == "sibling" and req["family"] and req["parent"]
    assert call(api_mod, "POST", "/api/admin/tree/answer", {"id": req["id"], "decision": "approve"}, token=sup)[0] == 200
    t = _boxes(call(api_mod, "GET", "/api/tree", token=usr)[1])
    assert t["T-02-01"]["under"] == t["T-01-01"]["under"] is not None


def test_numbers_and_tree_links_and_requests(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000171", "T-01-01")
    # every person has a short number; searching "#n" finds them
    p = call(api_mod, "GET", "/api/person", qs={"id": "T-02-01"}, token=usr)[1]["person"]
    assert isinstance(p["no"], int)
    found = call(api_mod, "GET", "/api/search", qs={"q": f"#{p['no']}"}, token=usr)[1]["people"]
    assert [x["id"] for x in found] == ["T-02-01"]
    # an admin links family T-02 under person T-01-01 (by number), then undoes it
    no_head = call(api_mod, "GET", "/api/person", qs={"id": "T-01-01"}, token=usr)[1]["person"]["no"]
    assert call(api_mod, "POST", "/api/admin/tree/link", {"household_id": "T-02", "parent_no": no_head}, token=usr)[0] == 403
    assert call(api_mod, "POST", "/api/admin/tree/link", {"household_id": "T-02", "parent_no": no_head}, token=sup)[0] == 200
    fams = _families(call(api_mod, "GET", "/api/tree", token=usr)[1])
    assert "T-02" not in fams and fams["T-01"]["branches"][0]["household_id"] == "T-02"
    assert fams["T-01"]["branches"][0]["link"] == "admin"
    # no loops: T-01 can't go under someone in T-02 now that T-02 sits under T-01
    assert call(api_mod, "POST", "/api/admin/tree/link", {"household_id": "T-01", "parent_pid": "T-02-01"}, token=sup)[0] == 400
    assert call(api_mod, "POST", "/api/admin/tree/link", {"household_id": "T-02", "undo": True}, token=sup)[0] == 200
    assert "T-02" in _families(call(api_mod, "GET", "/api/tree", token=usr)[1])
    # a member asks for a link; an admin approves it and it is applied
    assert call(api_mod, "POST", "/api/tree/request", {"text": "Our family comes from Kamalbhai", "household_id": "T-02", "parent_pid": "T-01-01"}, token=usr)[0] == 200
    req = call(api_mod, "GET", "/api/admin/tree/requests", token=sup)[1]["items"][0]
    assert req["status"] == "open" and req["parent_pid"] == "T-01-01"
    assert call(api_mod, "POST", "/api/admin/tree/answer", {"id": req["id"], "decision": "approve"}, token=sup)[0] == 200
    assert "T-02" not in _families(call(api_mod, "GET", "/api/tree", token=usr)[1])
