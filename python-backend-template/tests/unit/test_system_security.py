from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from datetime import timedelta
from threading import Barrier, Lock

import pytest

from app.core.errors import AuthenticationError, InvalidCredentialsError, PermissionDeniedError
from app.system.security import hash_password, verify_password
from app.system.service import Access, AccountLocked, AuthService
from tests.conftest import build_test_settings
from tests.system_store import START, Store


def test_password_hash_is_scrypt_and_does_not_verify_wrong_password() -> None:
    encoded = hash_password("correct-password")
    assert encoded.startswith("scrypt$")
    assert verify_password("correct-password", encoded)
    assert not verify_password("wrong-password", encoded)
    assert not verify_password("correct-password", "invalid")


def setup_login():
    store = Store()
    service = AuthService(store, build_test_settings(), lambda: store.now)
    access = Access("request", "login")
    token, user, ttl = service.login(access, "admin", "password")
    assert token and user.username == "admin" and ttl == 259200
    return service, access, store


def test_absolute_expiry_and_independent_revocation():
    service, access, store = setup_login()
    second = Access("two", "login", browser=True)
    service.login(second, "admin", "password")
    service.logout(access)
    with pytest.raises(AuthenticationError):
        service.me(access)
    for seconds in (3600, 1200, 1):
        store.now = START + timedelta(seconds=259200 - seconds)
        assert service.me(second)[1] == seconds
    for seconds in (0.99, 0, -1):
        store.now = START + timedelta(seconds=259200 - seconds)
        with pytest.raises(AuthenticationError):
            service.me(second)


@pytest.mark.parametrize("field", ["application", "environment", "channel", "session_version"])
def test_session_binding_cannot_be_reused_or_revoked_across_scope(field):
    service, access, store = setup_login()
    row = next(iter(store.sessions.values()))
    row[field] = "other"
    with pytest.raises(AuthenticationError):
        service.me(access)
    service.logout(access)
    assert store.sessions


def test_permissions_use_exact_codes_and_current_roles():
    service, access, store = setup_login()
    store.codes[1] = "business:*"
    with pytest.raises(PermissionDeniedError):
        with service.authorized(access, "business:example:query"):
            pytest.fail()
    with pytest.raises(AuthenticationError):
        service.me(Access("other", "me", token="unknown"))


def test_concurrent_password_write_cannot_overwrite_winner(monkeypatch):
    service, access, store = setup_login()
    update = store.change_password
    ready, lock = Barrier(2, timeout=15), Lock()

    def competing_write(user_id, version, old, new):
        ready.wait()
        with lock:
            return update(user_id, version, old, new)

    # 两次事务共享唯一一行，失败的条件更新不能回滚另一次已经提交的值。
    monkeypatch.setattr(store, "transaction", lambda: nullcontext(store))
    monkeypatch.setattr(store, "change_password", competing_write)

    def change(new):
        try:
            service.change_password(Access("request", "changePassword", token=access.token), "password", new)
            return new
        except InvalidCredentialsError:
            return None

    with ThreadPoolExecutor(max_workers=2) as pool:
        winners = list(filter(None, pool.map(change, ["first-winner", "next-password"])))
    assert len(winners) == 1
    assert not verify_password("password", store.password(1))
    assert verify_password(winners[0], store.password(1))
    assert [e["http_status"] for e in store.events if e["action_key"] == "changePassword"] == [204]


def test_locked_account_expires_without_changing_credentials():
    service, access, store = setup_login()
    for _ in range(5):
        with pytest.raises(InvalidCredentialsError):
            service.login(access, "admin", "wrong-password")
    with pytest.raises(AccountLocked):
        service.login(access, "admin", "password")
    store.now += timedelta(minutes=10)
    service.login(access, "admin", "password")
    assert store.users[1]["failed_attempts"] == 0


def test_version_changed_between_password_and_issue(monkeypatch):
    service, access, store = setup_login()
    lookup = store.login_user

    def race(username):
        result = lookup(username)
        store.users[1]["session_version"] += 1
        return result

    monkeypatch.setattr(store, "login_user", race)
    with pytest.raises(InvalidCredentialsError):
        service.login(access, "admin", "password")
    assert len(store.sessions) == 1


def test_slow_audit_reduces_remaining_and_rolls_back_expired_issue(monkeypatch):
    service, access, store = setup_login()

    def delay(event):
        store.now += timedelta(seconds=5)

    monkeypatch.setattr(store, "audit", delay)
    assert service.login(access, "admin", "password")[2] == 259195
    service.duration = timedelta(seconds=5)
    with pytest.raises(AuthenticationError):
        service.login(access, "admin", "password")
    assert len(store.sessions) == 2
