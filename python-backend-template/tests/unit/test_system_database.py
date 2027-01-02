"""离线核对语句选择、参数、事务归属与 DBA 输入。"""

from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from sqlalchemy.dialects import oracle, postgresql
from sqlalchemy.exc import IntegrityError

from app.db.sql_mapper import SqlCatalog, SqlMapper
from app.system.repository import SystemTransaction


ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize("dialect", [postgresql.dialect(), oracle.dialect()])
def test_application_statements_compile_without_connections(dialect):
    catalog = SqlCatalog.from_directory(ROOT / "src/app/sql")
    mapper = SqlMapper(catalog, dialect=dialect.name, trusted_identifiers={"schema": "app"})
    for name in catalog.names():
        stmt = mapper.statement(name)
        assert "${schema}" not in str(stmt.compile(dialect=dialect))
    session_sql = mapper.statement("system.auth.find_session").text
    assert "u.session_version = s.session_version" in session_sql
    assert "s.revoked_at IS NULL" in session_sql
    assert "s.session_ref" in session_sql
    assert ":session_ref" in mapper.statement("system.auth.create_session").text
    by_ref = mapper.statement("system.auth.find_reference").text
    assert "s.session_ref = :session_ref" in by_ref and "token_hash" not in by_ref
    assert "s.revoked_at IS NULL" in by_ref and "u.session_version = s.session_version" in by_ref
    assert ("SYS_EXTRACT_UTC" in by_ref) == (dialect.name == "oracle")
    assert ("SYS_EXTRACT_UTC" in session_sql) == (dialect.name == "oracle")
    for name in ("system.auth.purge_expired_sessions", "system.xinjing.purge_expired_tickets"):
        purge = mapper.statement(name).text
        assert "application = :application AND environment = :environment" in purge
        assert "expires_at <=" in purge and ":now_utc" in purge
        assert ("FETCH FIRST 128 ROWS ONLY" if dialect.name == "oracle" else "LIMIT 128") in purge
        assert ("FROM_TZ" in purge) == (dialect.name == "oracle")
    consume = mapper.statement("system.xinjing.consume_ticket").text
    assert ("ON CONFLICT (application, environment, issuer, jti) DO NOTHING" in consume) == (
        dialect.name == "postgresql"
    )
    assert ("FROM_TZ" in consume) == (dialect.name == "oracle")
    grants = mapper.statement("system.auth.find_permissions")
    assert set(grants.compile(dialect=dialect).params) == {
        "application", "environment", "session_ref", "user_id", "session_version",
    }
    for condition in (
        "s.session_ref = :session_ref", "s.revoked_at IS NULL", "s.user_id = :user_id",
        "s.session_version = :session_version", "u.session_version = s.session_version",
        "u.status = 1", "u.is_deleted = 0", "LEFT JOIN app.sys_user_role",
        "r.status = 1", "r.is_deleted = 0", "m.status = 1", "m.is_deleted = 0",
    ):
        assert condition in grants.text
    assert "FOR UPDATE" in mapper.statement("system.auth.find_user").text
    sql = mapper.statement("system.user.password.update").text
    assert "password_hash = :old_hash" in sql and "session_version = :session_version" in sql
    assert "status = 1" in sql and "is_deleted = 0" in sql

    db = MagicMock()
    db.execute.return_value.rowcount = 1
    tx = SystemTransaction(db, mapper)
    tx.member(7)
    tx.role(7)
    tx.selected([7])
    tx.permission_id("business:example:query")
    tx.status(7, False, 1)
    tx.page("options", 0, 100, False)
    for kind in ("members", "roles"):
        tx.page(kind, 10, 10, False)
        tx.associations(kind, [7, 8])
        tx.create(kind, {"username": "sample"} if kind == "members" else {"role_key": "sample"}, 1)
        tx.replace(kind, 7, [8], 1)
    compiled = [str(call.args[0].compile(dialect=dialect)) for call in db.execute.call_args_list]
    assert all("FOR UPDATE" in query for query in compiled[:2])
    assert sum("RETURNING" in query for query in compiled) == 2
    assert any("session_version" in query and "UPDATE" in query for query in compiled)
    db.commit.assert_not_called()
    db.rollback.assert_not_called()


def test_consume_ticket_rejects_conflicts_and_propagates_other_storage_errors():
    mapper = MagicMock()
    db = MagicMock()
    tx = SystemTransaction(db, mapper)
    now = datetime.now(UTC)
    scope = {"application": "test", "environment": "local", "issuer": "xinjing"}
    for result in (MagicMock(rowcount=0), IntegrityError(None, None, Exception("ORA-00001"))):
        mapper.execute.side_effect = [None, result]
        assert not tx.consume_ticket(scope, "once", now + timedelta(seconds=60), now)
    mapper.execute.side_effect = [None, IntegrityError(None, None, Exception("ORA-02290"))]
    with pytest.raises(IntegrityError):
        tx.consume_ticket(scope, "once", now + timedelta(seconds=60), now)
    db.commit.assert_not_called()
    db.rollback.assert_not_called()


