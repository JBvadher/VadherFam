"""API tests on moto. Fixtures are invented test entries, never real family data (this repo is public)."""
import json
import sys
from pathlib import Path

import boto3
import pytest
from moto import mock_aws

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

LISTED = "919800000001"     # number printed against the test household
UNLISTED = "919800000002"
ADMIN = "919800000009"

TEST_LIST = {
    "households": [
        ["T-01", "Test list", 1, "01", "", 2, "ભુપગઢ", "ગામ, આણંદ.", "", "ડોકટર", "98000 00001", ""],
        ["T-02", "Test list", 1, "02", "", 1, "ભુપગઢ", "ભુપગઢ.", "", "ખેતી", "", ""],
    ],
    "people": [
        ["T-01-01", "T-01", 1, "ચાવડા કમલભાઈ નારણભાઈ", "ચાવડા", "કમલભાઈ", "નારણભાઈ", "પોતે", "Self (head)", "M",
         "1-1-1970", "full date", "B.Com", "પરણિત", "Married", "ભુપગઢ", "ગામ, આણંદ.", "Test list"],
        ["T-01-02", "T-01", 2, "ચાવડા રીનાબેન કમલભાઈ", "ચાવડા", "રીનાબેન", "કમલભાઈ", "પત્ની", "Wife", "F",
         "60 વર્ષ", "age in years (as printed)", "-", "પરણિત", "Married", "ભુપગઢ", "ગામ, આણંદ.", "Test list"],
        ["T-02-01", "T-02", 1, "વાઢેર જયભાઈ દેવભાઈ", "વાઢેર", "જયભાઈ", "દેવભાઈ", "પોતે", "Self (head)", "M",
         "1980", "year only", "12", "અપરણિત", "Unmarried", "ભુપગઢ", "ભુપગઢ.", "Test list"],
    ],
}


