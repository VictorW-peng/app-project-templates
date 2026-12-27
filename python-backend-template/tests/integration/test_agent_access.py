"""真实 HTTP 路由和事务替身，不使用外部服务或其他模板。"""

from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from datetime import timedelta
from threading import Event
from uuid import UUID

import pytest

from app.api.openapi import application_schema
from tests.conftest import build_test_settings
from tests.integration.test_auth_api import LOGIN, WEB, bearer, make_auth_client
from tests.system_store import EXAMPLE, Store


ROOT = "/api/internal/agent/v1/"
APP = "tools-agent"
KEY = "X-Agent-Service-Token"
HEADERS = {KEY: "test-only-service", "X-Request-ID": "check-01"}
AGENT = "business:agent:use"
SCOPE = "tooling:in-use:v1"
SOURCE = ["local", "app.business.tooling", "list_in_use_tooling"]
TOOL = {"kind": "tool", "source": SOURCE, "initiator": "model", "arguments": {}, "run_id": "r1"}
REUSE = {
    "kind": "reuse", "source": ["tool", *SOURCE], "initiator": "model",
    "run_id": "r2", "origin_run_id": "r1", "scope_ref": SCOPE,
}


def bridge(minutes=4320):
    settings = build_test_settings(bridge_app_id=APP, bridge_token=HEADERS[KEY])
    settings.auth.expire_minutes = minutes
    store = Store()
    return make_auth_client(store, settings), store


def resolve(method="GET"):
    return {"app_id": APP, "method": method}


def post(client, op, data, extra=None, status=200, error=None):
    response = client.post(ROOT + op, headers={**HEADERS, **(extra or {})}, json=data)
    assert response.status_code == status
    assert response.headers["x-request-id"] == HEADERS["X-Request-ID"]
    assert response.headers["cache-control"] == "no-store"
    assert "set-cookie" not in response.headers
    if error:
        assert response.json() == {"error": {"code": error}}
    return response.json()


def identity(client, auth):
    return {"app_id": APP, **post(client, "resolve", resolve(), auth)}


def decide(client, who, target, status=200, error=None):
    return post(client, "decide", {**who, "target": target}, status=status, error=error)


def query(who):
    return {**who, "scope_ref": SCOPE, "run_id": "r1", "invocation_id": "i1"}


def test_switch_and_session_ref_never_change_public_contract():
    disabled = Store()
    plain = make_auth_client(disabled)
    bearer(plain)
    ref = next(iter(disabled.sessions.values()))["session_ref"]
    assert UUID(ref).version == 4
    assert plain.post(ROOT + "resolve", headers=HEADERS, json=resolve()).status_code == 404
    assert [p["code"] for p in plain.get("/api/admin/permissions", headers=bearer(plain)).json()["data"]] == [EXAMPLE]
    enabled, _ = bridge()
    for client in (plain, enabled):
        schema = client.app.openapi()
        assert "internal/agent" not in str(schema) and "session_ref" not in str(schema)
        paths = application_schema(schema, "/api")["paths"]
        assert len(paths) == 12 and sum(len(ops) for ops in paths.values()) == 14


@pytest.mark.parametrize("minutes", [4320, 1])
def test_independent_login_reference_and_absolute_expiry(minutes):
    client, store = bridge(minutes)
    a, b = bearer(client), bearer(client)
    first, second = identity(client, a), identity(client, b)
    assert first == identity(client, a) and first != second
    assert first["user_id"] == second["user_id"] == "1"
    assert UUID(first["session_ref"]).version == 4
    assert first["session_ref"] not in store.sessions
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer " + first["session_ref"]}).status_code == 401
    assert client.post("/api/auth/logout", headers=a).status_code == 204
    bearer(client)
    app = {"kind": "app"}
    decide(client, first, app, 401, "unauthenticated")
    decide(client, {**second, "user_id": "2"}, app, 401, "unauthenticated")
    store.now += timedelta(minutes=minutes, seconds=-1)
    assert decide(client, second, app) == {"allowed": True}
    store.now += timedelta(seconds=1)
    decide(client, second, app, 401, "unauthenticated")


def test_origin_and_credentials_use_original_method():
    client, store = bridge()
    api = bearer(client)
    who = identity(client, api)
    assert post(client, "resolve", resolve("POST"), api)["user_id"] == "1"
    post(client, "resolve", resolve(), {**api, "Origin": "null"}, 403, "origin_denied")
    post(client, "decide", {**who, "target": TOOL}, {"Origin": "null"}, 403, "origin_denied")
    repeated = [*HEADERS.items(), *api.items(), ("Origin", WEB["Origin"]), ("Origin", WEB["Origin"])]
    assert client.post(ROOT + "resolve", headers=repeated, json=resolve()).status_code == 403
    post(client, "resolve", resolve(), {**api, **WEB}, 400, "invalid_request")
    post(client, "decide", {**who, "target": TOOL}, api, 400, "invalid_request")
    assert client.post("/api/auth/login", json=LOGIN, headers=WEB).status_code == 200
    browser = identity(client, {})
    post(client, "resolve", resolve(), api, 400, "invalid_request")
    post(client, "resolve", resolve("POST"), {}, 403, "origin_denied")
    post(client, "resolve", resolve("GET"), {"Origin": "https://other.invalid"}, 403, "origin_denied")
    assert post(client, "resolve", resolve("POST"), WEB)["session_ref"] == browser["session_ref"]
    post(client, "tooling/in-use", query(browser), {}, 400, "invalid_request")
    assert client.post("/api/auth/login", json=LOGIN, headers=WEB).status_code == 200
    client.cookies.clear()
    decide(client, browser, TOOL, 401, "unauthenticated")
    assert decide(client, who, TOOL) == {"allowed": True, "scope_ref": SCOPE}
    assert store.events[-1]["detail"] == "run_id=r1"