def test_permission_read_distinguishes_invalid_session_from_no_grants():
    mapper = MagicMock()
    tx = SystemTransaction(MagicMock(), mapper)
    key = {"application": "test", "environment": "local", "session_ref": "r", "user_id": 3, "session_version": 1}
    mapper.fetch_all.return_value = []
    assert tx.session_permissions(key) is None
    mapper.fetch_all.assert_called_once_with(tx.db, "system.auth.find_permissions", key)
    mapper.fetch_all.return_value = [{"role_key": None, "permission": None}]
    assert tx.session_permissions(key) == ([], [])
    mapper.fetch_all.return_value = [
        {"role_key": "empty", "permission": None},
        {"role_key": "viewer", "permission": "business:example:query"},
        {"role_key": "viewer", "permission": "business:example:query"},
    ]
    assert tx.session_permissions(key) == (["empty", "viewer"], ["business:example:query"])


@pytest.mark.parametrize("dialect", ["postgresql", "oracle"])
def test_dba_inputs_reserve_bootstrap_ids_and_permissions(dialect):
    path = ROOT / "docs/database"
    ddl = (path / f"system-management-{dialect}.sql").read_text(encoding="utf-8")
    seed = (path / f"system-management-seed-{dialect}.template.sql").read_text(encoding="utf-8")
    assert ddl.count("IDENTITY (START WITH 100)") == 6
    assert ddl.count("session_version") == 2
    assert "sys_access_audit" in ddl
    assert "UNIQUE (session_ref)" in ddl
    assert "ix_login_session_expires" in ddl
    assert "business:agent:use" in seed
    assert ", 10, 'bootstrap'" not in seed
    assert "REPLACE_WITH_ADMIN_USERNAME" in seed and "REPLACE_WITH_ADMIN_PASSWORD_HASH" in seed
    assert seed.index("IF v_username") < seed.index("INSERT INTO")
    assert "scrypt[$]16384" in seed and "VALUES (1, v_username" in seed
    assert "VALUES (1, 'admin'" in seed and "VALUES (1, 1, 'bootstrap'" in seed
    for key in [
        "member-manager",
        "role-manager",
        "*:*:*",
        "business:example:query",
        "system:user:list",
        "system:user:add",
        "system:user:edit",
        "system:user:status",
        "system:role:list",
        "system:role:add",
        "system:role:edit",
    ]:
        assert f"'{key}'" in seed
    if dialect == "oracle":
        assert "detail      VARCHAR2(2000 CHAR)" in ddl
        assert "RAISE_APPLICATION_ERROR" in seed and "END;\n/\nCOMMIT;" in seed
    else:
        assert "RAISE EXCEPTION" in seed and "DO $seed$" in seed



@pytest.mark.parametrize("dialect", [postgresql.dialect(), oracle.dialect()])
def test_xinjing_registration_locks_and_unique_links(dialect):
    ddl = (ROOT / "docs/database" / f"xinjing-{dialect.name}.sql").read_text(encoding="utf-8")
    assert "IDENTITY (START WITH 100)" in ddl and "REFERENCES" in ddl
    assert "UNIQUE (application, environment, issuer, subject)" in ddl
    assert "PRIMARY KEY (application, environment, issuer, jti)" in ddl
    assert "ix_xj_jti_expires" in ddl
    if dialect.name == "oracle":
        assert ddl.count("CASE WHEN member_id IS NOT NULL") == 2
    else:
        assert "UNIQUE (application, environment, member_id)" in ddl
    catalog = SqlCatalog.from_directory(ROOT / "src/app/sql")
    mapper = SqlMapper(catalog, dialect=dialect.name, trusted_identifiers={"schema": "app"})
    db = MagicMock()
    db.get_bind.return_value.dialect = dialect
    db.execute.return_value.rowcount = 1
    tx = SystemTransaction(db, mapper)
    scope = {"application": "test", "environment": "local", "issuer": "xinjing"}
    tx.identity(scope, subject="test-subject")
    tx.identity(scope, pending_id=6)
    tx.register_identity(scope, "test-subject")
    tx.bind_identity(6, 9)
    tx.pending(scope, 0, 10)
    tx.sources(scope, [9], "!xinjing")
    tx.base_role("reader")
    sql = [str(call.args[0].compile(dialect=dialect)).lower() for call in db.execute.call_args_list]
    assert all("for update" in q and "environment" in q and "application" in q for q in sql[:2])
    assert "insert into app.sys_xinjing_identity" in sql[2]
    assert "member_id is null" in sql[3] and "member_id is null" in sql[4]
    assert ("sys_extract_utc" in sql[4]) == (dialect.name == "oracle")
    assert "left join" in sql[5] and "environment" in sql[5] and "application" in sql[5]
    assert "for update" in str(db.scalar.call_args.args[0].compile(dialect=dialect)).lower()
    db.commit.assert_not_called()
    db.rollback.assert_not_called()
