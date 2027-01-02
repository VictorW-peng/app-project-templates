"""按次登录、当前授权和脱敏审计。"""

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import logging
from uuid import uuid4

from app.core.config import Settings
from app.core.errors import AuthenticationError, InvalidCredentialsError, PermissionDeniedError
from app.system.repository import Row, SystemRepository, SystemTransaction
from app.system.schemas import PermissionUser
from app.system.security import (
    create_session_token,
    hash_password,
    hash_session_token,
    utc_now,
    verify_password,
)


NO_PASSWORD = "!xinjing"


class AccountLocked(PermissionDeniedError):
    code = "account_locked"


@dataclass(slots=True)
class Access:
    request_id: str
    action: str
    target: int | None = None
    actor: int | None = None
    browser: bool = False
    token: str | None = field(default=None, repr=False)


@dataclass(frozen=True)
class Principal:
    user: PermissionUser
    version: int
    expires_at: datetime
    session_ref: str = field(repr=False)

    @property
    def admin(self) -> bool:
        return self.user.id == 1 and "*:*:*" in self.user.permissions


def remaining(deadline: datetime, now: datetime) -> int:
    seconds = int((deadline - now).total_seconds())
    if seconds < 1:
        raise AuthenticationError("expired")
    return seconds


class AuthService:
    def __init__(
        self, repository: SystemRepository, settings: Settings, clock: Callable[[], datetime] = utc_now
    ) -> None:
        self.repository = repository
        self.settings = settings
        self.clock = clock
        self.scope = {"application": settings.app.service_name, "environment": settings.app.env}
        self.duration = timedelta(minutes=settings.auth.expire_minutes)

    def _key(self, access: Access) -> Row:
        if not access.token:
            raise AuthenticationError("missing credential")
        return {
            **self.scope,
            "channel": "browser" if access.browser else "api",
            "token_hash": hash_session_token(access.token),
        }

    def audit(self, tx: SystemTransaction, access: Access, status: int, detail: str | None = None) -> None:
        tx.audit(
            {
                **self.scope,
                "occurred_at": self.clock(),
                "request_id": access.request_id,
                "actor_id": access.actor,
                "action_key": access.action,
                "target_id": access.target,
                "http_status": status,
                "detail": detail,
            }
        )

    def denied(self, access: Access, status: int, detail: str | None = None) -> None:
        try:
            with self.repository.transaction() as tx:
                self.audit(tx, access, status, detail)
        except Exception:
            logging.getLogger(__name__).warning("Audit unavailable request_id=%s", access.request_id)

    def _user(self, tx: SystemTransaction, record: Row, session_ref: str) -> PermissionUser:
        # 在同一条授权查询中重验原登录，避免把退出前的登录与退出后的权限合并。
        grants = tx.session_permissions({
            **self.scope,
            "session_ref": session_ref,
            "user_id": record["id"],
            "session_version": record["session_version"],
        })
        if grants is None:
            raise AuthenticationError("unknown session")
        roles, permissions = grants
        permissions = [
            code
            for code in permissions
            if "*" not in code or (code == "*:*:*" and record["id"] == 1 and "admin" in roles)
        ]
        return PermissionUser(
            id=record["id"],
            username=record["username"],
            display_name=record["display_name"],
            roles=roles,
            permissions=permissions,
        )

    def _local_allowed(self, user_id: int, password_hash: str) -> bool:
        return password_hash != NO_PASSWORD and (
            self.settings.auth_login_mode == "local"
            or self.settings.app.env == "local"
            or user_id in self.settings.local_member_ids
        )

    def _authenticate(
        self, tx: SystemTransaction, access: Access, username: str, password: str
    ) -> Row | None:
        # 持有成员行锁，避免并发错密丢计数，签发只使用同一次验密读到的版本。
        record = tx.login_user(username)
        if not record or record["status"] != 1:
            return None
        if not self._local_allowed(record["id"], record["password_hash"]):
            return None
        now = self.clock()
        last = record["last_failure_at"]
        count = record["failed_attempts"] if last and now < last + timedelta(minutes=10) else 0
        if count >= 5:
            raise AccountLocked("locked")
        if not verify_password(password, record["password_hash"]):
            tx.attempts(record["id"], count + 1, now)
            return None
        access.actor = record["id"]
        if record["failed_attempts"]:
            tx.attempts(record["id"], 0, None)
        return record

    def login(self, access: Access, username: str, password: str) -> tuple[str, PermissionUser, int]:
        # 先验证账号，成功后才撤销浏览器原登录。新登录回滚不能恢复已撤销的旧次。
        with self.repository.transaction() as tx:
            record = self._authenticate(tx, access, username, password)
        if record is None:
            raise InvalidCredentialsError("invalid credentials")
        return self.issue(access, record)

    def issue(
        self, access: Access, record: Row, *, require_revocation: bool = False
    ) -> tuple[str, PermissionUser, int]:
        """仅供已完成准入检查的调用方使用。先提交旧次撤销，再签发独立新次。"""
        if access.browser and access.token:
            self.logout(
                Access(access.request_id, "logout", browser=True, token=access.token),
                required=require_revocation,
            )
        token = create_session_token()
        access.token = token
        with self.repository.transaction() as tx:
            current = tx.login_user(record["username"])
            if (
                not current
                or current["status"] != 1
                or any(current[k] != record[k] for k in ("id", "session_version", "password_hash"))
            ):
                raise InvalidCredentialsError("invalid credentials")
            session_ref = str(uuid4())
            now = self.clock()
            deadline = now + self.duration
            tx.purge_expired_sessions(self.scope, now)
            tx.create_session(
                {
                    **self._key(access),
                    "user_id": current["id"],
                    "session_ref": session_ref,
                    "session_version": record["session_version"],
                    "created_at": now,
                    "expires_at": deadline,
                }
            )
            user = self._user(tx, current, session_ref)
            self.audit(tx, access, 200)
            remaining(deadline, self.clock())
        return token, user, remaining(deadline, self.clock())

    @contextmanager
    def authorized(
        self, access: Access, permission: str | None = None
    ) -> Iterator[tuple[SystemTransaction, Principal]]:
        key = self._key(access)
        with self.repository.transaction() as tx:
            principal = self.current(tx, access, tx.session(key))
            if permission and not principal.admin and permission not in principal.user.permissions:
                raise PermissionDeniedError("forbidden")
            yield tx, principal

    def current(self, tx: SystemTransaction, access: Access, record: Row | None) -> Principal:
        if not record:
            raise AuthenticationError("unknown session")
        user = self._user(tx, record, record["session_ref"])
        remaining(record["expires_at"], self.clock())
        access.actor = user.id
        return Principal(user, record["session_version"], record["expires_at"], record["session_ref"])

    def me(self, access: Access) -> tuple[PermissionUser, int]:
        with self.authorized(access) as (_, principal):
            return principal.user, remaining(principal.expires_at, self.clock())

    def logout(self, access: Access, *, required: bool = False) -> None:
        key = self._key(access)
        with self.repository.transaction() as tx:
            record = tx.session(key)
            now = self.clock()
            tx.purge_expired_sessions(self.scope, now)
            if record and record["expires_at"] - now >= timedelta(seconds=1):
                if not tx.revoke(key, now):
                    if required:
                        raise AuthenticationError("session revocation failed")
                    return
                access.actor = record["id"]
                self.audit(tx, access, 204)

    def change_password(self, access: Access, old_password: str, new_password: str) -> None:
        with self.authorized(access) as (tx, principal):
            user_id = principal.user.id
            old = tx.password(user_id)
            if not old or not self._local_allowed(user_id, old) or not verify_password(old_password, old):
                raise InvalidCredentialsError("password mismatch")
            if not tx.change_password(user_id, principal.version, old, hash_password(new_password)):
                raise InvalidCredentialsError("password changed")
            self.audit(tx, access, 204)
