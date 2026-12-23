from datetime import datetime, timezone

from app.core.errors import AuthenticationError, PermissionDeniedError
from app.system.security import AuthenticatedUser
from tests.conftest import build_test_settings
from app.bootstrap.init_app import create_app
from fastapi.testclient import TestClient


USER = AuthenticatedUser(
    id=7,
    username="admin",
    display_name="系统管理员",
    status=1,
    dept_id=1,
    dept_name="研发中心",
    roles=("admin",),
    permissions=("system:user:list",),
)


class FakeAuthService:
    session_ttl_seconds = 3600

    def login(self, username: str, password: str, client_ip: str | None):
        assert (username, password, client_ip) == ("admin", "password", "testclient")
        return "access-token", USER

    def current_user(self, authorization: str | None) -> AuthenticatedUser:
        if authorization != "Bearer access-token":
            raise AuthenticationError("authentication is required")
        return USER

    def logout(self, authorization: str | None) -> None:
        self.current_user(authorization)

    def require_permission(self, user: AuthenticatedUser, permission: str) -> AuthenticatedUser:
        if permission not in user.permissions:
            raise PermissionDeniedError("permission denied")
        return user


class FakeSystemRepository:
    def list_users(self, **_query):
        timestamp = datetime(2026, 8, 26, tzinfo=timezone.utc)
        return [
            {
                "id": 7,
                "username": "admin",
                "display_name": "系统管理员",
                "email": None,
                "phone": None,
                "status": 1,
                "dept_id": 1,
                "dept_name": "研发中心",
                "roles": ["系统管理员"],
                "role_ids": [1],
                "created_at": timestamp,
                "updated_at": timestamp,
            }
        ], 1


def make_system_client(*, auth_service=None) -> TestClient:
    return TestClient(
        create_app(
            settings=build_test_settings(),
            system_repository=FakeSystemRepository(),
            auth_service=auth_service or FakeAuthService(),
        )
    )


def test_login_and_current_user_use_stable_contract() -> None:
    client = make_system_client()

    login = client.post("/api/auth/login", json={"username": "admin", "password": "password"})

    assert login.status_code == 200
    assert login.json()["access_token"] == "access-token"
    assert login.json()["user"]["permissions"] == ["system:user:list"]

    current = client.get("/api/auth/me", headers={"Authorization": "Bearer access-token"})
    assert current.status_code == 200
    assert current.json()["user"]["username"] == "admin"


def test_authentication_and_permission_failures_have_expected_status() -> None:
    client = make_system_client()

    unauthenticated = client.get("/api/auth/me")
    assert unauthenticated.status_code == 401
    assert unauthenticated.headers["WWW-Authenticate"] == "Bearer"
    assert unauthenticated.json()["error"]["code"] == "unauthenticated"

    forbidden = client.get("/api/system/roles", headers={"Authorization": "Bearer access-token"})
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["code"] == "permission_denied"


def test_system_user_list_is_protected_and_paged() -> None:
    client = make_system_client()

    response = client.get(
        "/api/system/users",
        params={"page": 1, "page_size": 20},
        headers={"Authorization": "Bearer access-token"},
    )

    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["role_ids"] == [1]


def test_login_validation_rejects_short_password() -> None:
    client = make_system_client()
    response = client.post("/api/auth/login", json={"username": "admin", "password": "short"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
