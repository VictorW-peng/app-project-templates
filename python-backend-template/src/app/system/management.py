"""成员、角色和可分配权限。目标保护与变更前后的授权差异均在事务内计算。"""

from collections import defaultdict

from app.core.errors import (
    InvalidRequestError,
    PermissionDeniedError,
    ResourceAlreadyExistsError,
    ResourceNotFoundError,
)
from app.system.repository import Row, SystemTransaction
from app.system.schemas import CreateMember, CreateRole, Member, Role, RoleOption
from app.system.security import hash_password
from app.system.service import Access, AuthService, Principal


EXAMPLE = "business:example:query"
AGENT = "business:agent:use"
BUILT_INS = {"admin", "member-manager", "role-manager"}


def option(row: Row) -> RoleOption:
    return RoleOption(id=row["id"], key=row["role_key"], name=row["role_name"])


def member(row: Row, roles: list[RoleOption], actor: Principal) -> Member:
    fixed = row["id"] in (1, actor.user.id) or (
        not actor.admin and any(role.key in BUILT_INS for role in roles)
    )
    return Member(
        id=row["id"],
        username=row["username"],
        display_name=row["display_name"],
        enabled=row["status"] == 1,
        roles=roles,
        read_only=fixed,
    )


def role(row: Row, codes: list[str]) -> Role:
    return Role(
        **option(row).model_dump(),
        permissions=codes,
        read_only=row["id"] == 1 or row["role_key"] in BUILT_INS,
    )


def _editable(tx: SystemTransaction, target: int, actor: Principal) -> Member:
    row = tx.member(target)
    if not row:
        raise ResourceNotFoundError("unknown member")
    current = member(row, [option(r) for r in tx.associations("members", [target])], actor)
    if current.read_only:
        raise PermissionDeniedError("protected member")
    return current


def _assignable(tx: SystemTransaction, ids: list[int], actor: Principal) -> list[RoleOption]:
    selected = [option(row) for row in tx.selected(ids)]
    if len(selected) != len(ids):
        raise InvalidRequestError("invalid role ids")
    for item in selected:
        if item.id == 1 or item.key == "admin" or (not actor.admin and item.key in BUILT_INS):
            raise PermissionDeniedError("protected role")
    return selected


class Management:
    def __init__(self, auth: AuthService, *, agent_enabled: bool) -> None:
        self.auth = auth
        self.catalog = {EXAMPLE: "查看示例业务"}
        if agent_enabled:
            self.catalog[AGENT] = "使用助手"

    def _grant_ids(self, tx: SystemTransaction, codes: list[str]) -> list[int]:
        ids = []
        for code in codes:
            if code.startswith("system:") or "*" in code:
                raise PermissionDeniedError("reserved permission")
            if code not in self.catalog or (menu := tx.permission_id(code)) is None:
                raise InvalidRequestError("unknown permission")
            ids.append(menu)
        return ids

    def page(self, access: Access, kind: str, number: int, size: int) -> dict:
        permission = "system:role:list" if kind == "roles" else "system:user:list"
        with self.auth.authorized(access, permission) as (tx, actor):
            rows, total = tx.page(kind, (number - 1) * size, size, actor.admin)
            if kind == "options":
                items = [option(row) for row in rows]
            else:
                links = defaultdict(list)
                for link in tx.associations(kind, [row["id"] for row in rows]):
                    if kind == "members":
                        links[link["user_id"]].append(option(link))
                    else:
                        links[link["role_id"]].append(link["permission"])
                items = [
                    member(row, links[row["id"]], actor) if kind == "members" else role(row, links[row["id"]])
                    for row in rows
                ]
            return {"code": 200, "msg": "OK", "rows": items, "total": total}

    def permissions(self, access: Access) -> list[dict]:
        with self.auth.authorized(access, "system:role:list") as (tx, _):
            return [
                {"code": code, "label": label}
                for code, label in self.catalog.items() if tx.permission_id(code) is not None
            ]

    def audit_changes(self, tx: SystemTransaction, access: Access, before: list, after: list) -> None:
        added = sorted(set(after) - set(before))
        removed = sorted(set(before) - set(after))
        for start in range(0, max(len(added), len(removed), 1), 45):
            plus = ",".join(map(str, added[start : start + 45]))
            minus = ",".join(map(str, removed[start : start + 45]))
            self.auth.audit(tx, access, 200, f"added=[{plus}] removed=[{minus}]")

    def create_member(self, access: Access, body: CreateMember) -> Member:
        with self.auth.authorized(access, "system:user:add") as (tx, actor):
            if self.auth.settings.auth_login_mode == "xinjing" and body.username.startswith("xj-"):
                raise InvalidRequestError("reserved username")
            selected = _assignable(tx, body.role_ids, actor)
            values = {
                "username": body.username,
                "display_name": body.display_name,
                "password_hash": hash_password(body.password),
            }
            target = tx.create("members", values, actor.user.id)
            access.target = target
            tx.replace("members", target, body.role_ids, actor.user.id)
            self.audit_changes(tx, access, [], body.role_ids)
            return member({**values, "id": target, "status": 1}, selected, actor)

    def set_roles(self, access: Access, target: int, ids: list[int]) -> Member:
        with self.auth.authorized(access, "system:user:edit") as (tx, actor):
            current = _editable(tx, target, actor)
            selected = _assignable(tx, ids, actor)
            tx.replace("members", target, ids, actor.user.id)
            self.audit_changes(tx, access, [r.id for r in current.roles], ids)
            return current.model_copy(update={"roles": selected})

    def set_status(self, access: Access, target: int, enabled: bool) -> Member:
        with self.auth.authorized(access, "system:user:status") as (tx, actor):
            current = _editable(tx, target, actor)
            if current.enabled != enabled:
                tx.status(target, enabled, actor.user.id)
            self.auth.audit(tx, access, 200, "enabled" if enabled else "disabled")
            return current.model_copy(update={"enabled": enabled})

    def create_role(self, access: Access, body: CreateRole) -> Role:
        with self.auth.authorized(access, "system:role:add") as (tx, actor):
            if body.key in BUILT_INS:
                raise ResourceAlreadyExistsError("reserved role")
            ids = self._grant_ids(tx, body.permissions)
            values = {"role_key": body.key, "role_name": body.name}
            target = tx.create("roles", values, actor.user.id)
            access.target = target
            tx.replace("roles", target, ids, actor.user.id)
            self.audit_changes(tx, access, [], body.permissions)
            return role({**values, "id": target}, body.permissions)

    def set_permissions(self, access: Access, target: int, codes: list[str]) -> Role:
        with self.auth.authorized(access, "system:role:edit") as (tx, actor):
            row = tx.role(target)
            if not row:
                raise ResourceNotFoundError("unknown role")
            result = role(row, codes)
            if result.read_only:
                raise PermissionDeniedError("protected role")
            ids = self._grant_ids(tx, codes)
            before = [r["permission"] for r in tx.associations("roles", [target])]
            tx.replace("roles", target, ids, actor.user.id)
            self.audit_changes(tx, access, before, codes)
            return result
