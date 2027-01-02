"""芯境首跳只使用临时测试签名和可控时钟。"""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from copy import deepcopy
from datetime import timedelta
from threading import RLock
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from app.core.errors import ResourceAlreadyExistsError
from tests.conftest import build_test_settings
from tests.integration.test_auth_api import LOGIN, WEB, bearer, make_auth_client
from tests.system_store import START, Store


ENTRY = "/api/xinjing/entry"
ADMIN = "/api/admin/xinjing/identities"
SUB = "test-subject-1234"
NEW = {"display_name": "韩梅", "role_ids": [4]}


class IdentityStore(Store):
    def __init__(self):
        super().__init__()
        self.identities = {}
        self.tickets = {}
        self.lock = RLock()
        self.roles[4] = {"id": 4, "role_key": "reader", "role_name": "查看"}
        self.links["roles"][4] = [9]

    @contextmanager
    def transaction(self):
        with self.lock, super().transaction():
            old = deepcopy((self.identities, self.tickets))
            try:
                yield self
            except Exception:
                self.identities, self.tickets = old
                raise

    def consume_ticket(self, scope, jti, expires_at, now):
        prefix = (scope["application"], scope["environment"], scope["issuer"])
        expired = sorted((exp, k) for k, exp in self.tickets.items() if k[:3] == prefix and exp <= now)
        for _, key in expired[:128]:
            del self.tickets[key]
        key = (*prefix, jti)
        if key in self.tickets:
            return False
        self.tickets[key] = expires_at
        return True

    def identity(self, scope, *, subject=None, pending_id=None):
        return next(
            (
                r
                for r in self.identities.values()
                if scope.items() <= r.items() and (r["subject"] == subject or r["id"] == pending_id)
            ),
            None,
        )

    def register_identity(self, scope, subject):
        if self.identity(scope, subject=subject):
            return False
        key = len(self.identities) + 100
        self.identities[key] = dict(scope, id=key, subject=subject, first_seen_at=self.now, member_id=None)
        return True

    def bind_identity(self, key, target):
        if self.identities[key]["member_id"] or any(
            r["member_id"] == target for r in self.identities.values()
        ):
            raise ResourceAlreadyExistsError("duplicate")
        self.identities[key]["member_id"] = target

    def pending(self, scope, offset, size):
        rows = [r for r in self.identities.values() if not r["member_id"] and scope.items() <= r.items()]
        return rows[offset : offset + size], len(rows)

    def sources(self, scope, ids, marker):
        linked = {
            r["member_id"]: r["subject"] for r in self.identities.values() if scope.items() <= r.items()
        }
        return [
            dict(member_id=i, subject=linked.get(i), external_only=u["password_hash"] == marker)
            for i, u in self.users.items()
            if i in ids
        ]

    def base_role(self, key):
        return next((i for i, r in self.roles.items() if r["role_key"] == key), None)


@pytest.fixture(scope="module")
def signer(tmp_path_factory):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = tmp_path_factory.mktemp("xj") / "public.pem"
    pem.write_bytes(
        key.public_key().public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
        )
    )

    def sign(headers=None, **overrides):
        now = int(START.timestamp())
        claims = dict(
            iss="xinjing",
            sub=SUB,
            jti=uuid4().hex,
            iat=now,
            exp=now + 60,
            aud="test-site",
            resource_code="tooling",
        )
        return jwt.encode(
            {**claims, **overrides},
            key,
            algorithm="RS256",
            headers={"kid": "test", "typ": "xj-app+jwt", **(headers or {})},
        )

    return sign, str(pem)


def site(signer, store=None, *, env="local", base="", bridge=False, **updates):
    settings = build_test_settings(
        bridge_app_id="tools-agent" if bridge else "", bridge_token="test-only-service"
    )
    settings.app.env = env
    settings.auth.cookie_path = base + "/api"
    settings = settings.model_copy(
        update={
            "auth_login_mode": "xinjing",
            "xj_entry_enabled": True,
            "xj_public_key_file": signer[1],
            "xj_audience": "test-site",
            "xj_resource_code": "tooling",
            "xj_kid": "test",
            "xj_first_visit": "pending",
            "xj_local_member_ids": "",
            **updates,
        }
    )
    return make_auth_client(store or IdentityStore(), settings)


