from datetime import datetime, timedelta, timezone

import pytest

from app.core.errors import AuthenticationError, InvalidCredentialsError, PermissionDeniedError
from app.system.security import hash_password, verify_password
from app.system.service import AuthService


class FakeSystemRepository:
    def __init__(self) -> None:
        self.user = {
            "id": 1,
            "username": "operator",
            "display_name": "系统管理员",
            "password_hash": hash_password("correct-password"),
            "status": 1,
            "dept_id": None,
            "dept_name": None,
        }
        self.sessions: dict[str, dict] = {}

    def find_login_user(self, username: str):
        return self.user if username == self.user["username"] else None

    def find_user_permissions(self, _user_id: int):
        return {"roles": ["admin"], "permissions": ["system:user:list"]}

    def find_user_password(self, user_id: int):
        return self.user["password_hash"] if user_id == self.user["id"] else None

    def reset_user_password(self, user_id: int, *, password_hash: str, actor_id: str):
        if user_id != self.user["id"]:
            return False
        self.user["password_hash"] = password_hash
        return True

    def create_session(self, *, user_id, token_hash, expires_at, client_ip):
        self.sessions[token_hash] = {
            "id": user_id,
            "username": self.user["username"],
            "display_name": self.user["display_name"],
            "status": self.user["status"],
            "dept_id": None,
            "dept_name": None,
            "expires_at": expires_at,
            "client_ip": client_ip,
        }

    def find_session(self, token_hash: str):
        session = self.sessions.get(token_hash)
        if session and session["expires_at"] > datetime.now(timezone.utc):
            return session
        return None

    def revoke_session(self, token_hash: str):
        self.sessions.pop(token_hash, None)


def test_password_hash_is_scrypt_and_does_not_verify_wrong_password() -> None:
    encoded = hash_password("correct-password")
    assert encoded.startswith("scrypt$")
    assert verify_password("correct-password", encoded)
    assert not verify_password("wrong-password", encoded)
    assert not verify_password("correct-password", "invalid")


def test_auth_service_issues_and_revokes_memory_of_session() -> None:
    repository = FakeSystemRepository()
    service = AuthService(repository)

    token, user = service.login("operator", "correct-password", "127.0.0.1")
    assert token
    assert user.username == "operator"
    assert service.current_user(f"Bearer {token}").id == 1

    service.logout(f"Bearer {token}")
    with pytest.raises(AuthenticationError):
        service.current_user(f"Bearer {token}")


def test_auth_service_rejects_wrong_credentials_and_permissions() -> None:
    service = AuthService(FakeSystemRepository())

    # 契约：用户名或密码错误返回 401 invalid_credentials，而不是 unauthenticated。
    with pytest.raises(InvalidCredentialsError):
        service.login("operator", "wrong-password", None)

    _token, user = service.login("operator", "correct-password", None)
    with pytest.raises(PermissionDeniedError):
        service.require_permission(user, "system:role:list")

    with pytest.raises(AuthenticationError):
        service.current_user("Bearer unknown-token")


def test_expired_session_is_not_accepted() -> None:
    repository = FakeSystemRepository()
    service = AuthService(repository)
    token, _user = service.login("operator", "correct-password", None)
    repository.sessions[next(iter(repository.sessions))]["expires_at"] = datetime.now(
        timezone.utc
    ) - timedelta(seconds=1)

    with pytest.raises(AuthenticationError):
        service.current_user(f"Bearer {token}")


def test_change_password_updates_hash_and_rejects_wrong_old_password() -> None:
    repository = FakeSystemRepository()
    service = AuthService(repository)
    token, user = service.login("operator", "correct-password", None)

    with pytest.raises(InvalidCredentialsError):
        service.change_password(user, "wrong-password", "next-password")

    service.change_password(user, "correct-password", "next-password")
    assert repository.user["password_hash"].startswith("scrypt$")
    assert not verify_password("correct-password", repository.user["password_hash"])
    assert verify_password("next-password", repository.user["password_hash"])