def test_service_binding_and_request_shape():
    client, store = bridge()
    path = ROOT + "resolve"
    for headers in ({}, {KEY: "wrong"}, [*HEADERS.items(), (KEY, HEADERS[KEY])]):
        response = client.post(path, headers=headers, content=b"{")
        assert response.json() == {"error": {"code": "service_denied"}}
    for op in ("resolve", "decide", "tooling/in-use"):
        post(client, op, {"app_id": "other"}, status=403, error="service_denied")
    for data in (resolve("get"), {**resolve(), "user_id": "1"}, [], None):
        post(client, "resolve", data, status=400, error="invalid_request")
    assert client.post(path + "?a=b", headers=HEADERS, json=resolve()).status_code == 400
    assert client.post(path + "/", headers=HEADERS, json=resolve(), follow_redirects=False).status_code == 404
    assert client.post(path, headers=HEADERS, content=b"{}").status_code == 400
    assert not store.sessions
    assert all(e["actor_id"] is None for e in store.events)


def test_internal_identifiers_are_not_written_as_request_ids():
    import logging

    client, store = bridge()
    api = bearer(client)
    token = api["Authorization"].split()[1]
    response = client.post(
        ROOT + "resolve", headers={**api, **HEADERS, "X-Request-ID": token}, json=resolve()
    )
    assert response.status_code == 200
    assert token != store.events[-1]["request_id"] == response.headers["x-request-id"]
    ref = response.json()["session_ref"]
    data = {"app_id": APP, **response.json(), "target": TOOL}
    response = client.post(ROOT + "decide", headers={**HEADERS, "X-Request-ID": ref}, json=data)
    assert response.status_code == 200
    assert ref != store.events[-1]["request_id"] == response.headers["x-request-id"]
    record = logging.LogRecord(
        "uvicorn.access", logging.INFO, "", 0, '%s - "%s %s HTTP/%s" %d',
        ("local", "POST", ROOT + "resolve?unexpected=value", "1.1", 400), None,
    )
    assert not logging.getLogger("uvicorn.access").filter(record)


def test_live_grants_and_disable_recheck_the_same_login():
    client, store = bridge()
    admin = bearer(client)
    catalog = "/api/admin/permissions"

    def codes():
        return [p["code"] for p in client.get(catalog, headers=admin).json()["data"]]

    assert codes() == [EXAMPLE, AGENT]
    roles = "/api/admin/roles"
    grant = roles + "/100/permissions"
    body = {"name": "操作员", "key": "worker", "permissions": [AGENT, EXAMPLE]}
    assert client.post(roles, headers=admin, json=body).status_code == 200
    members = "/api/admin/members"
    worker = {**LOGIN, "username": "worker", "display_name": "操作员", "role_ids": [100]}
    assert client.post(members, headers=admin, json=worker).status_code == 200
    user = bearer(client, "worker")
    who = identity(client, user)

    def replace(values):
        return client.put(grant, headers=admin, json={"permissions": values}).status_code

    removed = store.codes.pop(10)
    assert codes() == [EXAMPLE] and replace([EXAMPLE, AGENT]) == 400
    store.codes[10] = removed
    assert replace([AGENT, AGENT]) == replace([EXAMPLE, "unknown"]) == 400
    assert replace(["system:user:list"]) == replace(["*:*:*"]) == 403
    store.fail_action = "setPermissions"
    assert replace([]) == 500
    store.fail_action = None
    assert decide(client, who, TOOL)["scope_ref"] == SCOPE
    for rights in ([AGENT], [EXAMPLE], [], [AGENT, EXAMPLE]):
        assert replace(rights) == 200
        assert decide(client, who, {"kind": "app"}) == {"allowed": True}
        assert client.get("/api/business/example", headers=user).status_code == (200 if EXAMPLE in rights else 403)
        decide(client, who, {"kind": "agent"}, 200 if AGENT in rights else 403)
        for target in (TOOL, REUSE):
            decide(client, who, target, 200 if len(rights) == 2 else 403)
        post(client, "tooling/in-use", query(who), status=200 if len(rights) == 2 else 403)
    for enabled in (False, True):
        path = members + "/100/status"
        assert client.put(path, json={"enabled": enabled}, headers=admin).status_code == 200
        decide(client, who, REUSE, 401, "unauthenticated")
        post(client, "tooling/in-use", query(who), status=401, error="unauthenticated")