def visit(client, token, result, *, headers=None, base="", params=None):
    response = client.get(
        ENTRY,
        params=params if params is not None else {"xj_token": token},
        headers=headers,
        follow_redirects=False,
    )
    assert response.status_code == 303
    landing = "app" if result == "entered" else "login"
    assert response.headers["location"] == f"{base}/{landing}#xj-{result}"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["referrer-policy"] == "no-referrer"
    assert ("set-cookie" in response.headers) == (result == "entered")
    assert not response.content
    return response


def test_once_only_even_across_clients_and_failed_admission(signer):
    store = IdentityStore()
    client = site(signer, store, base="/tools", xj_first_visit="base_role", xj_base_role_key="reader")
    other = site(signer, store, base="/tools")
    jti = "界" * 170 + "ab"
    token = signer[0](jti=jti)
    visit(client, token, "entered", base="/tools")
    original = deepcopy(store.sessions)
    visit(client, token, "error", base="/tools")
    visit(other, signer[0](jti=jti, sub="another"), "error", base="/tools")
    assert store.sessions == original and len(store.identities) == 1
    assert store.events[-1]["detail"] == "error" and store.events[-1]["target_id"] is None
    assert list(store.tickets.values()) == [START + timedelta(seconds=60)]

    store.fail_action = "xinjingCreate"
    failed = signer[0](sub="failed")
    visit(client, failed, "error", base="/tools")
    store.fail_action = None
    visit(client, failed, "error", base="/tools")
    assert len(store.identities) == 1 and store.sessions == original


def test_ticket_expiry_cleanup_is_scoped_and_bounded(signer):
    store = IdentityStore()
    client = site(signer, store)
    visit(client, signer[0](jti="first"), "pending")
    prefix = next(iter(store.tickets))[:3]
    for i in range(129):
        store.tickets[(*prefix, str(i))] = store.now
    other = (prefix[0], "test", "xinjing", "other")
    store.tickets[other] = START
    visit(client, signer[0](jti="second"), "pending")
    assert len(store.tickets) == 4 and other in store.tickets
    visit(client, signer[0](jti="first"), "error")
    assert store.tickets[(*prefix, "first")] == START + timedelta(seconds=60)
    assert len(store.tickets) == 3 and other in store.tickets


@pytest.mark.parametrize("base", ["", "/tools"])
def test_pending_link_and_restore(signer, base):
    store = IdentityStore()
    client = site(signer, store, base=base)
    sign = signer[0]
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda i: visit(client, sign(jti=str(i)), "pending", base=base), range(2)))
    assert len(store.identities) == 1 and len(store.users) == 1 and not store.sessions
    admin = site(signer, store)
    headers = bearer(admin)
    pending = admin.get(ADMIN, headers=headers).json()
    assert pending["total"] == 1
    assert pending["rows"] == [
        {"id": 100, "subject_hint": "****1234", "first_seen_at": "2026-01-01T00:00:00Z"}
    ]
    body = {"pending_id": 100, "expected_sub": SUB, **NEW}
    assert admin.post(ADMIN, headers=headers, json={**body, "pending_id": 999}).status_code == 409
    assert store.events[-1]["target_id"] is None
    for bad in ({**body, "expected_sub": "other-1234"}, {"sub": SUB, **NEW}):
        assert admin.post(ADMIN, headers=headers, json=bad).status_code == 409
        event = store.events[-1]
        assert event["http_status"] == 409 and event["actor_id"] == 1 and event["detail"] is None
        if "pending_id" in bad:
            assert event["target_id"] == 100
            assert "other-1234" not in str(event) and SUB not in str(event)
    assert len(store.users) == 1 and store.identities[100]["member_id"] is None
    store.fail_action = "linkXinjingIdentity"
    assert admin.post(ADMIN, headers=headers, json=body).status_code == 500
    assert len(store.users) == 1 and store.identities[100]["member_id"] is None
    store.fail_action = None
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: admin.post(ADMIN, headers=headers, json=body), range(2)))
    assert sorted(r.status_code for r in results) == [200, 409]
    member = next(r for r in results if r.status_code == 200).json()["data"]
    assert member["username"].startswith("xj-") and len(member["username"]) <= 30
    assert admin.get(ADMIN, headers=headers).json()["rows"] == []
    assert admin.get(ADMIN, headers=headers, params={"member_ids": [999]}).json()["rows"] == []
    response = visit(client, sign(jti="again"), "entered", base=base)
    assert (
        "HttpOnly" in response.headers["set-cookie"] and f"Path={base}/api" in response.headers["set-cookie"]
    )
    if base:
        return
    store.now += timedelta(minutes=2)
    me = client.get("/api/auth/me").json()
    assert me["user"]["id"] == member["id"] and me["expires_in"] == 259080
    assert admin.post("/api/auth/login", json={**LOGIN, "username": member["username"]}).status_code == 401
    assert (
        client.put(
            "/api/auth/password",
            headers=WEB,
            json={"old_password": "password", "new_password": "new-password"},
        ).status_code
        == 401
    )
    store.links["members"][member["id"]] = []
    visit(client, sign(iat=int(store.now.timestamp()), exp=int(store.now.timestamp()) + 1), "entered")
    assert client.get("/api/auth/me").json()["user"]["permissions"] == []
    store.status(member["id"], False, 1)
    visit(client, sign(exp=int(store.now.timestamp()) + 10), "disabled")
    store.status(member["id"], True, 1)
    assert client.get("/api/auth/me").status_code == 401
    assert SUB not in str(store.events)


