"""Validate both the granted operations and prohibited role capabilities."""
from sqlalchemy import text

from app.db.startup.target import require

FRAMEWORK = {
    "sys_department": "SELECT",
    "sys_menu": "SELECT",
    "sys_user": "SELECT,INSERT,UPDATE",
    "sys_role": "SELECT,INSERT,UPDATE",
    "sys_user_role": "SELECT,INSERT,DELETE",
    "sys_role_menu": "SELECT,INSERT,DELETE",
    "sys_login_session": "SELECT,INSERT,UPDATE,DELETE",
    "sys_xinjing_ticket_jti": "SELECT,INSERT,DELETE",
    "sys_access_audit": "INSERT",
    "sys_xinjing_identity": "SELECT,INSERT,UPDATE",
    "t_runtime_state": "SELECT,INSERT,UPDATE",
}


def access(kind, value):
    if kind == "sequence":
        # Identity sequences need no direct privileges. Explicit sequences opt in.
        require(value in (None, "USAGE", "USAGE,SELECT"), "permission")
    elif kind == "table":
        require(value and set(value.split(",")) <= {"SELECT", "INSERT", "UPDATE", "DELETE"}, "permission")
    else:
        require(value == "SELECT", "permission")
    return kind, set(value.split(",")) if value else set()


def tables(conn, role, grants, schema="app"):
    quote = conn.dialect.identifier_preparer.quote_identifier
    require(conn.scalar(text("SELECT has_schema_privilege(:schema, 'USAGE')"), {"schema": schema}), "permission")
    for name, (kind, expected) in grants.items():
        table = f"{quote(schema)}.{quote(name)}"
        permission = "has_sequence_privilege" if kind == "sequence" else "has_table_privilege"
        for operation in expected:
            require(conn.scalar(text(f"SELECT {permission}(CAST(:role AS name), :table, :op)"),
                                dict(role=role, table=table, op=operation)), "permission")
