"""芯境准入与成员关联。身份和授权均只来自本应用。"""

from dataclasses import replace
from datetime import UTC
from uuid import uuid4

from app.core.errors import InvalidRequestError, PermissionDeniedError, ResourceAlreadyExistsError
from app.system.management import BUILT_INS, Management, member, option
from app.system.repository import Row, SystemTransaction
from app.system.schemas import Member, RoleOption
from app.system.service import NO_PASSWORD, Access
from app.system.xinjing_schemas import LinkIdentity, MemberSource, PendingIdentity, PendingPage, SourcePage
from app.system.xinjing_ticket import TicketVerifier


def _hint(subject: str) -> str:
    return "****" + (subject[-4:] if len(subject) > 4 else "")


def _ordinary(tx: SystemTransaction, ids: list[int]) -> list[RoleOption]:
    selected = []
    for role_id in sorted(ids):
        role = tx.role(role_id)
        if not role:
            raise InvalidRequestError("invalid role")
        if role_id == 1 or role["role_key"] in BUILT_INS:
            raise PermissionDeniedError("protected role")
        selected.append(option(role))
    for row in tx.associations("roles", ids):
        if row["permission"].startswith("system:") or "*" in row["permission"]:
            raise PermissionDeniedError("protected permission")
    return selected


class Xinjing:
    def __init__(self, management: Management):
        self.management = management
        self.auth = management.auth
        self.scope = {**self.auth.scope, "issuer": "xinjing"}
        settings = self.auth.settings
        self.verifier = TicketVerifier(settings) if settings.xj_entry_enabled else None

    def _provision(
        self, tx: SystemTransaction, identity: Row, name: str, ids: list[int], access: Access
    ) -> tuple[Row, list[RoleOption]]:
        roles = _ordinary(tx, ids)
        actor = access.actor or 0
        values = {"username": "xj-" + uuid4().hex[:27], "display_name": name, "password_hash": NO_PASSWORD}
        target = tx.create("members", values, actor)
        tx.replace("members", target, ids, actor)
        tx.bind_identity(identity["id"], target)
        # 成功审计使用事务内成员，回滚后的拒绝审计仍只指向已核实的待授权记录。
        created = replace(access, target=target)
        self.auth.audit(tx, created, 200, f"identity={identity['id']}")
        self.management.audit_changes(tx, replace(created, action="createMember"), [], ids)
        return tx.member(target), roles

    def _resolve(self, tx: SystemTransaction, subject: str, access: Access) -> Row | None:
        policy = self.auth.settings.xj_first_visit
        identity = tx.identity(self.scope, subject=subject)
        created = False
        if not identity and policy != "prelinked":
            created = tx.register_identity(self.scope, subject)
            identity = tx.identity(self.scope, subject=subject)
            if not identity:
                raise RuntimeError("registration unavailable")
            if created:
                self.auth.audit(
                    tx, replace(access, action="xinjingRegister", actor=0, target=identity["id"]), 200
                )
        if identity:
            # 自动开通失败会一并回滚本次登记。外层拒绝审计只能沿用此前已有的身份号。
            if not created or policy == "pending":
                access.target = identity["id"]
            if identity["member_id"] is not None:
                access.target = identity["member_id"]
                row = tx.member(access.target)
                if not row:
                    raise PermissionDeniedError("missing member")
                return row
        if policy == "prelinked":
            raise PermissionDeniedError("not prelinked")
        if policy == "pending":
            return None
        role = tx.base_role(self.auth.settings.xj_base_role_key)
        if not role:
            raise PermissionDeniedError("base role unavailable")
        try:
            row, _ = self._provision(
                tx, identity, _hint(subject), [role], replace(access, action="xinjingCreate", actor=0)
            )
        except InvalidRequestError as exc:
            raise PermissionDeniedError("base role unavailable") from exc
        return row

    def enter(self, access: Access, ticket: str) -> tuple[str, str | None, int]:
        if self.verifier is None:
            raise ValueError("entry disabled")
        now = self.auth.clock()
        verified = self.verifier.verify_ticket(ticket, now)
        # 消费独立提交，后续登记、授权或签发失败不能恢复票据。
        with self.auth.repository.transaction() as tx:
            consumed = tx.consume_ticket(self.scope, verified.jti, verified.expires_at, now)
        if not consumed:
            raise ValueError("replayed ticket")
        if verified.expires_at <= self.auth.clock():
            raise ValueError("expired ticket")
        try:
            with self.auth.repository.transaction() as tx:
                record = self._resolve(tx, verified.subject, access)
        except PermissionDeniedError:
            self.auth.denied(access, 403, "denied")
            return "denied", None, 0
        if not record:
            self.auth.denied(access, 403, "pending")
            return "pending", None, 0
        if record["status"] != 1:
            self.auth.denied(access, 403, "disabled")
            return "disabled", None, 0
        access.actor = access.target = record["id"]
        token, _, seconds = self.auth.issue(access, record, require_revocation=True)
        return "entered", token, seconds

    def page(self, access: Access, number: int, size: int, ids: list[int] | None) -> PendingPage | SourcePage:
        with self.auth.authorized(access, "system:user:list") as (tx, _):
            if ids is None:
                rows, total = tx.pending(self.scope, (number - 1) * size, size)
                return PendingPage(
                    code=200,
                    msg="OK",
                    total=total,
                    rows=[
                        PendingIdentity(
                            id=r["id"],
                            subject_hint=_hint(r["subject"]),
                            first_seen_at=r["first_seen_at"].astimezone(UTC),
                        )
                        for r in rows
                    ],
                )
            if len(set(ids)) != len(ids):
                raise InvalidRequestError("duplicate member")
            result = []
            for row in tx.sources(self.scope, ids, NO_PASSWORD):
                subject = row["subject"]
                source = "local"
                if subject is not None:
                    source = "xinjing" if row["external_only"] else "both"
                result.append(
                    MemberSource(
                        member_id=row["member_id"],
                        source=source,
                        subject_hint=_hint(subject) if subject else None,
                    )
                )
            return SourcePage(code=200, msg="OK", total=len(result), rows=result)

    def link(self, access: Access, body: LinkIdentity) -> Member:
        permission = "system:user:edit" if body.member_id else "system:user:add"
        with self.auth.authorized(access, permission) as (tx, actor):
            if body.pending_id:
                identity = tx.identity(self.scope, pending_id=body.pending_id)
                if identity:
                    access.target = identity["id"]
            else:
                if not tx.register_identity(self.scope, body.sub):
                    raise ResourceAlreadyExistsError("already registered")
                identity = tx.identity(self.scope, subject=body.sub)
            if (
                not identity
                or identity["member_id"] is not None
                or identity["subject"] != (body.expected_sub or body.sub)
            ):
                raise ResourceAlreadyExistsError("identity conflict")
            if not body.member_id:
                row, roles = self._provision(tx, identity, body.display_name, body.role_ids, access)
            else:
                target = body.member_id
                if target in (1, actor.user.id):
                    raise PermissionDeniedError("protected member")
                row = tx.member(target)
                if not row or row["status"] != 1 or row["password_hash"] == NO_PASSWORD:
                    raise ResourceAlreadyExistsError("unavailable member")
                roles = _ordinary(tx, [r["id"] for r in tx.associations("members", [target])])
                tx.bind_identity(identity["id"], target)
                self.auth.audit(tx, replace(access, target=target), 200, f"identity={identity['id']}")
            return member(row, roles, actor)