def _table(db, name):
    db.create_table(TableName=name, BillingMode="PAY_PER_REQUEST",
                    AttributeDefinitions=[{"AttributeName": "pk", "AttributeType": "S"},
                                          {"AttributeName": "sk", "AttributeType": "S"}],
                    KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"}, {"AttributeName": "sk", "KeyType": "RANGE"}])


@pytest.fixture()
def api(monkeypatch):
    monkeypatch.setenv("ADMIN_PHONES", ADMIN)
    with mock_aws():
        db = boto3.resource("dynamodb", region_name="ap-south-1")
        _table(db, "TestDirectory")
        _table(db, "TestApp")
        import import_directory
        places = json.loads((Path(__file__).resolve().parents[1] / "reference" / "places.json").read_text())
        terms = json.loads((Path(__file__).resolve().parents[1] / "reference" / "professions.json").read_text())
        with db.Table("TestDirectory").batch_writer() as b:
            for it in import_directory.build_items(TEST_LIST, places, terms):
                b.put_item(Item=it)
        from handlers import api as api_mod, auth, common, directory
        common.dynamodb.cache_clear()
        directory._cache.update(at=0, data=None)
        from handlers import passwords
        monkeypatch.setattr(passwords, "ITERATIONS", 1000)
        sent = {}
        monkeypatch.setattr(auth, "send_sms", lambda phone, text: sent.__setitem__(phone, text.split()[0]))
        yield api_mod, sent


def call(api_mod, method, path, body=None, token=None, qs=None, ip="1.2.3.4"):
    ev = {"rawPath": path, "requestContext": {"http": {"method": method, "path": path, "sourceIp": ip}},
          "headers": {"authorization": f"Bearer {token}"} if token else {},
          "queryStringParameters": qs, "body": json.dumps(body) if body is not None else None}
    r = api_mod.handler(ev)
    return r["statusCode"], json.loads(r["body"])


def login(api_mod, sent, phone):
    assert call(api_mod, "POST", "/api/auth/code", {"phone": "+" + phone})[0] == 200
    st, out = call(api_mod, "POST", "/api/auth/verify", {"phone": "+" + phone, "code": sent[phone]})
    assert st == 200, out
    return out["token"], out["member"]


def test_listed_number_is_approved_and_linked(api):
    api_mod, sent = api
    token, member = login(api_mod, sent, LISTED)
    assert member["role"] == "member" and member["household_id"] == "T-01"
    st, out = call(api_mod, "GET", "/api/search", token=token, qs={"q": "doctor"})
    # the family's printed work belongs to the head only, not to his wife
    assert st == 200 and {p["id"] for p in out["people"]} == {"T-01-01"}
    assert out["people"][0]["household"]["phones"] == ["98000 00001"]


def test_unlisted_number_waits_and_sees_nothing(api):
    api_mod, sent = api
    token, member = login(api_mod, sent, UNLISTED)
    assert member["role"] == "pending"
    assert call(api_mod, "GET", "/api/search", token=token, qs={"q": "vadher"})[0] == 403
    assert call(api_mod, "GET", "/api/places", token=token)[0] == 403
    st, out = call(api_mod, "POST", "/api/join", {"name": "Test", "note": "Son of someone"}, token=token)
    assert st == 200 and out["member"]["claimed_name"] == "Test"


def test_no_login_sees_nothing(api):
    api_mod, _ = api
    for path in ("/api/search", "/api/person", "/api/places", "/api/overview", "/api/admin/members"):
        assert call(api_mod, "GET", path, qs={"q": "x", "id": "T-01-01"})[0] == 401


def test_admin_approves_pending(api):
    api_mod, sent = api
    pending_token, _ = login(api_mod, sent, UNLISTED)
    member_token, _ = login(api_mod, sent, LISTED)
    assert call(api_mod, "GET", "/api/admin/members", token=member_token)[0] == 403
    admin_token, admin = login(api_mod, sent, ADMIN)
    assert admin["role"] == "superadmin"
    st, out = call(api_mod, "POST", "/api/admin/role", {"phone": UNLISTED, "role": "member"}, token=admin_token)
    assert st == 200 and out["member"]["role"] == "member"
    assert call(api_mod, "GET", "/api/search", token=pending_token, qs={"q": "vadher"})[0] == 200
    st, out = call(api_mod, "GET", "/api/admin/audit", token=admin_token)
    assert st == 200 and any(e["action"] == "set_role" for e in out["events"])


def test_search_english_gujarati_and_short_words(api):
    api_mod, sent = api
    token, _ = login(api_mod, sent, LISTED)
    ids = lambda q: {p["id"] for p in call(api_mod, "GET", "/api/search", token=token, qs={"q": q})[1]["people"]}  # noqa: E731
    assert ids("kamalbhai") == {"T-01-01", "T-01-02"}      # English spelling of a Gujarati name
    assert ids("કમલભાઈ") == {"T-01-01", "T-01-02"}
    assert ids("b.com") == {"T-01-01"}
    assert ids("doctor") == {"T-01-01"}
    assert ids("ca") == set()                                 # "ca" must not match "Chavda"
    assert ids("farming") == {"T-02-01"}
    st, out = call(api_mod, "GET", "/api/search", token=token, qs={"place": "anand"})
    assert {p["id"] for p in out["people"]} == {"T-01-01", "T-01-02"}


def test_person_and_places(api):
    api_mod, sent = api
    token, _ = login(api_mod, sent, LISTED)
    st, out = call(api_mod, "GET", "/api/person", token=token, qs={"id": "T-01-02"})
    assert st == 200 and len(out["family"]) == 2 and out["household"]["native"]["id"] == "bhupgadh"
    st, out = call(api_mod, "GET", "/api/places", token=token)
    counts = {p["id"]: (p["households"], p["people"]) for p in out["places"]}
    assert counts == {"anand": (1, 2), "bhupgadh": (1, 1)}
    assert sorted((pt["households"], pt["people"]) for pt in out["points"]) == [(1, 1), (1, 2)]


def test_wrong_code_and_rate_limits(api):
    api_mod, sent = api
    call(api_mod, "POST", "/api/auth/code", {"phone": LISTED})
    st, _ = call(api_mod, "POST", "/api/auth/verify", {"phone": LISTED, "code": "000000" if sent[LISTED] != "000000" else "111111"})
    assert st == 400
    for _ in range(3):
        call(api_mod, "POST", "/api/auth/code", {"phone": LISTED}, ip="5.5.5.5")
    assert call(api_mod, "POST", "/api/auth/code", {"phone": LISTED}, ip="5.5.5.5")[0] == 429
    assert call(api_mod, "POST", "/api/auth/code", {"phone": "12345"})[0] == 400


def test_logout_ends_session(api):
    api_mod, sent = api
    token, _ = login(api_mod, sent, LISTED)
    call(api_mod, "POST", "/api/auth/logout", token=token)
    assert call(api_mod, "GET", "/api/me", token=token)[0] == 401


def test_cors_preflight_succeeds():
    from handlers import api
    event = {"requestContext": {"http": {"method": "OPTIONS"}}, "rawPath": "/api/auth/password"}
    assert api.handler(event)["statusCode"] == 204


PW = "family-pass-77"


def signup(api_mod, phone, ip="2.2.2.2", **extra):
    body = {"phone": phone, "name": "Test Person", "note": "Son of test, from test village", "password": PW, **extra}
    return call(api_mod, "POST", "/api/auth/signup", body, ip=ip)


def admin_token(api_mod):
    from handlers import passwords
    passwords.save_password(ADMIN, "admin-pass-991")
    st, out = call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN, "password": "admin-pass-991"})
    assert st == 200 and out["member"]["role"] == "superadmin", out
    return out["token"]