def test_link_existing_and_sources(signer):
    store = IdentityStore()
    client = site(signer, store)
    headers = bearer(client)
    create = {**NEW, "password": "password", "username": "xj-reserved"}
    assert client.post("/api/admin/members", json=create, headers=headers).status_code == 400
    for name in ("member1", "member2"):
        response = client.post("/api/admin/members", json={**create, "username": name}, headers=headers)
        assert response.status_code == 200
    original = deepcopy(store.users)
    visit(client, signer[0](), "pending")
    body = {"pending_id": 100, "expected_sub": SUB, "member_id": 101}
    for bad in (
        {"pending_id": 100},
        {**body, "sub": SUB},
        {**body, "password": "password"},
        {"pending_id": 100, "sub": SUB, "member_id": 101},
        {"expected_sub": SUB, "sub": SUB, **NEW},
        {**body, "display_name": "韩梅"},
        {**body, "role_ids": [4]},
        {**body, "expected_sub": None},
        {"sub": SUB, **NEW, "role_ids": []},
    ):
        assert client.post(ADMIN, json=bad, headers=headers).status_code == 400
    assert client.post(ADMIN, json=body, headers=bearer(client, "member2")).status_code == 403
    assert client.get(ADMIN, headers=bearer(client, "member1")).status_code == 403
    assert client.post(ADMIN, json={**body, "member_id": 1}, headers=headers).status_code == 403
    assert client.post(ADMIN, json=body, headers=headers).json()["data"]["id"] == 101
    assert store.users == original and store.links["members"][101] == [4]
    assert client.post(ADMIN, headers=headers, json={"sub": "other", "member_id": 101}).status_code == 409
    assert len(store.identities) == 1
    assert client.post(ADMIN, headers=headers, json={"sub": "tiny", **NEW}).status_code == 200
    for bad in ([1, 1], [0], list(range(1, 102))):
        assert client.get(ADMIN, headers=headers, params={"member_ids": bad}).status_code == 400
    rows = client.get(ADMIN, headers=headers, params={"member_ids": [100, 101, 102, 999]}).json()["rows"]
    assert rows == [
        {"member_id": 100, "source": "local"},
        {"member_id": 101, "source": "both", "subject_hint": "****1234"},
        {"member_id": 102, "source": "xinjing", "subject_hint": "****"},
    ]
    visit(client, signer[0](), "entered")
    assert client.get("/api/auth/me").json()["user"]["id"] == 101
    assert client.post(ADMIN, json=body).status_code == 403
    assert client.get(ADMIN).status_code == 403


@pytest.mark.parametrize("prelink", [False, True])
def test_rejected_link_audits_only_persisted_identity(signer, prelink):
    store = IdentityStore()
    client = site(signer, store)
    headers = bearer(client)
    local = {**NEW, "username": "local-member", "password": "password"}
    assert client.post("/api/admin/members", json=local, headers=headers).json()["data"]["id"] == 100
    if prelink:
        source = {"sub": SUB}
    else:
        visit(client, signer[0](), "pending")
        source = {"pending_id": 100, "expected_sub": SUB}
    original = deepcopy((store.identities, store.users, store.links))
    targets = []
    for destination, failure, code in (
        ({"member_id": 987}, None, 409),
        (NEW, "linkXinjingIdentity", 500),
        (NEW, "createMember", 500),
    ):
        store.fail_action = failure
        before = len(store.events)
        response = client.post(ADMIN, headers=headers, json={**source, **destination})
        assert response.status_code == code
        assert (store.identities, store.users, store.links) == original
        (event,) = store.events[before:]
        assert event["http_status"] == code and event["actor_id"] == 1
        assert event["request_id"] == response.headers["x-request-id"]
        targets.append(event["target_id"])
        assert event["detail"] is None and SUB not in str(event)
    assert targets == [None if prelink else 100] * 3
    store.fail_action = None
    assert client.post(ADMIN, headers=headers, json={**source, **NEW}).json()["data"]["id"] == 101
    assert [(e["action_key"], e["target_id"]) for e in store.events[-2:]] == [
        ("linkXinjingIdentity", 101), ("createMember", 101),
    ]