def test_exact_target_and_shared_projection(monkeypatch):
    from app.system import tooling

    client, store = bridge()
    auth = bearer(client)
    who = identity(client, auth)
    for target in (
        {**TOOL, "arguments": {"id": 1}}, {**TOOL, "source": ["tool", *SOURCE]},
        {**TOOL, "initiator": "user"}, {**TOOL, "kind": "other"}, {**TOOL, "extra": True},
        {**REUSE, "origin_run_id": ""}, {**REUSE, "source": SOURCE}, {**REUSE, "scope_ref": "other"},
        {"kind": "agent", "extra": {}}, {"kind": "app", "arguments": {}},
    ):
        decide(client, who, target, 403, "access_denied")
    op = "tooling/in-use"
    data = query(who)
    post(client, op, {**data, "scope_ref": "other"}, status=403, error="access_denied")
    post(client, op, {**data, "run_id": ""}, status=400, error="invalid_request")
    rows = [
        tooling.Tooling(33, "备用", "在用", "备用", "不可见"),
        tooling.Tooling(44, "测试工装", "车间", "在用", "不可见"),
    ]
    monkeypatch.setattr(tooling, "ledger", lambda: rows)
    web = client.get("/api/business/example", headers=auth).json()["data"]["items"]
    assert web[1] == {"id": 44, "title": "测试工装", "description": "车间 · 在用 · 不可见"}
    assert post(client, op, data) == {"items": [{"id": 44, "name": "测试工装"}]}
    assert store.events[-1]["detail"] == "run_id=r1 invocation_id=i1"
    rows.clear()
    assert post(client, op, data) == {"items": []}
    store.fail_action = "agent:tooling/in-use"
    post(client, op, data, status=503, error="access_unavailable")
    assert store.events[-1]["http_status"] == 503
    assert store.events[-1]["actor_id"] == 1
    ref = who["session_ref"]
    post(client, op, {**data, "scope_ref": "bad", "run_id": ref, "invocation_id": ref}, status=403)
    assert store.events[-1]["detail"] is None
    for value in (ref, HEADERS[KEY], auth["Authorization"].split()[1], *store.sessions, "测试工装", "不可见"):
        assert value not in str(store.events)

    def unavailable(key):
        raise RuntimeError("private storage error")

    monkeypatch.setattr(store, "reference", unavailable)
    decide(client, who, TOOL, 503, "access_unavailable")
    post(client, op, data, status=503, error="access_unavailable")
    assert store.events[-1]["actor_id"] is None


@pytest.mark.parametrize("target", [TOOL, REUSE, None], ids=["tool", "reuse", "in-use"])
def test_revoked_login_cannot_acquire_later_grants(monkeypatch, target):
    from app.system import tooling

    client, store = bridge()
    admin = bearer(client)
    role = {"key": "assistant", "name": "助手", "permissions": [AGENT]}
    assert client.post("/api/admin/roles", headers=admin, json=role).status_code == 200
    worker = {**LOGIN, "username": "worker", "display_name": "操作员", "role_ids": [100]}
    assert client.post("/api/admin/members", headers=admin, json=worker).status_code == 200
    first, other = bearer(client, "worker"), bearer(client, "worker")
    original, active = identity(client, first), identity(client, other)
    op = "decide" if target else "tooling/in-use"

    def request(who, rid):
        body = {**who, "target": target} if target else query(who)
        return client.post(ROOT + op, json=body, headers={**HEADERS, "X-Request-ID": rid})

    denied = request(original, "before")
    assert denied.status_code == 403 and denied.json() == {"error": {"code": "access_denied"}}
    read, resume = Event(), Event()
    lookup = store.reference

    def paused_lookup(key):
        record = lookup(key)
        if key["session_ref"] == original["session_ref"] and not read.is_set():
            read.set()
            assert resume.wait(timeout=15)
        return record

    # 读请求失败不能用替身的全库快照覆盖另一事务已提交的退出和授权。
    monkeypatch.setattr(store, "transaction", lambda: nullcontext(store))
    monkeypatch.setattr(store, "reference", paused_lookup)
    reads = []
    monkeypatch.setattr(tooling, "ledger", lambda: reads.append(True) or [])
    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(request, original, "paused")
        try:
            assert read.wait(timeout=15)
            assert client.post("/api/auth/logout", headers=first).status_code == 204
            assert client.get("/api/auth/me", headers=first).status_code == 401
            grant = {"permissions": [AGENT, EXAMPLE]}
            assert client.put("/api/admin/roles/100/permissions", headers=admin, json=grant).status_code == 200
        finally:
            resume.set()
        result = pending.result(timeout=15)
    assert result.status_code == 401 and result.json() == {"error": {"code": "unauthenticated"}}
    assert not reads
    events = [e for e in store.events if e["request_id"] == "paused"]
    assert [(e["action_key"], e["http_status"]) for e in events] == [("agent:" + op, 401)]
    assert request(original, "after").status_code == 401
    assert request(active, "other").status_code == 200
