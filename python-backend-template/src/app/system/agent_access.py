"""绑定服务只能复核原登录。每个决定和取数请求都读取当前授权。"""

from dataclasses import dataclass
import re

from app.core.errors import AuthenticationError, InvalidRequestError, PermissionDeniedError
from app.system import tooling
from app.system.management import AGENT, EXAMPLE
from app.system.service import Access, AuthService, Principal, remaining


SCOPE = "tooling:in-use:v1"
SOURCE = ["local", "app.business.tooling", "list_in_use_tooling"]


def correlation(value: object) -> bool:
    return isinstance(value, str) and bool(re.fullmatch(r"[A-Za-z0-9._:-]{1,128}", value))


@dataclass
class AgentCall:
    access: Access
    detail: str | None = None

    def correlate(self, data: dict, reference: str, secret: str) -> None:
        parts = []
        for key in ("run_id", "invocation_id"):
            value = data.get(key)
            if correlation(value) and value not in (reference, secret):
                parts.append(f"{key}={value}")
        self.detail = " ".join(parts) or None


def require(user: Principal, *codes: str) -> None:
    if not user.admin and not set(codes).issubset(user.user.permissions):
        raise PermissionDeniedError("missing permission")


def decide(user: Principal, target: dict) -> dict:
    kind = target.get("kind")
    if target == {"kind": "app"}:
        return {"allowed": True}
    require(user, AGENT)
    if target == {"kind": "agent"}:
        return {"allowed": True}
    require(user, EXAMPLE)
    run = target.get("run_id")
    if not correlation(run):
        raise PermissionDeniedError("invalid run")
    if kind == "tool" and target == {
        "kind": "tool", "source": SOURCE, "initiator": "model", "arguments": {}, "run_id": run,
    }:
        return {"allowed": True, "scope_ref": SCOPE}
    origin = target.get("origin_run_id")
    if kind == "reuse" and correlation(origin) and target == {
        "kind": "reuse", "source": ["tool", *SOURCE], "initiator": "model",
        "run_id": run, "origin_run_id": origin, "scope_ref": SCOPE,
    }:
        return {"allowed": True}
    raise PermissionDeniedError("unknown target")


def in_use(user: Principal, data: dict) -> dict:
    if not correlation(data["run_id"]) or not correlation(data["invocation_id"]):
        raise InvalidRequestError("invalid correlation")
    require(user, AGENT, EXAMPLE)
    if data["scope_ref"] != SCOPE:
        raise PermissionDeniedError("unknown scope")
    return {"items": [{"id": t.id, "name": t.name} for t in tooling.ledger() if t.status == "在用"]}


class AgentAccess:
    def __init__(self, auth: AuthService):
        self.auth = auth

    def resolve(self, call: AgentCall) -> dict:
        with self.auth.authorized(call.access) as (tx, user):
            self.auth.audit(tx, call.access, 200)
            remaining(user.expires_at, self.auth.clock())
            return {"user_id": str(user.user.id), "session_ref": user.session_ref}

    def recheck(self, call: AgentCall, data: dict) -> dict:
        key = {**self.auth.scope, "session_ref": data["session_ref"]}
        with self.auth.repository.transaction() as tx:
            record = tx.reference(key)
            if not record or str(record["id"]) != data["user_id"]:
                raise AuthenticationError("unknown session")
            user = self.auth.current(tx, call.access, record)
            if call.access.action == "agent:decide":
                result = decide(user, data["target"])
            else:
                result = in_use(user, data)
            self.auth.audit(tx, call.access, 200, call.detail)
            remaining(user.expires_at, self.auth.clock())
            return result