def test_signup_waits_for_admin_even_for_listed_numbers(api):
    api_mod, _ = api
    st, out = signup(api_mod, LISTED)
    assert st == 200 and out["member"]["role"] == "pending"
    assert out["member"]["listed_household"] == "T-01"      # shown to the admin as a hint only
    assert call(api_mod, "GET", "/api/search", token=out["token"], qs={"q": "x"})[0] == 403
    assert signup(api_mod, LISTED)[0] == 409                 # cannot sign the same number up twice
    assert signup(api_mod, ADMIN)[0] == 409                  # admin numbers cannot be claimed
    st, out = signup(api_mod, "919800000005", password="12345678")
    assert st == 400                                         # too easy
    st, out = call(api_mod, "POST", "/api/auth/password", {"phone": LISTED, "password": PW})
    assert st == 200 and out["member"]["role"] == "pending"


def test_admin_approves_makes_admin_and_blocks(api):
    api_mod, _ = api
    _, out = signup(api_mod, UNLISTED)
    user_token = out["token"]
    tok = admin_token(api_mod)
    assert call(api_mod, "POST", "/api/admin/role", {"phone": UNLISTED, "role": "admin"}, token=tok)[0] == 200
    assert call(api_mod, "GET", "/api/admin/members", token=user_token)[0] == 200
    assert call(api_mod, "POST", "/api/admin/role", {"phone": UNLISTED, "role": "blocked"}, token=tok)[0] == 200
    assert call(api_mod, "GET", "/api/me", token=user_token)[0] == 401
    assert call(api_mod, "POST", "/api/auth/password", {"phone": UNLISTED, "password": PW})[0] == 403


def test_wrong_passwords_lock_the_number(api):
    api_mod, _ = api
    signup(api_mod, UNLISTED)
    for i in range(10):
        st, out = call(api_mod, "POST", "/api/auth/password", {"phone": UNLISTED, "password": "nope-nope"}, ip="7.7.7.7")
    assert call(api_mod, "POST", "/api/auth/password", {"phone": UNLISTED, "password": PW}, ip="8.8.8.8")[0] == 429


def test_change_password_logs_out_other_devices(api):
    api_mod, _ = api
    _, out = signup(api_mod, UNLISTED)
    phone_a = out["token"]
    _, out = call(api_mod, "POST", "/api/auth/password", {"phone": UNLISTED, "password": PW})
    phone_b = out["token"]
    assert call(api_mod, "POST", "/api/auth/change-password", {"current": "wrong-one", "password": "new-pass-4321"},
                token=phone_a)[0] == 400
    st, out = call(api_mod, "POST", "/api/auth/change-password", {"current": PW, "password": "new-pass-4321"}, token=phone_a)
    assert st == 200
    assert call(api_mod, "GET", "/api/me", token=out["token"])[0] == 200
    assert call(api_mod, "GET", "/api/me", token=phone_b)[0] == 401
    assert call(api_mod, "POST", "/api/auth/password", {"phone": UNLISTED, "password": "new-pass-4321"})[0] == 200


def test_invite_link_creates_approved_member_once(api):
    api_mod, _ = api
    tok = admin_token(api_mod)
    st, out = call(api_mod, "POST", "/api/admin/invite", {"person_id": "T-02-01"}, token=tok)
    assert st == 200
    link = out["token"]
    st, out = call(api_mod, "GET", "/api/invite", qs={"t": link})
    assert st == 200 and out["name"] == "વાઢેર જયભાઈ દેવભાઈ"
    st, out = call(api_mod, "POST", "/api/invite/accept", {"t": link, "phone": "9800000007", "password": PW})
    assert st == 200 and out["member"]["role"] == "member" and out["member"]["person_id"] == "T-02-01"
    assert call(api_mod, "POST", "/api/invite/accept", {"t": link, "phone": "9800000008", "password": PW})[0] == 404
    # an open link cannot take over an existing account
    _, out = call(api_mod, "POST", "/api/admin/invite", {}, token=tok)
    assert call(api_mod, "POST", "/api/invite/accept", {"t": out["token"], "phone": "9800000007", "password": PW})[0] == 409


def test_invite_for_a_number_resets_its_password(api):
    api_mod, _ = api
    _, out = signup(api_mod, UNLISTED)
    old_session = out["token"]
    tok = admin_token(api_mod)
    _, out = call(api_mod, "POST", "/api/admin/invite", {"phone": UNLISTED}, token=tok)
    st, out = call(api_mod, "POST", "/api/invite/accept", {"t": out["token"], "password": "reset-pass-555"})
    assert st == 200 and out["member"]["role"] == "member"
    assert call(api_mod, "GET", "/api/me", token=old_session)[0] == 401


def test_member_edits_own_family_only(api):
    api_mod, sent = api
    token, me = login(api_mod, sent, LISTED)                 # OTP login links the printed household T-01
    body = {"person_id": "T-01-02", "person": {"occupation": "Teacher", "education": "M.Ed", "blood_group": "B+"}}
    st, out = call(api_mod, "POST", "/api/person/save", body, token=token)
    assert st == 200 and out["person"]["occupation"] == "Teacher"
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-02-01", "person": {"occupation": "x"}},
                token=token)[0] == 403
    st, out = call(api_mod, "POST", "/api/person/save", {"household_id": "T-01", "person": {
        "full_name": "ચાવડા નવો કમલભાઈ", "relation_en": "Son", "birth_date": "2001-02-03"}}, token=token)
    assert st == 200 and out["person"]["id"].startswith("W-") and out["person"]["birth_year"] == 2001
    ids = {p["id"] for p in call(api_mod, "GET", "/api/search", token=token, qs={"q": "teacher"})[1]["people"]}
    assert ids == {"T-01-02"}
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-02", "person": {"email": "bad"}},
                token=token)[0] == 400


