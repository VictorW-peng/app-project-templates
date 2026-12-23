from fastapi.testclient import TestClient

from app.bootstrap.init_app import create_app
from app.core.errors import AuthenticationError, InvalidCredentialsError
from app.system.security import AuthenticatedUser
from tests.conftest import build_test_settings


USER = AuthenticatedUser(
    id=7,
    username="admin",
    display_name="系统管理员",
    status=1,
    dept_id=None,
    dept_name=None,
    roles=("admin",),
    permissions=("*:*:*",),
)


class FakeAuthService:
    session_ttl_seconds = 3600

    def __init__(self) -> None:
        self.revoked: list[str | None] = []
        self.changed: list[tuple[int, str, str]] = []

    def login(self, username: str, password: str, client_ip: str | None):
        if (username, password) != ("admin", "password"):
            raise InvalidCredentialsError("username or password is incorrect")
        return "access-token", USER

    def current_user(self, authorization: str | None) -> AuthenticatedUser:
        if authorization != "Bearer access-token":
            raise AuthenticationError("authentication is required")
        return USER

    def logout(self, authorization: str | None) -> None:
        self.current_user(authorization)
        self.revoked.append(authorization)

    def change_password(self, user: AuthenticatedUser, old_password: str, new_password: str) -> None:
        if old_password != "correct-password":
            raise InvalidCredentialsError("old password is incorrect")
        self.changed.append((user.id, old_password, new_password))


def make_auth_client(auth_service: FakeAuthService | None = None) -> TestClient:
    return TestClient(
        create_app(
            settings=build_test_settings(),
            auth_service=auth_service or FakeAuthService(),
        )
    )


def test_captcha_reports_not_required() -> None:
    response = make_auth_client().get("/api/auth/captcha")

    assert response.status_code == 200
    assert response.json() == {"captcha_required": False}


def test_login_returns_contract_shape() -> None:
    response = make_auth_client().post(
        "/api/auth/login", json={"username": "admin", "password": "password"}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["access_token"] == "access-token"
    assert body["token_type"] == "Bearer"
    assert body["expires_in"] == 3600
    assert body["captcha_required"] is False
    assert body["user"]["id"] == 7
    assert body["user"]["roles"] == ["admin"]
    assert body["user"]["permissions"] == ["*:*:*"]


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

    current = client.get("/api/auth/me", headers={"Authorization": "Bearer access-token"})
    assert current.status_code == 200
    assert current.json()["user"]["username"] == "admin"


def test_logout_returns_204_and_revokes_token() -> None:
    service = FakeAuthService()
    response = make_auth_client(service).post(
        "/api/auth/logout", headers={"Authorization": "Bearer access-token"}
    )

    assert response.status_code == 204
    assert service.revoked == ["Bearer access-token"]


def test_change_password_verifies_old_password() -> None:
    service = FakeAuthService()
    client = make_auth_client(service)

    wrong = client.put(
        "/api/auth/password",
        json={"old_password": "wrong-password", "new_password": "new-password"},
        headers={"Authorization": "Bearer access-token"},
    )
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "invalid_credentials"

    ok = client.put(
        "/api/auth/password",
        json={"old_password": "correct-password", "new_password": "new-password"},
        headers={"Authorization": "Bearer access-token"},
    )
    assert ok.status_code == 204
    assert service.changed == [(7, "correct-password", "new-password")]


def test_change_password_validates_payload() -> None:
    response = make_auth_client().put(
        "/api/auth/password",
        json={"old_password": "correct-password", "new_password": "short"},
        headers={"Authorization": "Bearer access-token"},
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_request"
