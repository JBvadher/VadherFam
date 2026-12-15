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
    assert st == 200 and {p["id"] for p in out["people"]} == {"T-01-01", "T-01-02"}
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
    assert admin["role"] == "admin"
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
    counts = {p["id"]: p["people"] for p in out["places"]}
    assert counts == {"anand": 2, "bhupgadh": 1}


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


def test_admin_password_login(api, monkeypatch):
    api_mod, sent = api
    from handlers import passwords
    monkeypatch.setattr(passwords, "ITERATIONS", 1000)
    pw = "test-password-123"
    # nobody has a password yet
    assert call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN, "password": pw})[0] == 400
    passwords.save_password(ADMIN, pw)
    st, out = call(api_mod, "POST", "/api/auth/password", {"phone": "+" + ADMIN, "password": pw})
    assert st == 200 and out["member"]["role"] == "admin"
    assert call(api_mod, "GET", "/api/admin/members", token=out["token"])[0] == 200
    assert call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN, "password": "wrong-password"})[0] == 400
    # change it from the admin page; old one stops working
    assert call(api_mod, "POST", "/api/admin/password", {"password": "short"}, token=out["token"])[0] == 400
    assert call(api_mod, "POST", "/api/admin/password", {"password": "another-pass-456"}, token=out["token"])[0] == 200
    assert call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN, "password": pw})[0] == 400
    assert call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN, "password": "another-pass-456"})[0] == 200


def test_password_login_is_admin_only_and_limited(api, monkeypatch):
    api_mod, sent = api
    from handlers import passwords
    monkeypatch.setattr(passwords, "ITERATIONS", 1000)
    passwords.save_password(LISTED, "member-password-1")   # a plain member cannot use password login
    assert call(api_mod, "POST", "/api/auth/password", {"phone": LISTED, "password": "member-password-1"})[0] == 400
    member_token, _ = login(api_mod, sent, LISTED)
    assert call(api_mod, "POST", "/api/admin/password", {"password": "member-password-2"}, token=member_token)[0] == 403
    passwords.save_password(ADMIN, "admin-password-1")
    for _ in range(10):
        call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN, "password": "nope-nope-nope"}, ip="7.7.7.7")
    # locked for the day even with the right password
    assert call(api_mod, "POST", "/api/auth/password", {"phone": ADMIN, "password": "admin-password-1"}, ip="8.8.8.8")[0] == 429


def test_cors_preflight_succeeds():
    from handlers import api
    event = {"requestContext": {"http": {"method": "OPTIONS"}}, "rawPath": "/api/auth/password"}
    assert api.handler(event)["statusCode"] == 204
