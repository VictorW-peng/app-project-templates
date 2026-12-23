"""认证与权限业务编排。"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from app.core.errors import (
    AuthenticationError,
    InvalidCredentialsError,
    PermissionDeniedError,
)
from app.system.repository import SystemRepository
from app.system.security import (
    AuthenticatedUser,
    create_session_token,
    hash_session_token,
    hash_password,
    require_bearer_token,
    utc_now,
    verify_password,
)


class AuthService:
    def __init__(self, repository: SystemRepository, *, session_ttl_seconds: int = 7200) -> None:
        self._repository = repository
        self._session_ttl_seconds = session_ttl_seconds

    @property
    def session_ttl_seconds(self) -> int:
        return self._session_ttl_seconds

    def login(self, username: str, password: str, client_ip: str | None) -> tuple[str, AuthenticatedUser]:
        record = self._repository.find_login_user(username)
        if record is None or not verify_password(password, str(record.get("password_hash", ""))):
            raise InvalidCredentialsError("username or password is incorrect")
        user = self._load_user(record)
        if user.status != 1:
            raise AuthenticationError("user account is disabled")
        token = create_session_token()
        self._repository.create_session(
            user_id=user.id,
            token_hash=hash_session_token(token),
            expires_at=utc_now() + timedelta(seconds=self._session_ttl_seconds),
            client_ip=client_ip,
        )
        return token, user

    def current_user(self, authorization: str | None) -> AuthenticatedUser:
        token = require_bearer_token(authorization)
        record = self._repository.find_session(hash_session_token(token))
        if record is None:
            raise AuthenticationError("session is invalid or expired")
        user = self._load_user(record)
        if user.status != 1:
            raise AuthenticationError("user account is disabled")
        return user

    def logout(self, authorization: str | None) -> None:
        token = require_bearer_token(authorization)
        self._repository.revoke_session(hash_session_token(token))

    def change_password(self, user: AuthenticatedUser, old_password: str, new_password: str) -> None:
        current_hash = self._repository.find_user_password(user.id)
        if current_hash is None or not verify_password(old_password, current_hash):
            raise InvalidCredentialsError("old password is incorrect")
        self._repository.reset_user_password(
            user.id,
            password_hash=hash_password(new_password),
            actor_id=str(user.id),
        )

    def require_permission(self, user: AuthenticatedUser, permission: str) -> AuthenticatedUser:
        if "*" in user.permissions or permission in user.permissions:
            return user
        resource, _, _action = permission.partition(":")
        if f"{resource}:*" in user.permissions:
            return user
        raise PermissionDeniedError("you do not have permission to perform this action")

    @staticmethod
    def actor_id(user: AuthenticatedUser) -> str:
        return str(user.id)

    def _load_user(self, record: dict[str, Any]) -> AuthenticatedUser:
        permissions = self._repository.find_user_permissions(int(record["id"]))
        return AuthenticatedUser(
            id=int(record["id"]),
            username=str(record["username"]),
            display_name=str(record.get("display_name") or record["username"]),
            status=int(record.get("status", 0)),
            dept_id=int(record["dept_id"]) if record.get("dept_id") is not None else None,
            dept_name=str(record["dept_name"]) if record.get("dept_name") else None,
            roles=tuple(permissions["roles"]),
            permissions=tuple(permissions["permissions"]),
        )


def user_to_dict(user: AuthenticatedUser) -> dict[str, Any]:
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "status": user.status,
        "dept_id": user.dept_id,
        "dept_name": user.dept_name,
        "roles": list(user.roles),
        "permissions": list(user.permissions),
    }