def test_edits_survive_a_new_import(api):
    api_mod, sent = api
    token, _ = login(api_mod, sent, LISTED)
    call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "person": {"occupation": "Surgeon"}}, token=token)
    import boto3
    import import_directory
    places = json.loads((Path(__file__).resolve().parents[1] / "reference" / "places.json").read_text())
    terms = json.loads((Path(__file__).resolve().parents[1] / "reference" / "professions.json").read_text())
    t = boto3.resource("dynamodb", region_name="ap-south-1").Table("TestDirectory")
    for it in import_directory.build_items(TEST_LIST, places, terms):
        t.put_item(Item=it)
    from handlers import directory
    directory.invalidate()
    st, out = call(api_mod, "GET", "/api/person", token=token, qs={"id": "T-01-01"})
    assert out["person"]["occupation"] == "Surgeon"


def test_address_lookup_puts_family_on_the_map(api, monkeypatch):
    api_mod, sent = api
    from handlers import geo
    monkeypatch.setenv("GEOCODE", "on")

    class FakePlaces:
        def geocode(self, **kw):
            return {"ResultItems": [{"PlaceType": "PointOfInterest", "Title": "Test Landmark, Anand",
                                     "Position": [72.95, 22.55], "MatchScores": {"Overall": 0.9}}]}
    monkeypatch.setattr(geo, "_client", lambda: FakePlaces())
    token, _ = login(api_mod, sent, LISTED)
    st, _ = call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "household": {
        "residence_text": "12, Test Society, Test Landmark સામે, આણંદ."}}, token=token)
    assert st == 200
    # the exact spot stays private until the family chooses to show its address
    st, out = call(api_mod, "GET", "/api/places", token=token)
    pt = next(p for p in out["points"] if p["people"] == 2)
    assert pt["precision"] != "landmark"
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-01", "household": {"show_address": True}}, token=token)[0] == 200
    st, out = call(api_mod, "GET", "/api/places", token=token)
    pt = next(p for p in out["points"] if p["people"] == 2)
    assert (pt["lat"], pt["lng"], pt["precision"]) == (22.55, 72.95, "landmark")


def test_geocode_candidates_find_landmarks():
    from handlers.geo import candidates
    c = candidates("૧૨, ગુલાબ સોસાયટી, મોટા મંદિર પાસે, આણંદ.")
    assert c[0].startswith("12, ")
    assert "મોટા મંદિર, આણંદ" in c


def test_claim_only_within_own_family(api):
    api_mod, sent = api
    token, _ = login(api_mod, sent, LISTED)
    st, out = call(api_mod, "GET", "/api/me/family", token=token)
    assert {p["id"] for p in out["family"]} == {"T-01-01", "T-01-02"}
    assert call(api_mod, "POST", "/api/me/claim", {"person_id": "T-02-01"}, token=token)[0] == 403
    assert call(api_mod, "POST", "/api/me/claim", {"person_id": "T-01-01"}, token=token)[0] == 200
    assert call(api_mod, "GET", "/api/overview", token=token)[1]["me"]["id"] == "T-01-01"


def test_new_member_without_family_starts_one(api):
    api_mod, _ = api
    _, out = signup(api_mod, UNLISTED)
    user = out["token"]
    tok = admin_token(api_mod)
    call(api_mod, "POST", "/api/admin/role", {"phone": UNLISTED, "role": "member"}, token=tok)
    st, out = call(api_mod, "POST", "/api/person/save", {"new_household": True, "this_is_me": True,
                                                         "person": {"full_name": "નવો સભ્ય"}}, token=user)
    assert st == 200 and out["person"]["can_edit"]
    me = call(api_mod, "GET", "/api/me", token=user)[1]["member"]
    assert me["person_id"] == out["person"]["id"] and me["household_id"].startswith("W-")
    # a second new family is for admins only
    assert call(api_mod, "POST", "/api/person/save", {"new_household": True, "person": {"full_name": "x"}},
                token=user)[0] == 403


def test_lookup_rejects_places_with_other_names():
    from handlers.geo import names_match
    assert names_match("Jala Vihar Society, Anand", "Jala Vihar, Anand, Gujarat")
    assert not names_match("Jala Vihar Society, Anand", "Dev Vihar, Anand, Gujarat")
    assert not names_match("Prasthan Society, Anand", "Prathan Parlour, Anand")
    assert not names_match("Society, Anand", "Any Society, Anand")


