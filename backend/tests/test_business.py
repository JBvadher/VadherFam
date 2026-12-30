"""Business listings (invented data only)."""
import base64

from test_api import _approved, admin_token, api, call  # noqa: F401

JPG = base64.b64encode(b"\xff\xd8\xff" + b"x" * 500).decode()
BIZ = {"title": "Test Pumps", "sub": "shop", "occupations": ["pump", "hardware"], "contact": "9800000399", "city": "Testpur",
       "days": ["sat", "mon"], "open": "09:00", "close": "19:30", "payments": ["upi", "cash"], "features": ["home_delivery"],
       "offers": [{"name": "Pump", "price": "₹100"}, {"name": ""}], "instagram": "https://www.instagram.com/test", "year": 1999}


def _setup(api_mod):
    sup = admin_token(api_mod)
    return sup, _approved(api_mod, sup, "919800000501", "T-01-01"), _approved(api_mod, sup, "919800000502", "T-02-01")


def _save(api_mod, tok, **kw):
    return call(api_mod, "POST", "/api/business/save", {**BIZ, **kw}, token=tok)


def _list(api_mod, tok, **qs):
    return call(api_mod, "GET", "/api/business", token=tok, qs=qs)[1]["items"]


def test_listing_approval_edit_and_pause(api):
    api_mod, _ = api
    sup, me, other = _setup(api_mod)
    assert _save(api_mod, me, owner_pids=["T-02-01"])[0] == 403
    st, r = _save(api_mod, me, owner_pids=["T-01-01", "T-01-02"])
    assert st == 200 and r["status"] == "pending"
    bid = r["id"]
    assert _list(api_mod, other) == [] and len(_list(api_mod, me, person="T-01-02")) == 1
    assert call(api_mod, "GET", "/api/business/one", token=other, qs={"id": bid})[0] == 404
    review = lambda **kw: call(api_mod, "POST", "/api/admin/board/review", {"id": bid, "decision": "approve", **kw}, token=sup)
    assert review(ver=99)[0] == 409 and review(ver=1)[0] == 200
    b = _list(api_mod, other)[0]
    assert b["days"] == ["mon", "sat"] and b["offers"] == [{"name": "Pump", "price": "₹100"}] and not b["can_edit"]
    assert {o["id"] for o in b["owners"]} == {"T-01-01", "T-01-02"} and "draft_note" not in b
    # a change waits; the approved version stays live until then
    assert _save(api_mod, other, id=bid)[0] == 403
    assert _save(api_mod, me, id=bid, title="New name")[1]["status"] == "draft"
    assert _list(api_mod, other)[0]["title"] == "Test Pumps"
    assert call(api_mod, "GET", "/api/business/one", token=me, qs={"id": bid})[1]["item"]["draft"]["title"] == "New name"
    assert "draft" not in call(api_mod, "GET", "/api/business/one", token=other, qs={"id": bid})[1]["item"]
    wait = call(api_mod, "GET", "/api/admin/board", token=sup)[1]["items"]
    assert wait[0]["is_edit"] and wait[0]["title"] == "New name" and wait[0]["before"]["title"] == "Test Pumps"
    assert review(decision="reject", note="Why?")[0] == 200
    assert _list(api_mod, me)[0]["draft_note"] == "Why?" and _list(api_mod, other)[0]["title"] == "Test Pumps"
    _save(api_mod, me, id=bid, title="New name")
    assert review()[0] == 200 and _list(api_mod, other)[0]["title"] == "New name"
    assert call(api_mod, "GET", "/api/admin/board", token=sup)[1]["items"] == []
    # pausing hides it at once, everywhere
    assert call(api_mod, "POST", "/api/business/pause", {"id": bid, "paused": True}, token=other)[0] == 403
    assert call(api_mod, "POST", "/api/business/pause", {"id": bid, "paused": True}, token=me)[0] == 200
    assert _list(api_mod, other) == [] and call(api_mod, "GET", "/api/board", token=other, qs={"kind": "business"})[1]["items"] == []
    call(api_mod, "POST", "/api/business/pause", {"id": bid, "paused": False}, token=me)
    # recommendations: not your own, one each, can be taken back
    rec = lambda t, on: call(api_mod, "POST", "/api/business/recommend", {"id": bid, "on": on}, token=t)
    assert rec(me, True)[0] == 400
    rec(other, True)
    assert rec(other, True)[1]["item"]["recommends"] == 1 and _list(api_mod, me)[0]["recommends"] == 1
    assert rec(other, False)[1]["item"]["recommends"] == 0
    assert call(api_mod, "POST", "/api/business/remove", {"id": bid}, token=other)[0] == 403
    assert call(api_mod, "POST", "/api/business/remove", {"id": bid}, token=me)[0] == 200
    assert _list(api_mod, sup) == []