def test_occupied_and_repeated_link_keep_pending_audit_target(signer):
    store = IdentityStore()
    client = site(signer, store)
    headers = bearer(client)
    for name in ("first", "chosen"):
        body = {**NEW, "username": name, "password": "password"}
        assert client.post("/api/admin/members", json=body, headers=headers).status_code == 200
    visit(client, signer[0](), "pending")
    body = {"pending_id": 100, "expected_sub": SUB, "member_id": 101}
    store.fail_action = "linkXinjingIdentity"
    assert client.post(ADMIN, headers=headers, json=body).status_code == 500
    assert store.events[-1]["target_id"] == 100 and store.identities[100]["member_id"] is None
    store.fail_action = None
    assert client.post(ADMIN, headers=headers, json=body).status_code == 200
    assert store.events[-1]["target_id"] == 101 and store.events[-1]["detail"] == "identity=100"
    assert client.post(ADMIN, headers=headers, json=body).status_code == 409
    assert store.events[-1]["target_id"] == 100
    visit(client, signer[0](sub="second"), "pending")
    visit(client, signer[0](sub="third"), "pending")
    occupied = {"pending_id": 102, "expected_sub": "third", "member_id": 101}
    assert client.post(ADMIN, headers=headers, json=occupied).status_code == 409
    assert store.events[-1]["target_id"] == 102 and store.identities[102]["member_id"] is None
    assert store.identities[100]["member_id"] == 101 and SUB not in str(store.events)


@pytest.mark.parametrize("prelink", [False, True])
def test_subject_storage_boundary(signer, prelink):
    store = IdentityStore()
    client = site(signer, store)
    headers = bearer(client)
    boundary = "界" * 340 + "a  b"
    assert len(boundary.encode("utf-8")) == 1024
    original = deepcopy((store.identities, store.users, store.links, store.sessions))
    for invalid in (boundary + "a", "x" * 4001, " " + SUB, SUB + " ", SUB + "\n", "\u3000" + SUB, "a\x00b", ""):
        if prelink:
            response = client.post(ADMIN, headers=headers, json={"sub": invalid, **NEW})
            assert response.status_code == 400
        else:
            ticket = signer[0](sub=invalid)
            assert len(ticket) < 8192
            visit(client, ticket, "error")
        assert (store.identities, store.users, store.links, store.sessions) == original
    if prelink:
        assert client.post(ADMIN, headers=headers, json={"sub": boundary, **NEW}).status_code == 200
    else:
        visit(client, signer[0](sub=boundary), "pending")
        for wrong in (" " + boundary, boundary + " ", boundary + "a"):
            body = {"pending_id": 100, "expected_sub": wrong, **NEW}
            assert client.post(ADMIN, headers=headers, json=body).status_code == 409
            assert store.events[-1]["target_id"] == 100 and store.identities[100]["member_id"] is None
        body = {"pending_id": 100, "expected_sub": boundary, **NEW}
        assert client.post(ADMIN, headers=headers, json=body).status_code == 200
    assert store.identities[100]["subject"] == boundary and boundary not in str(store.events)
    visit(client, signer[0](sub=boundary), "entered")


