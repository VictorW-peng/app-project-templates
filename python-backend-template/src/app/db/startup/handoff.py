"""A fresh deployment job must prove its database login over the private pipe."""
import os
import secrets
import sys
import time

from sqlalchemy import text

from app.core.config import get_settings
from app.db.startup.streams import heads
from app.db.startup.target import inspect, require

RESPONSE = 1 << 61


def held(conn, key, role):
    # A transaction can cache pg_stat_activity before the receiving session exists.
    conn.exec_driver_sql("SELECT pg_catalog.pg_stat_clear_snapshot()")
    return conn.scalar(text("""
        SELECT 1 FROM pg_catalog.pg_locks l JOIN pg_catalog.pg_stat_activity a ON l.pid=a.pid
        WHERE l.locktype='advisory' AND l.mode='ExclusiveLock' AND l.granted AND l.objsubid=1
          AND l.database=(SELECT oid FROM pg_database WHERE datname=current_database())
          AND l.classid::bigint=:high AND l.objid::bigint=:low AND a.usename::text=:role
    """), dict(high=key >> 32, low=key & 0xffffffff, role=role))


def offer(job, role, target):
    key = secrets.randbelow(RESPONSE - 1) + 1
    require(job.scalar(text("SELECT pg_try_advisory_lock(:key)"), dict(key=key)), "permission")
    try:
        print(f'handoff python-backend {target.project} production {target.owner["database_id"]} {heads()} {key}', flush=True)
        for _ in range(600):
            if held(job, key + RESPONSE, role):
                return
            time.sleep(.1)
        require(False, "permission")
    finally:
        require(job.scalar(text("SELECT pg_advisory_unlock(:key)"), dict(key=key)), "permission")


def receive(runtime, environment):
    require(not sys.stdin.isatty() and environment == "production"
            and get_settings().database_migration_mode == "auto"
            and "DATABASE_MIGRATION_CREDENTIAL_FILE" not in os.environ, "permission")
    line = sys.stdin.readline(256)
    require(line.startswith("handoff "), "permission")
    runtime.exec_driver_sql("SET TRANSACTION READ ONLY")
    target = inspect(runtime, environment)
    target.validate(runtime)
    prefix = f'handoff python-backend {target.project} production {target.owner["database_id"]} {heads()} '
    require(line.startswith(prefix), "permission")
    key = int(line.removeprefix(prefix))
    owner = target.domain["migration_role"]
    require(0 < key < RESPONSE and held(runtime, key, owner), "permission")
    require(runtime.scalar(text("SELECT pg_try_advisory_xact_lock(:key)"), dict(key=key + RESPONSE)), "permission")
    require(sys.stdin.readline(16).strip() == "done" and not held(runtime, key, owner), "permission")
    inspect(runtime, environment).validate(runtime)
