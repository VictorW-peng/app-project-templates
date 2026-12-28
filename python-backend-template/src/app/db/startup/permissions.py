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


def tables(conn, role, grants, new, schema="app"):
    quote = conn.dialect.identifier_preparer.quote_identifier
    if new:
        conn.exec_driver_sql(f"GRANT USAGE ON SCHEMA {quote(schema)} TO {quote(role)}")
    for name, permissions in grants.items():
        expected = set(permissions.split(","))
        require(expected and expected <= {"SELECT", "INSERT", "UPDATE", "DELETE"}, "permission")
        table = f"{quote(schema)}.{quote(name)}"
        if name in new:
            conn.exec_driver_sql(f"GRANT {permissions} ON TABLE {table} TO {quote(role)}")
        rows = conn.execute(text("""
            SELECT op,has_table_privilege(CAST(:role AS name),CAST(:table AS text),op),
                CASE WHEN op IN ('INSERT','UPDATE','SELECT','REFERENCES')
                     THEN has_any_column_privilege(CAST(:role AS name),CAST(:table AS text),op) ELSE false END
            FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS op
        """), dict(role=role, table=table))
        for op, allowed, partial in rows:
            require(allowed if op in expected else not (allowed or partial), "permission")


def check_metadata(conn, role):
    tables(conn, role, {name: "SELECT" for name in (
        "managed_domain", "database_owner", "revision_stream", "managed_object"
    )}, set(), "project_meta")
