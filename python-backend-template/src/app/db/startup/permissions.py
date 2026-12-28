"""Validate both the granted operations and prohibited role capabilities."""
from sqlalchemy import text

from app.db.startup.target import HERE, require

FRAMEWORK = {
    "sys_department": "SELECT",
    "sys_menu": "SELECT",
    "sys_user": "SELECT,INSERT,UPDATE",
    "sys_role": "SELECT,INSERT,UPDATE",
    "sys_user_role": "SELECT,INSERT,DELETE",
    "sys_role_menu": "SELECT,INSERT,DELETE",
    "sys_login_session": "SELECT,INSERT,UPDATE",
    "sys_access_audit": "INSERT",
    "sys_xinjing_identity": "SELECT,INSERT,UPDATE",
    "t_runtime_state": "SELECT,INSERT,UPDATE",
}


def check_role(conn, owner, runtime, environment):
    if owner == runtime:
        require(environment != "production", "permission")
        return
    query = text((HERE / "runtime-role.sql").read_text())
    require(conn.execute(query, dict(owner=owner, runtime=runtime)).first() is not None, "permission")
    require(not conn.scalar(text("""
        SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
        WHERE d.defaclrole=(SELECT oid FROM pg_roles WHERE rolname::text=:owner)
        AND d.defaclobjtype IN ('r','S') AND a.grantee<>d.defaclrole
    """), dict(owner=owner)), "permission")


def access(kind, value):
    if kind == "sequence":
        # Identity sequences need no direct privileges. Explicit sequences opt in.
        require(value in (None, "USAGE", "USAGE,SELECT"), "permission")
    elif kind == "table":
        require(value and set(value.split(",")) <= {"SELECT", "INSERT", "UPDATE", "DELETE"}, "permission")
    else:
        require(value == "SELECT", "permission")
    return kind, set(value.split(",")) if value else set()


def tables(conn, role, grants, previous=None, schema="app"):
    quote = conn.dialect.identifier_preparer.quote_identifier
    if previous == {}:
        conn.exec_driver_sql(f"GRANT USAGE ON SCHEMA {quote(schema)} TO {quote(role)}")
    require(conn.scalar(text("SELECT has_schema_privilege(CAST(:role AS name), CAST(:schema AS text), 'USAGE')"),
                        dict(role=role, schema=schema)), "permission")
    for name, (kind, expected) in grants.items():
        table = f"{quote(schema)}.{quote(name)}"
        if previous is not None:
            old_kind, prior = previous.get(name, (kind, set()))
            require(kind == old_kind, "permission")
            obj = "SEQUENCE" if kind == "sequence" else "TABLE"
            if prior - expected:
                ops = ",".join(sorted(prior - expected))
                conn.exec_driver_sql(f"REVOKE {ops} ON {obj} {table} FROM {quote(role)}")
            if expected - prior:
                ops = ",".join(sorted(expected - prior))
                conn.exec_driver_sql(f"GRANT {ops} ON {obj} {table} TO {quote(role)}")
        if kind == "sequence":
            for op, allowed in conn.execute(text("""
                SELECT op,has_sequence_privilege(CAST(:role AS name),CAST(:table AS text),op)
                FROM unnest(ARRAY['SELECT','USAGE','UPDATE']) AS op
            """), dict(role=role, table=table)):
                require(allowed == (op in expected), "permission")
            continue
        rows = conn.execute(text("""
            SELECT op,has_table_privilege(CAST(:role AS name),CAST(:table AS text),op),
                CASE WHEN op IN ('INSERT','UPDATE','SELECT','REFERENCES')
                     THEN has_any_column_privilege(CAST(:role AS name),CAST(:table AS text),op) ELSE false END
            FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS op
        """), dict(role=role, table=table))
        for op, allowed, partial in rows:
            require(allowed if op in expected else not (allowed or partial), "permission")


def check_metadata(conn, role):
    tables(conn, role, {name: access("table", "SELECT") for name in (
        "managed_domain", "database_owner", "revision_stream", "managed_object"
    )}, schema="project_meta")