def test_bad_input_is_refused(api):
    api_mod, _ = api
    _, me, _ = _setup(api_mod)
    for bad in ({"title": ""}, {"contact": ""}, {"contact": "12"}, {"sub": "x"}, {"occupations": ["x"]}, {"days": ["x"]},
                {"link": "javascript:alert(1)"}, {"link": "http://a.com"}, {"link": "https://bank.com@evil.com"},
                {"instagram": "https://evil.com/instagram.com"}, {"map_link": "https://notgoogle.com/maps"},
                {"instagram": "https://evil.com\\.instagram.com"}, {"instagram": "https://evil.com\\@www.instagram.com/x"},
                {"link": "https://a.com/\\evil.com"}, {"instagram": "https://evil.com%2f.instagram.com"}, {"open": "9am"},
                {"year": "3000"}, {"email": "x"}, {"pincode": "<b>"}, {"offers": ["x"]}, {"photos": ["nope"]}, {"id": "nope"}):
        assert _save(api_mod, me, **bad)[0] in (400, 404), bad
    assert _save(api_mod, me, map_link="https://maps.app.goo.gl/abc")[0] == 200


def test_photos_follow_the_listing(api):
    api_mod, _ = api
    sup, me, other = _setup(api_mod)
    add = lambda t, **kw: call(api_mod, "POST", "/api/business/photo", {"data": JPG, "thumb": JPG, **kw}, token=t)
    assert add(me, data=base64.b64encode(b"<svg>").decode())[0] == 400
    pid = add(me)[1]["id"]
    assert _save(api_mod, other, photos=[pid])[0] == 400          # someone else's upload
    bid = _save(api_mod, me, owner_pids=["T-01-01"], photos=[pid])[1]["id"]
    see = lambda t, p: call(api_mod, "GET", "/api/business/photo", token=t, qs={"id": bid, "photo": p})[0]
    assert see(me, pid) == 200 and see(other, pid) == 404
    call(api_mod, "POST", "/api/admin/board/review", {"id": bid, "decision": "approve"}, token=sup)
    assert see(other, pid) == 200 and _list(api_mod, other)[0]["thumb"] == JPG
    from handlers import business
    assert "ttl" not in business._photo(pid)
    # a new photo in a waiting change is not public yet; dropped photos expire after approval
    new = add(me)[1]["id"]
    _save(api_mod, me, id=bid, owner_pids=["T-01-01"], photos=[new])
    assert see(other, new) == 404 and see(other, pid) == 200 and see(sup, new) == 200
    call(api_mod, "POST", "/api/admin/board/review", {"id": bid, "decision": "approve"}, token=sup)
    assert see(other, new) == 200 and see(other, pid) == 404
    assert "ttl" in business._photo(pid) and "ttl" not in business._photo(new)


def test_form_starts_with_what_the_profile_knows(api):
    api_mod, _ = api
    sup, me, _ = _setup(api_mod)
    call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": {"occupation": "બોરવેલ", "business_name": "Test Borewell"}}, token=me)
    r = call(api_mod, "GET", "/api/business/start", token=me)[1]
    assert r["prefill"]["occupations"] == ["borewell"] and r["prefill"]["title"] == "Test Borewell" and len(r["family"]) == 2
    assert call(api_mod, "GET", "/api/business/start", token=me, qs={"owner": "T-02-01"})[0] == 403
    assert [s["person_id"] for s in call(api_mod, "GET", "/api/admin/business-suggestions", token=sup)[1]["items"]] == ["T-01-01"]