def test_switch_isolation_and_original_agent_login(signer, monkeypatch):
    from tests.integration.test_agent_access import decide, identity

    store = IdentityStore()
    store.links["roles"][4].append(10)
    client = site(signer, store, bridge=True)
    other = site(signer, store, bridge=True)
    admin = bearer(other)
    client.post("/api/auth/login", headers=WEB, json=LOGIN)
    old = identity(client, {})
    visit(client, signer[0](), "pending")
    visit(client, "invalid", "error")
    assert client.get("/api/auth/me").json()["user"]["id"] == 1
    assert (
        other.post(ADMIN, headers=admin, json={"pending_id": 100, "expected_sub": SUB, **NEW}).status_code
        == 200
    )
    store.status(100, False, 1)
    visit(client, signer[0](), "disabled")
    store.status(100, True, 1)
    with monkeypatch.context() as patch:
        patch.setattr(store, "revoke", lambda key, now: False)
        visit(client, signer[0](), "error")
    assert identity(client, {}) == old
    assert other.get("/api/auth/me", headers=admin).status_code == 200
    visit(client, signer[0](), "entered")
    current = identity(client, {})
    assert current["user_id"] == "100" and current["session_ref"] != old["session_ref"]
    decide(other, old, {"kind": "app"}, 401, "unauthenticated")
    decide(other, current, {"kind": "app"})
    assert other.get("/api/auth/me", headers=admin).status_code == 200
    store.fail_action = "xinjingEntry"
    visit(client, signer[0](), "error")
    assert client.get("/api/auth/me").status_code == 401
    assert len(store.sessions) == 1 and other.get("/api/auth/me", headers=admin).status_code == 200
    assert len([e for e in store.events if e["action_key"] == "logout"]) == 2


@pytest.mark.parametrize("existing", [False, True], ids=["new", "pending"])
@pytest.mark.parametrize(
    ("role", "fail_action", "result"),
    [
        ("missing", None, "denied"),
        ("reader", "xinjingCreate", "error"),
        ("reader", "createMember", "error"),
        ("reader", None, "entered"),
    ],
)
def test_base_role_audit_target_survives_only_committed_writes(signer, existing, role, fail_action, result):
    store = IdentityStore()
    pending = site(signer, store)
    # 让身份号 101 与即将创建的成员号 100 不同。
    visit(pending, signer[0](sub="unrelated"), "pending")
    if existing:
        visit(pending, signer[0](), "pending")
        assert store.events[-1]["target_id"] == 101
    original = deepcopy((store.identities, store.users, store.links, store.sessions))
    before = len(store.events)
    store.fail_action = fail_action
    client = site(signer, store, xj_first_visit="base_role", xj_base_role_key=role)
    ticket = signer[0](jti="private-visit-id")
    response = visit(client, ticket, result)
    events = store.events[before:]
    assert {e["request_id"] for e in events} == {response.headers["x-request-id"]}
    assert all(value not in str(events) for value in (SUB, ticket, "private-visit-id", "sensitive diagnostic"))
    if result == "entered":
        assert store.identities[101]["member_id"] == 100
        assert [(e["action_key"], e["target_id"]) for e in events[-3:]] == [
            ("xinjingCreate", 100), ("createMember", 100), ("xinjingEntry", 100),
        ]
        assert all(e["http_status"] == 200 for e in events)
    else:
        assert (store.identities, store.users, store.links, store.sessions) == original
        (event,) = events
        assert event["action_key"] == "xinjingEntry" and event["http_status"] == 403
        assert event["detail"] == result and event["actor_id"] is None
        assert event["target_id"] == (101 if existing else None)


def test_malformed_single_prior_cookie_does_not_block_fresh_entry(signer):
    client = site(signer, xj_first_visit="prelinked")
    assert client.post(ADMIN, headers=bearer(client), json={"sub": SUB, **NEW}).status_code == 200
    name = client.app.state.app_state.settings.cookie_name
    visit(client, signer[0](), "entered", headers={"Cookie": f"{name}=bad!token"})
    assert client.get("/api/auth/me").json()["user"]["id"] == 100


def test_strategy_only_affects_unlinked_and_never_grants_management(signer):
    store = IdentityStore()
    client = site(signer, store, xj_first_visit="prelinked")
    headers = bearer(client)
    visit(client, signer[0](), "denied")
    assert not store.identities
    assert client.post(ADMIN, headers=headers, json={"sub": SUB, **NEW}).status_code == 200
    visit(client, signer[0](), "entered")
    store.links["members"][100] = []
    for key in ("admin", "member-manager", "role-manager", "unknown", "reader"):
        base = site(signer, store, xj_first_visit="base_role", xj_base_role_key=key)
        assert base.post("/api/auth/login", headers=WEB, json=LOGIN).status_code == 200
        store.links["roles"][4] = [2]
        visit(base, signer[0](sub="another"), "denied")
        assert base.get("/api/auth/me").json()["user"]["id"] == 1
        assert len(store.identities) == 1 and len(store.users) == 2
    store.links["roles"][4] = [1]
    visit(base, signer[0](sub="another"), "denied")
    store.links["roles"][4] = [9]
    visit(base, signer[0](sub="another"), "entered")
    assert base.get("/api/auth/me").json()["user"]["roles"] == ["reader"]
    visit(base, signer[0](), "entered")
    assert base.get("/api/auth/me").json()["user"]["roles"] == []
    assert len(store.users) == 3