def test_open_link_cannot_claim_an_admin_number(api):
    api_mod, _ = api
    tok = admin_token(api_mod)
    _, out = call(api_mod, "POST", "/api/admin/invite", {}, token=tok)
    from handlers import auth, common
    # pretend the AdminPhones number has not registered yet
    common.app_table().delete_item(Key={"pk": f"member#{ADMIN}", "sk": "member"})
    common.app_table().delete_item(Key={"pk": f"password#{ADMIN}", "sk": "password"})
    assert auth.get_member(ADMIN) is None
    assert call(api_mod, "POST", "/api/invite/accept", {"t": out["token"], "phone": ADMIN, "password": PW})[0] == 409


def _role(api_mod, tok, phone, role):
    return call(api_mod, "POST", "/api/admin/role", {"phone": phone, "role": role}, token=tok)[0]


def _invite(api_mod, tok, **body):
    return call(api_mod, "POST", "/api/admin/invite", body, token=tok)[0]


def test_roles_super_admin_admin_user(api):
    """The role rules, action by action: super admin > admin > user."""
    api_mod, _ = api
    sup = admin_token(api_mod)
    ADMIN2, USER, OTHER = "919800000021", "919800000022", "919800000023"
    for p in (ADMIN2, USER, OTHER):
        signup(api_mod, p, ip=f"3.3.3.{p[-1]}")
    # only the super admin makes admins
    assert _role(api_mod, sup, ADMIN2, "admin") == 200
    st, out = call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN2, "password": PW})
    assert st == 200 and out["member"]["role"] == "admin"
    adm = out["token"]
    # an admin approves, blocks and resets users
    assert _role(api_mod, adm, USER, "member") == 200
    assert _role(api_mod, adm, OTHER, "blocked") == 200
    assert _invite(api_mod, adm, phone=USER) == 200
    assert _invite(api_mod, adm, person_id="T-02-01") == 200
    # ...but can't hand out admin, touch other admins or the super admin, or reset them
    assert _role(api_mod, adm, USER, "admin") == 403
    assert _invite(api_mod, adm, phone=OTHER, role="admin") == 403
    assert _role(api_mod, adm, ADMIN, "blocked") == 403
    assert _role(api_mod, adm, ADMIN2, "member") == 403
    assert _invite(api_mod, adm, phone=ADMIN) in (400, 403)
    assert _invite(api_mod, adm, phone=ADMIN2) == 400
    # a user has no admin pages at all
    st, out = call(api_mod, "POST", "/api/auth/password", {"phone": USER, "password": PW})
    usr = out["token"]
    assert call(api_mod, "GET", "/api/admin/members", token=usr)[0] == 403
    assert _role(api_mod, usr, OTHER, "member") == 403
    # nobody can change the super admin from the website, not even the super admin
    assert _role(api_mod, sup, ADMIN, "member") == 403
    assert _invite(api_mod, sup, phone=ADMIN) == 400
    # the super admin can reset an admin's password, and removing admin rights logs them out
    assert _invite(api_mod, sup, phone=ADMIN2) == 200
    assert _role(api_mod, sup, ADMIN2, "member") == 200
    assert call(api_mod, "GET", "/api/me", token=adm)[0] == 401
    # refused attempts are in the activity log
    events = call(api_mod, "GET", "/api/admin/audit", token=sup)[1]["events"]
    assert any(e["action"] == "refused_set_role" for e in events)


def test_blocking_logs_out_at_once(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    signup(api_mod, UNLISTED)
    assert _role(api_mod, sup, UNLISTED, "member") == 200
    tok = call(api_mod, "POST", "/api/auth/password", {"phone": UNLISTED, "password": PW})[1]["token"]
    assert _role(api_mod, sup, UNLISTED, "blocked") == 200
    assert _role(api_mod, sup, UNLISTED, "member") == 200
    assert call(api_mod, "GET", "/api/me", token=tok)[0] == 401


def test_super_admin_comes_only_from_deploy_settings(api, monkeypatch):
    api_mod, _ = api
    sup = admin_token(api_mod)
    assert _role(api_mod, sup, ADMIN, "superadmin") == 400
    # taken off the AdminPhones list: drops to admin on the next request
    monkeypatch.setenv("ADMIN_PHONES", "919800000099")
    st, out = call(api_mod, "GET", "/api/me", token=sup)
    assert st == 200 and out["member"]["role"] == "admin"


def test_old_reset_link_stops_once_the_user_becomes_admin(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    ADMIN2, USER = "919800000031", "919800000032"
    signup(api_mod, ADMIN2, ip="4.4.4.1")
    signup(api_mod, USER, ip="4.4.4.2")
    assert _role(api_mod, sup, ADMIN2, "admin") == 200
    assert _role(api_mod, sup, USER, "member") == 200
    adm = call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN2, "password": PW})[1]["token"]
    st, out = call(api_mod, "POST", "/api/admin/invite", {"phone": USER}, token=adm)
    assert st == 200
    assert _role(api_mod, sup, USER, "admin") == 200
    assert call(api_mod, "POST", "/api/invite/accept", {"t": out["token"], "password": "another-pass-88"})[0] == 409
