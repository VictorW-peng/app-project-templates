import pytest
from fastapi.testclient import TestClient

from app.bootstrap.init_app import create_app
from app.system.service import AuthService
from tests.conftest import build_test_settings
from tests.system_store import EXAMPLE, Store


WEB = {"Origin": "http://localhost:15010", "X-App-Client": "browser"}
LOGIN = {"username": "admin", "password": "password"}


def make_auth_client(store=None, settings=None) -> TestClient:
    store = store or Store()
    settings = settings or build_test_settings()
    service = AuthService(store, settings, lambda: store.now)
    return TestClient(create_app(settings=settings, system_repository=store, auth_service=service))


def bearer(client: TestClient, username: str = "admin") -> dict:
    result = client.post("/api/auth/login", json={**LOGIN, "username": username})
    assert result.status_code == 200
    assert "set-cookie" not in result.headers
    return {"Authorization": "Bearer " + result.json()["access_token"]}


def test_auth_openapi_exposes_only_four_operations() -> None:
    schema = make_auth_client().app.openapi()
    operations = {
        (method, path)
        for path, methods in schema["paths"].items()
        if path.startswith("/api/auth/")
        for method in methods
    }
    assert operations == {
        ("post", "/api/auth/login"),
        ("get", "/api/auth/me"),
        ("post", "/api/auth/logout"),
        ("put", "/api/auth/password"),
    }
    assert "CaptchaResponse" not in schema["components"]["schemas"]


def test_removed_auth_query_returns_not_found() -> None:
    assert make_auth_client().get("/api/auth/captcha").status_code == 404


def test_login_openapi_defines_credentials_and_bearer_response() -> None:
    schema = make_auth_client().app.openapi()
    login = schema["paths"]["/api/auth/login"]["post"]
    request = login["requestBody"]["content"]["application/json"]["schema"]
    response = login["responses"]["200"]["content"]["application/json"]["schema"]
    assert request["$ref"] == "#/components/schemas/LoginRequest"
    assert {item["$ref"] for item in response["oneOf"]} == {
        "#/components/schemas/ApiLogin",
        "#/components/schemas/BrowserLogin",
    }

    models = schema["components"]["schemas"]
    credentials = models["LoginRequest"]
    assert set(credentials["properties"]) == set(credentials["required"]) == {"username", "password"}
    assert credentials["additionalProperties"] is False
    assert set(models["ApiLogin"]["properties"]) == {"access_token", "token_type", "expires_in", "user"}


def test_login_returns_contract_shape() -> None:
    response = make_auth_client().post("/api/auth/login", json={"username": "admin", "password": "password"})

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"access_token", "token_type", "expires_in", "user"}
    assert body["access_token"]
    assert body["token_type"] == "Bearer"
    assert body["expires_in"] == 259200
    assert body["user"]["id"] == 1
    assert body["user"]["roles"] == ["admin"]
    assert body["user"]["permissions"] == ["*:*:*"]


def test_browser_login_and_restore_only_expose_public_fields() -> None:
    client = make_auth_client()
    response = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "password"},
        headers={"Origin": "http://localhost:15010", "X-App-Client": "browser"},
    )
    assert response.status_code == 200
    assert set(response.json()) == {"user", "expires_in"}
    assert "HttpOnly" in response.headers["Set-Cookie"]
    me = client.get("/api/auth/me")
    assert me.status_code == 200 and set(me.json()) == {"user", "expires_in"}
    assert set(me.json()["user"]) == {"id", "username", "display_name", "roles", "permissions"}
    assert "Set-Cookie" not in me.headers


def test_business_errors_are_scoped_and_correlated() -> None:
    response = make_auth_client().get("/api/business/example", headers={"X-Request-ID": "ledger-1"})
    assert response.status_code == 401
    assert response.headers["X-Request-ID"] == "ledger-1"
    assert response.json()["errorCode"] == "AUTH.UNAUTHORIZED"