@pytest.mark.parametrize("env", ["local", "test", "production"])
def test_disconnected_and_explicit_local_allowlist(signer, env):
    settings = build_test_settings()
    settings.app.env = env
    plain = make_auth_client(settings=settings)
    assert plain.get(ENTRY).status_code == plain.get(ADMIN).status_code == 404
    assert "xinjing" not in str(plain.app.openapi()).lower()
    bearer(plain)
    for ids in ("", "1"):
        client = site(signer, env=env, xj_entry_enabled=False, xj_local_member_ids=ids)
        visit(client, signer[0](), "error")
        code = 200 if env == "local" or ids else 401
        assert client.post("/api/auth/login", json=LOGIN).status_code == code
        assert client.post("/api/auth/login", headers=WEB, json=LOGIN).status_code == code


def test_navigation_and_verification_are_closed_and_redacted(signer, capsys):
    import logging

    store = IdentityStore()
    client = site(signer, store)
    sign = signer[0]
    token = sign()
    now = int(START.timestamp())
    for patch in (
        {"iss": "wrong"},
        {"aud": "different-env"},
        {"aud": ["test-site"]},
        {"resource_code": "wrong"},
        {"sub": " "},
        {"jti": ""},
        {"jti": " leading"},
        {"jti": "trailing "},
        {"jti": "a\x00b"},
        {"jti": "界" * 171},
        {"iat": now + 1},
        {"iat": str(now)},
        {"exp": now},
        {"exp": None},
        {"nbf": now + 1},
        {"exp": True},
        {"headers": {"typ": "JWT"}},
        {"headers": {"kid": "other"}},
        {"headers": {"crit": ["test"]}},
        {"headers": {"zip": "DEF"}},
    ):
        visit(client, sign(**patch), "error")
    head, claims, sig = token.split(".")
    visit(client, ".".join([head, claims, ("a" if sig[0] != "a" else "b") + sig[1:]]), "error")
    for params in ({}, {"xj_token": ""}, {"xj_token": [token, token]}, {"xj_token": "a" * 8193}):
        visit(client, None, "error", params=params)
    cookie = client.app.state.app_state.settings.cookie_name
    for headers in (
        {"authorization": "Bearer test"},
        {"Cookie": f"{cookie}=1; {cookie}=2"},
        {"Purpose": "prefetch"},
        {"Sec-Purpose": "prefetch;prerender"},
        {"Sec-Fetch-Mode": "cors"},
        {"Sec-Fetch-Dest": "image"},
    ):
        visit(client, token, "error", headers=headers)
    assert not store.identities and not store.sessions
    assert client.post(ENTRY, follow_redirects=False).status_code == 405
    assert (
        client.get(ENTRY + "/", params={"xj_token": token}, follow_redirects=False).headers["location"]
        == "/login#xj-error"
    )
    visit(client, token, "pending", params={"xj_token": token, "user": "admin", "dept": "other"})
    assert store.identities[100]["subject"] == SUB
    logger = logging.getLogger("uvicorn.access")
    logger.info("%s %s %s %s %s", "test", "GET", ENTRY + "?xj_token=" + token, "HTTP", "303")
    audit = str(store.events) + client.get("/metrics").text + "".join(capsys.readouterr())
    assert token not in audit and SUB not in audit and "xj_token=" not in audit


def test_ticket_character_limit_with_cookie(signer):
    client = site(signer)
    client.post("/api/auth/login", headers=WEB, json=LOGIN)
    # 改变非身份字段的长度以覆盖无填充 base64url 的不同尾数组合。
    for length, status in ((8192, "pending"), (8193, "error")):
        for extra in ("a", "ab", "abc"):

            def padded(count):
                return signer[0](headers={"extra": extra}, pad="a" * count)

            estimate = (length - len(padded(0))) * 3 // 4
            tokens = [padded(estimate + delta) for delta in (-1, 0, 1)]
            if any(len(t) == length for t in tokens):
                break
        token = next(t for t in tokens if len(t) == length)
        visit(client, token, status, headers={"Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"})
        assert client.get("/api/auth/me").json()["user"]["id"] == 1


def test_entry_requires_a_valid_public_key(signer, tmp_path):
    bad_key = tmp_path / "invalid.pem"
    bad_key.write_text("invalid", encoding="ascii")
    with pytest.raises(ValueError, match="RSA public key"):
        site(signer, xj_public_key_file=str(bad_key))
