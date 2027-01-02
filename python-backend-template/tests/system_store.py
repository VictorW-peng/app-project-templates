"""不建库的事务替身。失败恢复本次写集，保留此前已提交的独立事务。"""

from contextlib import contextmanager
from copy import deepcopy
from datetime import datetime, timezone

from app.core.errors import ResourceAlreadyExistsError
from app.system.security import hash_password


EXAMPLE = "business:example:query"
START = datetime(2026, 1, 1, tzinfo=timezone.utc)


class Store:
    def __init__(self):
        self.now = START
        self.users = {
            1: {
                "id": 1,
                "username": "admin",
                "display_name": "管理员",
                "status": 1,
                "password_hash": hash_password("password"),
                "session_version": 0,
                "last_failure_at": None,
                "failed_attempts": 0,
            }
        }
        self.roles = {
            i: {"id": i, "role_key": key, "role_name": key}
            for i, key in enumerate(["admin", "member-manager", "role-manager"], 1)
        }
        self.links = {"members": {1: [1]}, "roles": {1: [1], 2: [2, 3, 4, 5], 3: [6, 7, 8]}}
        self.codes = {
            1: "*:*:*",
            2: "system:user:list",
            3: "system:user:add",
            4: "system:user:edit",
            5: "system:user:status",
            6: "system:role:list",
            7: "system:role:add",
            8: "system:role:edit",
            9: EXAMPLE,
            10: "business:agent:use",
        }
        self.sessions = {}
        self.events = []
        self.fail_action = None

    @contextmanager
    def transaction(self):
        snapshot = deepcopy((self.users, self.roles, self.links, self.sessions, self.events))
        try:
            yield self
        except Exception:
            self.users, self.roles, self.links, self.sessions, self.events = snapshot
            raise

    def login_user(self, username):
        return next((u.copy() for u in self.users.values() if u["username"] == username), None)

    def attempts(self, user_id, count, now):
        self.users[user_id].update(failed_attempts=count, last_failure_at=now)

    def permissions(self, user_id):
        roles = self.links["members"][user_id]
        codes = {self.codes[c] for r in roles for c in self.links["roles"][r]}
        return [self.roles[r]["role_key"] for r in roles], sorted(codes)

    def session_permissions(self, key):
        grants = self.permissions(key["user_id"])
        return grants if self.reference(key) else None

    def password(self, user_id):
        return self.users[user_id]["password_hash"]

    def change_password(self, user_id, version, old, new):
        u = self.users[user_id]
        if u["status"] != 1 or u["session_version"] != version or self.password(user_id) != old:
            return False
        u["password_hash"] = new
        return True

    def create_session(self, values):
        self.sessions[values["token_hash"]] = values

    def purge_expired_sessions(self, scope, now):
        expired = sorted(
            (row["expires_at"], key) for key, row in self.sessions.items()
            if scope.items() <= row.items() and row["expires_at"] <= now
        )
        for _, key in expired[:128]:
            del self.sessions[key]

    def session(self, key):
        record = self.sessions.get(key["token_hash"])
        return self._session(record, key)

    def reference(self, key):
        match = next((s for s in self.sessions.values() if s["session_ref"] == key["session_ref"]), None)
        return self._session(match, key)

    def _session(self, record, key):
        if record and key.items() <= record.items():
            user = self.users[record["user_id"]]
            if user["status"] == 1 and user["session_version"] == record["session_version"]:
                return {**user, "expires_at": record["expires_at"], "session_ref": record["session_ref"]}
        return None

    def revoke(self, key, now):
        return bool(self.sessions.pop(key["token_hash"], None))

    def audit(self, event):
        if event["action_key"] == self.fail_action and event["http_status"] < 400:
            raise RuntimeError("sensitive diagnostic")
        self.events.append(event)

    def page(self, kind, offset, size, admin):
        rows = list((self.users if kind == "members" else self.roles).values())
        if kind == "options":
            rows = [r for r in rows if r["id"] > (1 if admin else 3)]
        return rows[offset : offset + size], len(rows)

    def associations(self, kind, ids):
        return [
            (
                {"user_id": owner, **self.roles[item]}
                if kind == "members"
                else {"role_id": owner, "permission": self.codes[item]}
            )
            for owner in ids
            for item in self.links[kind][owner]
        ]

    def member(self, target):
        return self.users.get(target)

    def role(self, target):
        return self.roles.get(target)

    def selected(self, ids):
        return [self.roles[i] for i in ids if i in self.roles]

    def permission_id(self, code):
        return next((i for i, value in self.codes.items() if value == code), None)

    def create(self, kind, values, actor):
        rows, key = (self.users, "username") if kind == "members" else (self.roles, "role_key")
        if any(r[key] == values[key] for r in rows.values()):
            raise ResourceAlreadyExistsError("duplicate")
        target = max(99, *rows) + 1
        rows[target] = dict(
            values, id=target, status=1, session_version=0, failed_attempts=0, last_failure_at=None
        )
        return target

    def replace(self, kind, target, ids, actor):
        self.links[kind][target] = ids

    def status(self, target, enabled, actor):
        self.users[target]["status"] = int(enabled)
        self.users[target]["session_version"] += int(not enabled)
