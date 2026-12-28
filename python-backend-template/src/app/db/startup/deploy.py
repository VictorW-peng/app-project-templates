"""Deployment-only credentials and independent, pinned sessions."""
import os
from pathlib import Path
import secrets

from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.pool import NullPool

from app.db.startup.migration import migrate, persist
from app.db.startup.permissions import check_role
from app.db.startup.target import inspect, read_json, require


def credential():
    path = Path(os.environ["DATABASE_MIGRATION_CREDENTIAL_FILE"]).absolute()
    require(not any(p.is_symlink() or p.is_junction() for p in (path, *path.parents)), "permission")
    if os.name == "posix":
        require(path.stat().st_uid == os.geteuid() and not path.stat().st_mode & 0o077, "permission")
    values = read_json(path)
    require(set(values) == {"driver", "host", "port", "database", "username", "password", "ssl"}, "config")
    require(all(isinstance(v, str) and v.strip() for k, v in values.items() if k != "port"), "config")
    require(type(values["port"]) is int and 0 < values["port"] <= 65535 and "," not in values["host"]
            and not values["host"].startswith("/") and values["driver"] == "postgresql+psycopg"
            and values["ssl"] in {"disable", "require", "verify-ca", "verify-full"}, "config")
    return URL.create(values.pop("driver"), query={"sslmode": values.pop("ssl")}, **values)


def same_database(a, b):
    def pid(conn):
        return conn.scalar(text("SELECT pg_backend_pid()"))

    def observed(conn, process, key):
        return conn.scalar(text("""
            SELECT 1 FROM pg_catalog.pg_locks WHERE locktype='advisory' AND mode='ExclusiveLock'
            AND granted AND pid=:pid AND database=(SELECT oid FROM pg_database WHERE datname=current_database())
            AND classid::bigint=:hi AND objid::bigint=:lo AND objsubid=1
        """), dict(pid=process, hi=key >> 32, lo=key & 0xffffffff))

    first, second = (secrets.randbelow(2**63 - 1) + 1 for _ in range(2))
    require(first != second)
    pid_a, pid_b = pid(a), pid(b)
    held = []
    try:
        for conn, key in ((a, first), (b, second)):
            require(conn.scalar(text("SELECT pg_try_advisory_lock(:key)"), dict(key=key)))
            held.append((conn, key))
        require(observed(a, pid_b, second) and observed(b, pid_a, first))
    finally:
        for conn, key in reversed(held):
            require(conn.scalar(text("SELECT pg_advisory_unlock(:key)"), dict(key=key)))
    require(not observed(a, pid_b, second) and not observed(b, pid_a, first)
            and pid_a == pid(a) and pid_b == pid(b))


def deploy(runtime, environment, *, handoff=False):
    runtime.exec_driver_sql("SET TRANSACTION READ ONLY")
    pre = inspect(runtime, environment)
    require(pre.binding and pre.binding["dedicated"])
    role = runtime.scalar(text("SELECT session_user"))
    url = credential()
    engine = create_engine(url, poolclass=NullPool, connect_args=dict(connect_timeout=10), hide_parameters=True)
    try:
        with engine.connect() as conn:
            same_database(conn, runtime)
            owner = conn.scalar(text("SELECT session_user"))
            require(owner == url.username and owner != role, "permission")
            conn.exec_driver_sql("SET LOCAL lock_timeout='30s'")
            conn.exec_driver_sql("SELECT pg_advisory_xact_lock(1095782476,1)")
            same_database(conn, runtime)
            target = inspect(conn, environment)
            confirmed = inspect(runtime, environment)
            require(target.binding == confirmed.binding == pre.binding and confirmed.route == pre.route
                    and target.owner == confirmed.owner)
            check_role(conn, owner, role, environment)
            dbid = migrate(conn, target, target.binding, role)
            same_database(conn, runtime)
            conn.commit()
            persist(target, target.binding, dbid)
            actual = inspect(runtime, environment)
            actual.validate(runtime)
            if handoff:
                from app.db.startup.handoff import offer
                offer(conn, role, actual)
    finally:
        engine.dispose()