def _approved(api_mod, sup, phone, person_id=None):
    signup(api_mod, phone, ip=f"5.5.{phone[-2]}.{phone[-1]}")
    if person_id:
        assert call(api_mod, "POST", "/api/admin/link", {"phone": phone, "person_id": person_id}, token=sup)[0] == 200
    assert _role(api_mod, sup, phone, "member") == 200
    return call(api_mod, "POST", "/api/auth/password", {"phone": phone, "password": PW})[1]["token"]


def test_family_hides_details_from_others(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    fam = _approved(api_mod, sup, "919800000041", "T-01-02")
    other = _approved(api_mod, sup, "919800000042", "T-02-01")
    body = {"person_id": "T-01-02", "person": {"mobile": "9800011111", "occupation": "Teacher", "hidden": ["contact", "work"]}}
    assert call(api_mod, "POST", "/api/person/save", body, token=fam)[0] == 200
    p = call(api_mod, "GET", "/api/person", qs={"id": "T-01-02"}, token=other)[1]["person"]
    assert p["mobile"] is None and p["occupation"] is None and "hidden" not in p
    p = call(api_mod, "GET", "/api/person", qs={"id": "T-01-02"}, token=fam)[1]["person"]
    assert p["mobile"] == "9800011111" and p["hidden"] == ["contact", "work"]
    # a search can't find (and so confirm) hidden details
    assert call(api_mod, "GET", "/api/search", qs={"q": "9800011111"}, token=other)[1]["people"] == []
    assert call(api_mod, "GET", "/api/search", qs={"q": "teacher"}, token=other)[1]["people"] == []
    assert call(api_mod, "POST", "/api/person/save", {"person_id": "T-01-02", "person": {"hidden": ["nope"]}}, token=fam)[0] == 400


def test_search_by_mobile_number(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    out = call(api_mod, "GET", "/api/search", qs={"q": "98000 00001"}, token=sup)[1]
    assert [p["id"] for p in out["people"]] == ["T-01-01"]   # the printed family number finds the head only
    out = call(api_mod, "GET", "/api/search", qs={"q": "+91 98000 00001"}, token=sup)[1]
    assert [p["id"] for p in out["people"]] == ["T-01-01"]


def test_inlaws_belong_to_each_person(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    fam = _approved(api_mod, sup, "919800000043", "T-01-02")
    body = {"person_id": "T-01-02", "person": {"inlaws_text": "Test inlaws, test village"}}
    assert call(api_mod, "POST", "/api/person/save", body, token=fam)[0] == 200
    out = call(api_mod, "GET", "/api/person", qs={"id": "T-01-02"}, token=fam)[1]
    head = next(x for x in out["family"] if x["id"] == "T-01-01")
    assert out["person"]["inlaws_text"] == "Test inlaws, test village" and head["inlaws_text"] != "Test inlaws, test village"
    assert "inlaws_text" not in out["household"]


def test_signup_suggests_the_profile_by_number_then_name(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    signup(api_mod, LISTED, name="Rinaben Chavda")
    m = next(x for x in call(api_mod, "GET", "/api/admin/members", token=sup)[1]["members"] if x["phone"] == LISTED)
    assert m["suggestion"]["household_id"] == "T-01" and m["suggestion"]["person_id"] == "T-01-02"
    assert m["role"] == "pending"   # never approved or merged automatically


def test_messages_reports_and_likes(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000044")
    assert call(api_mod, "POST", "/api/feedback", {"kind": "suggestion", "text": "Add a blood donor list"}, token=usr)[0] == 200
    assert call(api_mod, "POST", "/api/feedback", {"kind": "report", "text": "Fake"}, token=usr)[0] == 400
    assert call(api_mod, "POST", "/api/feedback", {"kind": "report", "text": "Fake", "person_id": "T-02-01"}, token=usr)[0] == 200
    assert call(api_mod, "GET", "/api/admin/feedback", token=usr)[0] == 403
    items = call(api_mod, "GET", "/api/admin/feedback", token=sup)[1]["items"]
    assert {i["kind"] for i in items} == {"suggestion", "report"}
    assert call(api_mod, "POST", "/api/admin/feedback/done", {"id": items[0]["id"]}, token=sup)[0] == 200
    assert call(api_mod, "POST", "/api/person/like", {"person_id": "T-02-01"}, token=usr)[1] == {"count": 1, "mine": True}
    assert call(api_mod, "POST", "/api/person/like", {"person_id": "T-02-01"}, token=usr)[1] == {"count": 0, "mine": False}


def test_activity_log_names_and_search(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000045", "T-02-01")
    call(api_mod, "GET", "/api/search", qs={"q": "doctor"}, token=usr)
    ev = call(api_mod, "GET", "/api/admin/audit", qs={"who": "0045"}, token=sup)[1]["events"]
    assert ev and all(e["phone"] == "919800000045" for e in ev) and ev[0]["name"] == "વાઢેર જયભાઈ દેવભાઈ"
    ev = call(api_mod, "GET", "/api/admin/audit", qs={"who": "jaybhai", "what": "search"}, token=sup)[1]["events"]
    assert ev and all(e["action"] == "search" for e in ev)


def test_clan_tree_for_every_member(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000046")
    assert call(api_mod, "GET", "/api/admin/tree", token=usr)[0] == 403
    assert call(api_mod, "GET", "/api/tree", token=usr)[1]["can_manage"] is False
    st, out = call(api_mod, "GET", "/api/tree", token=sup)
    assert st == 200
    families = [f for g in out["tree"] for v in g["villages"] for f in v["families"]]
    head = next(f for f in families if f["id"] == "T-01-01")
    assert [s["id"] for s in head["spouses"]] == ["T-01-02"]   # the wife sits beside her husband


def test_help_request_two_admins_direct_gifts_open_record(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    ADM2, ADM3 = "919800000051", "919800000052"
    for p in (ADM2, ADM3):
        signup(api_mod, p, ip=f"6.6.6.{p[-1]}")
        assert _role(api_mod, sup, p, "admin") == 200
    a2 = call(api_mod, "POST", "/api/auth/password", {"phone": ADM2, "password": PW})[1]["token"]
    a3 = call(api_mod, "POST", "/api/auth/password", {"phone": ADM3, "password": PW})[1]["token"]
    usr = _approved(api_mod, sup, "919800000053", "T-01-02")
    other = _approved(api_mod, sup, "919800000054", "T-02-01")
    body = {"title": "Operation for test person", "story": "Hospital estimate attached", "cause": "medical",
            "beneficiary_name": "Test person", "beneficiary_person_id": "T-01-01", "amount_needed": "50,000",
            "upi_id": "testfamily@okaxis"}
    assert call(api_mod, "POST", "/api/help/raise", {**body, "upi_id": "not-upi"}, token=usr)[0] == 400
    st, out = call(api_mod, "POST", "/api/help/raise", body, token=usr)
    assert st == 200
    hid = out["id"]
    # waiting: other members don't see it, and nobody can give yet
    assert all(r["id"] != hid for r in call(api_mod, "GET", "/api/help", token=other)[1]["requests"])
    assert call(api_mod, "POST", "/api/help/give", {"id": hid, "amount": 100}, token=other)[0] == 400
    # the member who raised it can't approve; approvals need a note; two different admins approve
    assert call(api_mod, "POST", "/api/admin/help/review", {"id": hid, "decision": "approve"}, token=a2)[0] == 400
    assert call(api_mod, "POST", "/api/admin/help/review", {"id": hid, "decision": "approve", "note": "Called the family"}, token=a2)[1]["status"] == "pending"
    assert call(api_mod, "POST", "/api/admin/help/review", {"id": hid, "decision": "approve", "note": "again"}, token=a2)[0] == 403
    assert call(api_mod, "POST", "/api/admin/help/review", {"id": hid, "decision": "approve", "note": "Saw the estimate"}, token=a3)[1]["status"] == "approved"
    # gifts go on the record; a private donor's name is hidden from others, the amount is not
    assert call(api_mod, "POST", "/api/help/give", {"id": hid, "amount": "5000", "ref": "UPI123", "private": True}, token=other)[0] == 200
    r = call(api_mod, "GET", "/api/help/one", qs={"id": hid}, token=usr)[1]["request"]
    assert r["given"] == 5000 and r["confirmed"] == 0 and r["gifts_list"][0]["name"] == "A member"
    assert r["upi_id"] is None  # how money reaches the family is not decided yet, so no UPI is shown
    g = r["gifts_list"][0]["id"]
    assert call(api_mod, "POST", "/api/help/confirm", {"id": hid, "gift_id": g}, token=other)[0] == 403
    assert call(api_mod, "POST", "/api/help/confirm", {"id": hid, "gift_id": g}, token=usr)[0] == 200
    assert call(api_mod, "POST", "/api/help/spend", {"id": hid, "amount": 4000, "what": "Hospital bill"}, token=usr)[0] == 200
    r = call(api_mod, "GET", "/api/help/one", qs={"id": hid}, token=other)[1]["request"]
    assert r["confirmed"] == 5000 and r["spent"] == 4000 and r["gifts_list"][0]["mine"]
    assert call(api_mod, "POST", "/api/admin/help/close", {"id": hid}, token=a2)[0] == 200
    assert any(x["id"] == hid and x["status"] == "closed" for x in call(api_mod, "GET", "/api/help", token=other)[1]["requests"])


def test_help_request_says_when_too_few_admins_and_hides_reviewer_number(api):
    api_mod, _ = api
    sup = admin_token(api_mod)
    ADM = "919800000061"
    signup(api_mod, ADM, ip="6.6.7.1")
    assert _role(api_mod, sup, ADM, "admin") == 200
    a = call(api_mod, "POST", "/api/auth/password", {"phone": ADM, "password": PW})[1]["token"]
    usr = _approved(api_mod, sup, "919800000062", "T-01-02")
    body = {"title": "School fees", "story": "Fee receipt seen", "cause": "education",
            "beneficiary_name": "Test student", "amount_needed": "10,000", "upi_id": "teststudent@okaxis"}
    hid = call(api_mod, "POST", "/api/help/raise", body, token=usr)[1]["id"]
    # the super admin and one admin can approve: nobody is short
    r = call(api_mod, "GET", "/api/help/one", qs={"id": hid}, token=usr)[1]["request"]
    assert r["reviewers_short"] == 0
    # a request raised by the only other admin can't reach two approvals
    hid2 = call(api_mod, "POST", "/api/help/raise", body, token=a)[1]["id"]
    assert call(api_mod, "GET", "/api/help/one", qs={"id": hid2}, token=a)[1]["request"]["reviewers_short"] == 1
    # a rejection tells the member who and why, never the admin's number
    assert call(api_mod, "POST", "/api/admin/help/review", {"id": hid, "decision": "reject", "note": "No papers"}, token=a)[0] == 200
    rej = call(api_mod, "GET", "/api/help/one", qs={"id": hid}, token=usr)[1]["request"]["rejection"]
    assert rej["note"] == "No papers" and "phone" not in rej and ADM not in str(rej)


def test_help_review_refuses_a_stale_write(api):
    api_mod, _ = api
    from handlers import helpreq
    sup = admin_token(api_mod)
    usr = _approved(api_mod, sup, "919800000071", "T-01-02")
    body = {"title": "Stale test", "story": "x", "cause": "medical", "beneficiary_name": "Test person",
            "amount_needed": "1000", "upi_id": "stale@okaxis"}
    hid = call(api_mod, "POST", "/api/help/raise", body, token=usr)[1]["id"]
    first, second = helpreq._get(hid), helpreq._get(hid)
    assert helpreq._save({**first, "note_a": 1}) is True
    assert helpreq._save({**second, "note_b": 1}) is False


def test_adding_a_new_list_never_touches_what_is_there(api, monkeypatch):
    api_mod, sent = api
    import boto3
    import import_directory as imp
    from handlers import directory
    t = boto3.resource("dynamodb", region_name="ap-south-1").Table("TestDirectory")
    def person(pid, hid, no, name, rel, rel_en, g, birth, kind, status, extra=None):
        return [pid, hid, no, name, *name.split(), rel, rel_en, g, birth, kind, "8", status, "", "સર", "", "New list", extra or {}]
    new = {
        "households": [["N-01", "New list", 1, "01", "", 2, "સર", "ઘર નં. ૧, કામરેજ, સુરત.", "", "ખેતી", "98000 00001, 98000 00077", ""],
                       ["N-02", "New list", 1, "02", "", 1, "ભુપગઢ", "બસ સ્ટેન્ડ, કુવાડવા રોડ, ભુપગઢ. (હાલ : આણંદ)", "", "", "", ""]],
        "people": [person("N-01-01", "N-01", 1, "ચાવડા નવલબેન દેવભાઈ", "પોતે", "Self (head)", "F", "1950", "year only", "widow"),
                   person("N-01-02", "N-01", 2, "ચાવડા અજભાઈ દેવભાઈ", "પુત્ર", "Son", "M", "1-1-1990", "check", "પરણિત", {"is_deceased": True}),
                   person("N-02-01", "N-02", 1, "વાઢેર જયભાઈ દેવભાઈ", "પોતે", "Self (head)", "M", "-", "not given", "")],
    }
    items = imp.build_items(new, [], [])
    before = imp.scan(t)
    imp.add_new(t, items, apply=False)
    assert imp.scan(t) == before
    imp.add_new(t, items, apply=True, before_write=lambda n, live: imp.number_people(n, live, "TestApp", None, "ap-south-1"))
    rows = {(i["pk"], i["sk"]): i for i in imp.scan(t)}
    assert all(rows[(i["pk"], i["sk"])] == i for i in before)          # nothing old changed
    assert rows[("PHONE#919800000001", "PHONE")]["household_id"] == "T-01"   # the number stays with its family
    assert rows[("PHONE#919800000077", "PHONE")]["household_id"] == "N-01"
    d = directory.load(force=True)
    assert len(d["by_no"]) == 6
    assert (d["households"]["N-01"]["residence_place_id"], d["households"]["N-01"]["native_place_id"]) == ("kamrej", "sar")
    assert d["households"]["N-02"]["residence_place_id"] == "anand"
    assert imp.residence_place("મુ. ભુપગઢ, જી. રાજકોટ.") == "bhupgadh"   # taluka is not the town
    assert d["people"]["N-01-01"]["marital_status"] == "widowed"
    assert d["people"]["N-01-02"]["is_deceased"] and "birth_year" not in d["people"]["N-01-02"]
    with pytest.raises(SystemExit):                                    # a second run stops instead of overwriting
        imp.add_new(t, items, apply=True)