@pytest.mark.parametrize(
    "fields",
    [
        {"username": " "},
        {"username": "a" * 65},
        {"password": "short"},
        {"password": " " * 8},
        {"password": "数" * 25},
        {"password": "a" * 257},
        {"captcha": "code"},
        {"captcha_id": "id"},
        {"captcha_required": False},
    ],
)
def test_login_rejects_invalid_or_extra_fields(fields: dict) -> None:
    response = make_auth_client().post(
        "/api/auth/login", json={"username": "admin", "password": "password", **fields}
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_request"


def test_login_rejects_wrong_credentials_with_contract_error() -> None:
    response = make_auth_client().post(
        "/api/auth/login", json={"username": "admin", "password": "wrong-password"}
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_credentials"


def test_me_requires_bearer_token_and_returns_user() -> None:
    client = make_auth_client()

    unauthenticated = client.get("/api/auth/me")
    assert unauthenticated.status_code == 401
    assert unauthenticated.headers["WWW-Authenticate"] == "Bearer"
    assert unauthenticated.json()["error"]["code"] == "unauthenticated"

    current = client.get("/api/auth/me", headers=bearer(client))
    assert current.status_code == 200
    assert current.json()["user"]["username"] == "admin"


def test_issue_and_logout_purge_only_128_expired_sessions_per_scope():
    store = Store()
    client = make_auth_client(store)
    active = bearer(client)
    row = next(iter(store.sessions.values()))
    expired = dict(row, expires_at=store.now)
    for i in range(257):
        store.sessions[str(i)] = dict(expired, token_hash=str(i))
    store.sessions["other"] = dict(expired, application="other")
    store.sessions["test"] = dict(expired, environment="other")
    new = bearer(client)
    assert sum(key.isdecimal() for key in store.sessions) == 129
    assert client.post("/api/auth/logout", headers=new).status_code == 204
    assert sum(key.isdecimal() for key in store.sessions) == 1
    assert {"other", "test"} <= store.sessions.keys()
    assert client.get("/api/auth/me", headers=active).status_code == 200


def test_logout_returns_204_and_revokes_token():
    store = Store()
    client = make_auth_client(store)
    headers = bearer(client)
    for _ in range(2):
        out = client.post("/api/auth/logout", headers=headers)
        assert out.status_code == 204 and not out.content
    assert not store.sessions
    assert client.post("/api/auth/logout").status_code == 401


def test_change_password_verifies_old_password():
    store = Store()
    client = make_auth_client(store)
    headers = bearer(client)
    for old, new, status, code in [
        ("wrong-password", "new-password", 401, "invalid_credentials"),
        ("password", "short", 400, "invalid_request"),
        ("password", "new-password", 204, None),
        ("password", "later-password", 401, "invalid_credentials"),
    ]:
        result = client.put(
            "/api/auth/password", headers=headers, json={"old_password": old, "new_password": new}
        )
        assert result.status_code == status
        if code:
            assert result.json()["error"]["code"] == code
        else:
            assert result.content == b""
            assert store.events[-1]["http_status"] == 204
    assert client.post("/api/auth/login", json={**LOGIN, "password": "new-password"}).status_code == 200


def test_management_access_revoke_restore_and_disable():
    store = Store()
    client = make_auth_client(store)
    client.headers.update(bearer(client))
    roles = "/api/admin/roles"
    members = "/api/admin/members"
    example = "/api/business/example"
    assert client.get("/api/admin/permissions").json()["data"][0]["code"] == EXAMPLE
    role = {"name": "工装查看", "key": "reader", "permissions": [EXAMPLE]}
    assert client.post(roles, json=role).json()["data"]["id"] == 100
    assert client.post(roles, json=role).status_code == 409
    assert client.get(roles + "?pageNum=4&pageSize=1").json()["rows"][0]["key"] == "reader"
    assert client.get(roles + "?pageSize=101").status_code == 400
    assert client.get(members + "/role-options?pageSize=100").json()["total"] == 3
    payload = {**LOGIN, "username": "worker", "display_name": "测试", "role_ids": [100]}
    assert client.post(members, json={**payload, "role_ids": []}).status_code == 400
    assert client.post(members, json=payload).json()["data"]["enabled"] is True
    assert client.post(members, json=payload).status_code == 409
    assert client.get(members).json()["total"] == 2
    assert client.put(members + "/1/status", json={"enabled": False}).status_code == 403
    assert client.put(members + "/100/status", json={"enabled": "false"}).status_code == 400
    assert client.put(members + "/100/roles", json={"role_ids": [1]}).status_code == 403
    assert client.put(members + "/100/roles", json={"role_ids": [99]}).status_code == 400
    assert client.put(members + "/100/roles", json={"role_ids": [100]}).status_code == 200
    assert client.put(roles + "/1/permissions", json={"permissions": []}).status_code == 403
    assert client.put(roles + "/101/permissions", json={"permissions": []}).status_code == 404
    worker = make_auth_client(store)
    worker.headers.update(bearer(worker, "worker"))
    assert worker.get(example).json()["data"]["items"]
    assert worker.get(members).status_code == 403
    for codes, status in [
        (["system:user:add"], 403),
        (["unknown"], 400),
        ([], 200),
        ([], 200),
        ([EXAMPLE], 200),
    ]:
        result = client.put(roles + "/100/permissions", json={"permissions": codes})
        assert result.status_code == status
        if status == 200:
            assert worker.get(example).status_code == (200 if codes else 403)
    changes = [
        e["detail"] for e in store.events if e["action_key"] == "setPermissions" and e["http_status"] == 200
    ]
    assert changes == [
        f"added=[] removed=[{EXAMPLE}]",
        "added=[] removed=[]",
        f"added=[{EXAMPLE}] removed=[]",
    ]
    for role_id, can_read_members in [(2, True), (3, False)]:
        assert client.put(members + "/100/roles", json={"role_ids": [role_id]}).status_code == 200
        assert worker.get(members).status_code == (200 if can_read_members else 403)
        assert worker.get(roles).status_code == (403 if can_read_members else 200)
        if can_read_members:
            assert worker.put(members + "/100/status", json={"enabled": False}).status_code == 403
            assert worker.put(members + "/100/roles", json={"role_ids": []}).status_code == 403
            assert worker.get(members + "/role-options").json()["total"] == 1
        assert (
            worker.post(members, json={**payload, "username": "another", "role_ids": [3]}).status_code == 403
        )
    for enabled in (False, False, True):
        assert client.put(members + "/100/status", json={"enabled": enabled}).status_code == 200
        assert worker.get("/api/auth/me").status_code == 401
        if not enabled:
            assert (
                make_auth_client(store)
                .post("/api/auth/login", json={**LOGIN, "username": "worker"})
                .status_code
                == 401
            )
    assert store.users[100]["session_version"] == 1
    assert bearer(make_auth_client(store), "worker")


def test_cookie_origin_and_channel_isolation():
    store = Store()
    browser = make_auth_client(store)
    api = make_auth_client(store)
    headers = bearer(api)
    assert api.get("/api/auth/me", headers={**headers, "Origin": "null"}).status_code == 403
    assert api.get("/api/auth/me", headers={**headers, "Origin": WEB["Origin"]}).status_code == 200
    for marker in [{"Origin": WEB["Origin"]}, {"X-App-Client": "browser"}, {**WEB, "Origin": "null"}]:
        assert browser.post("/api/auth/login", json=LOGIN, headers=marker).status_code == 403
    response = browser.post("/api/auth/login", headers=WEB, json=LOGIN)
    assert "Max-Age=259200" in response.headers["set-cookie"]
    assert response.headers["cache-control"] == "no-store"
    cookie = next(iter(browser.cookies.keys()))
    token = browser.cookies[cookie]
    assert browser.get("/api/auth/me", headers={"Origin": "https://bad.example"}).status_code == 403
    assert (
        browser.post("/api/auth/logout", headers={**WEB, "Origin": "https://bad.example"}).status_code == 403
    )
    assert browser.post("/api/auth/logout", headers={**WEB, **headers}).status_code == 400
    assert (
        browser.get("/api/auth/me", headers={"Cookie": f"{cookie}={token}; {cookie}={token}"}).status_code
        == 400
    )
    assert api.get("/api/auth/me", headers={"Authorization": "Bearer " + token}).status_code == 401
    api.post("/api/auth/logout", headers={"Authorization": "Bearer " + token})
    assert browser.get("/api/auth/me").status_code == 200
    assert browser.post("/api/admin/roles", json={}).status_code == 403
    assert browser.put("/api/auth/password", json={}).status_code == 403
    out = browser.post("/api/auth/logout", headers=WEB)
    assert out.status_code == 204 and "Max-Age=0" in out.headers["set-cookie"]
    assert browser.get("/api/auth/me").status_code == 401
    assert api.get("/api/auth/me", headers=headers).status_code == 200


def test_failed_switch_keeps_previous_revocation_and_correlates_errors():
    store = Store()
    client = make_auth_client(store)
    client.post("/api/auth/login", json=LOGIN, headers=WEB)
    store.fail_action = "login"
    result = client.post("/api/auth/login", json=LOGIN, headers={**WEB, "X-Request-ID": "switch-1"})
    assert result.status_code == 500 and result.json()["error"]["code"] == "internal_error"
    assert "sensitive diagnostic" not in result.text
    assert [(e["action_key"], e["http_status"]) for e in store.events if e["request_id"] == "switch-1"] == [
        ("logout", 204),
        ("login", 500),
    ]
    assert not store.sessions


def test_switch_records_old_actor_then_new_and_disable_invalidates_all_channels():
    store = Store()
    admin = make_auth_client(store)
    admin.headers.update(bearer(admin))
    payload = {**LOGIN, "username": "other", "display_name": "成员", "role_ids": [2]}
    assert admin.post("/api/admin/members", json=payload).status_code == 200
    clients = [make_auth_client(store) for _ in range(3)]
    assert clients[0].post("/api/auth/login", json=LOGIN, headers=WEB).status_code == 200
    for client in clients[:2]:
        switch = client.post("/api/auth/login", json={**LOGIN, "username": "other"}, headers=WEB)
        assert switch.status_code == 200
        if client is clients[0]:
            events = [e for e in store.events if e["request_id"] == switch.headers["X-Request-ID"]]
            assert [(e["action_key"], e["actor_id"]) for e in events] == [("logout", 1), ("login", 100)]
    clients[2].headers.update(bearer(clients[2], "other"))
    for client in clients:
        assert client.get("/api/admin/members").status_code == 200
    for enabled in (False, True):
        assert admin.put("/api/admin/members/100/status", json={"enabled": enabled}).status_code == 200
        for client in clients:
            assert client.get("/api/auth/me").status_code == 401


def test_ambiguous_headers_and_non_json_fail_before_issue():
    store = Store()
    client = make_auth_client(store)
    origin = WEB["Origin"]
    url = "/api/auth/login"
    assert client.post(url, headers={"Authorization": "Bearer unexpected"}, json=LOGIN).status_code == 400
    assert client.post(url, headers=[*WEB.items(), ("Origin", origin)], json=LOGIN).status_code == 403
    assert client.post(url, headers=[*WEB.items(), ("X-App-Client", "browser")], json=LOGIN).status_code == 400
    assert client.post(url, data=LOGIN).status_code == 400
    assert not store.sessions


def test_failed_logout_keeps_cookie_and_store_available_for_retry():
    store = Store()
    browser = make_auth_client(store)
    browser.post("/api/auth/login", json=LOGIN, headers=WEB)
    store.fail_action = "logout"
    failure = browser.post("/api/auth/logout", headers=WEB)
    assert failure.status_code == 500 and "set-cookie" not in failure.headers
    assert browser.get("/api/auth/me").status_code == 200
    store.fail_action = None
    assert browser.post("/api/auth/logout", headers=WEB).status_code == 204


def test_audit_failure_rolls_back_and_records_rejection():
    store = Store()
    client = make_auth_client(store)
    client.headers.update(bearer(client))
    store.fail_action = "createRole"
    result = client.post("/api/admin/roles", json={"key": "worker", "name": "工装", "permissions": []})
    assert result.status_code == 500 and result.json()["errorCode"] == "SYSTEM.INTERNAL_ERROR"
    assert 100 not in store.roles
    assert store.events[-1]["request_id"] == result.headers["X-Request-ID"]
    assert store.events[-1]["http_status"] == 500


def test_multiple_audit_rows_and_membership_change_rollback_together(monkeypatch):
    store = Store()
    client = make_auth_client(store)
    client.headers.update(bearer(client))
    previous = list(range(100, 200))
    replacement = list(range(200, 300))
    for i in previous + replacement:
        store.roles[i] = {"id": i, "role_key": f"r{i}", "role_name": f"角色{i}"}
    options = []
    for page in (1, 2, 3):
        result = client.get(f"/api/admin/members/role-options?pageNum={page}&pageSize=100").json()
        assert result["total"] == 202
        options.extend(r["id"] for r in result["rows"])
    assert options == [2, 3] + previous + replacement
    store.users[100] = {**store.users[1], "id": 100, "username": "worker"}
    store.links["members"][100] = previous
    audit = store.audit

    def fail_second(event):
        if event["http_status"] == 200 and event["detail"].startswith("added=[245,"):
            raise RuntimeError("write failed")
        audit(event)

    monkeypatch.setattr(store, "audit", fail_second)
    path = "/api/admin/members/100/roles"
    response = client.put(path, json={"role_ids": replacement})
    assert response.status_code == 500 and store.links["members"][100] == previous
    assert [e["http_status"] for e in store.events if e["action_key"] == "setRoles"] == [500]
    monkeypatch.setattr(store, "audit", audit)
    response = client.put(path, json={"role_ids": replacement})
    assert response.status_code == 200 and store.links["members"][100] == replacement
    details = [e["detail"] for e in store.events if e["request_id"] == response.headers["X-Request-ID"]]
    assert len(details) == 3
    assert all(str(i) in ",".join(details) for i in previous + replacement)
    for expected in (3, 1):
        response = client.put(path, json={"role_ids": []})
        assert response.status_code == 200 and response.json()["data"]["roles"] == []
        events = [e for e in store.events if e["request_id"] == response.headers["X-Request-ID"]]
        assert len(events) == expected
        assert all(e["detail"].startswith("added=[]") for e in events)
    assert store.events[-1]["detail"] == "added=[] removed=[]"


def test_shared_terminal_short_session_and_production_cookie():
    settings = build_test_settings()
    settings.app.env = "production"
    settings.auth.web_origins = "https://app.example.org"
    settings.auth.cookie_path = "/tools/api"
    settings.auth.cookie_persistent = False
    settings.auth.expire_minutes = 1
    client = make_auth_client(settings=settings)
    response = client.post(
        "/api/auth/login", json=LOGIN, headers={**WEB, "Origin": settings.auth.web_origins}
    )
    assert response.status_code == 200 and response.json()["expires_in"] == 60
    cookie = response.headers["set-cookie"].lower()
    assert all(item in cookie for item in ("httponly", "secure", "samesite=lax", "path=/tools/api"))
    assert not any(item in cookie for item in ("domain=", "max-age=", "expires="))


def test_all_public_operations_correlate_request_and_rejection():
    store = Store()
    client = make_auth_client(store)
    paths = client.app.openapi()["paths"]
    operations = [
        (path, verb)
        for path in paths
        if path.startswith(("/api/auth/", "/api/admin/", "/api/business/"))
        for verb in paths[path]
    ]
    assert len(operations) == 14
    for i, (path, verb) in enumerate(operations):
        rid = f"trace-{i}"
        response = client.request(verb, path.replace("{id}", "100"), headers={"X-Request-ID": rid})
        assert response.status_code == (400 if path.endswith("/login") else 401)
        assert response.headers["X-Request-ID"] == store.events[-1]["request_id"] == rid
        assert store.events[-1]["action_key"] == paths[path][verb]["operationId"]
        assert "no-store" in response.headers["Cache-Control"]


@pytest.mark.parametrize("path,body", [
    ("members/{}/status", {"enabled": False}),
    ("members/{}/roles", {"role_ids": []}),
    ("roles/{}/permissions", {"permissions": []}),
])
def test_path_id_matches_audit_target(path, body):
    store = Store()
    client = make_auth_client(store)
    client.headers.update(bearer(client))
    store.roles[100] = {"id": 100, "role_key": "reader", "role_name": "Reader"}
    store.users[100] = {**store.users[1], "id": 100, "username": "worker"}
    store.links["roles"][100] = [9]
    store.links["members"][100] = [100]
    url = "/api/admin/" + path
    for invalid in ("100.0", "0", "-1", "9223372036854775808"):
        assert client.put(url.format(invalid), json=body).status_code == 400
        assert store.events[-1]["target_id"] is None
        assert store.users[100]["status"] == 1
        assert store.links["members"][100] == [100] and store.links["roles"][100] == [9]
    assert client.put(url.format(100), json=body).status_code == 200
    assert store.events[-1]["target_id"] == 100


@pytest.mark.parametrize("browser", [True, False])
@pytest.mark.parametrize("content,media", [(b"x", "text/plain"), (b"{}", "application/json")])
def test_logout_rejects_nonempty_body_before_revocation(browser, content, media):
    client = make_auth_client()
    if browser:
        assert client.post("/api/auth/login", headers=WEB, json=LOGIN).status_code == 200
        headers = WEB
    else:
        headers = bearer(client)
    result = client.post("/api/auth/logout", headers={**headers, "Content-Type": media}, content=content)
    assert result.status_code == 400 and result.json()["error"]["code"] == "invalid_request"
    assert "set-cookie" not in result.headers
    assert client.get("/api/auth/me", headers=headers).status_code == 200
    assert client.post("/api/auth/logout", headers=headers).status_code == 204
