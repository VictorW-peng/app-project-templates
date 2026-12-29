"""Migrate a confirmed PostgreSQL application domain in one locked transaction."""
import json
import os
from pathlib import Path
import sys
import tempfile
from uuid import uuid4

from alembic import command
from sqlalchemy import Connection, text

from app.core.config import get_settings
from app.db.startup.streams import current, plans
from app.db.startup.target import HERE, Target, inspect, read_json, require


def approve(target: Target) -> dict:
    if target.binding:
        return target.binding
    require(sys.stdin.isatty() and os.getenv("STARTUP_MACHINE_RESULT") != "1" and target.environment != "production", "target")
    endpoint = f'{target.route["server_addr"]}:{target.route["server_port"]}'
    endpoint = target.owner["instance_id"] if target.owner else endpoint
    prompt = f"Confirm dedicated database {target.database} at {target.route['server_addr']}:{target.route['server_port']}, OID {target.route['database_oid']}, {target.project} ({target.environment}), app. Type yes: "
    require(input(prompt) == "yes")
    return dict(format=1, project_id=target.project, environment=target.environment,
                database_name=target.database, instance_id=endpoint, dedicated=True,
                approved_routes=[target.route], domains=["application"])


def persist(target: Target, binding: dict, dbid: str) -> None:
    if dbid and target.binding and target.binding.get("database_id") == dbid:
        return
    path = target.file
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as f:
        tmp = Path(f.name)
        json.dump({**binding, "database_id": dbid} if dbid else binding, f)
        f.flush()
        os.fsync(f.fileno())
    try:
        if target.binding is None:
            os.link(tmp, path)
        else:
            require(read_json(path) == target.binding)
            if os.name == "posix":
                previous = path.stat(follow_symlinks=False)
                if previous.st_mode & 0o040:
                    require(previous.st_uid == os.geteuid() and not previous.st_mode & 0o7137, "permission")
                    os.chown(tmp, -1, previous.st_gid)
                    tmp.chmod(0o640)
            os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def preflight(target, approval):
    """Exercise same-directory replacement before any DDL, without touching an existing approval."""
    if "database_id" in approval:
        return
    path = target.file
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(not any(p.is_symlink() or p.is_junction() for p in path.parents))
    if target.binding:
        require(read_json(path) == approval and os.access(path, os.W_OK), "permission")
        if os.name == "posix":
            info = path.stat()
            require(info.st_uid == os.geteuid() and not info.st_mode & 0o7137, "permission")
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as a:
        stage = Path(a.name)
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as b:
            probe = Path(b.name)
        try:
            os.replace(stage, probe)
        finally:
            probe.unlink(missing_ok=True)
    finally:
        stage.unlink(missing_ok=True)
    if not target.binding:
        persist(target, approval, None)


def migrate(conn: Connection, target: Target, approval: dict, runtime: str) -> str:
    role = conn.scalar(text("SELECT session_user"))
    streams = plans()
    versions = current(conn, target, streams, runtime)
    for plan in streams:
        plan.config(conn)
        if plan.name == "business":
            ordered = list(plan.releases)
            start = ordered.index(versions[plan.name]) + 1 if versions[plan.name] else 0
            for v in ordered[start:] or [plan.head]:
                require(streams[0].head in plan.releases[v]["framework"], "history")
    if target.domain:
        require(target.domain["application_role"] == role == runtime, "permission")
    if target.owner:
        require(target.owner["instance_id"] == approval["instance_id"])
        dbid = str(target.owner["database_id"])
    else:
        dbid = str(uuid4())
        conn.exec_driver_sql((HERE / "project-meta.sql").read_text(encoding="utf-8"),
                             execution_options={"no_parameters": True})
        conn.execute(text("""
            INSERT INTO project_meta.database_owner(project_id,environment,instance_id,database_name,database_id)
            VALUES (:project,:environment,:instance,current_database(),CAST(:id AS uuid))
        """), dict(project=target.project, environment=target.environment, instance=approval["instance_id"], id=dbid))
    if not target.domain:
        conn.execute(text("""
            SELECT project_meta.approve_domain('app','python-backend','application','alembic')
        """))
    if not conn.scalar(text("SELECT 1 FROM pg_namespace WHERE nspname='app'")):
        conn.exec_driver_sql("CREATE SCHEMA app")
    for plan in streams:
        version = versions[plan.name]
        if version == plan.head:
            continue
        deps = plan.dependencies(plan.head)
        conn.execute(text("""
            SELECT project_meta.begin_stream('app',:name,'app',:history,:first,:current,
                                             :head,:requires,CAST(:objects AS jsonb))
        """), dict(name=plan.name, history=plan.history, first=next(iter(plan.releases)), current=version,
                   head=plan.head, requires=json.dumps(deps) if deps else None,
                   objects=json.dumps(plan.objects(plan.head))))
        command.upgrade(plan.config(conn), plan.head)
        require(conn.execute(text(f"SELECT version_num FROM app.{plan.history}")).scalar_one() == plan.head, "history")
        conn.execute(text("SELECT project_meta.finish_stream('app',:name,:head)"),
                     dict(name=plan.name, head=plan.head))
    require(current(conn, inspect(conn, target.environment), streams, runtime)
            == {s.name: s.head for s in streams}, "history")
    return dbid


def prepare(conn: Connection, environment: str, *, explicit=False, startup=False):
    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
    pre = inspect(conn, environment)
    conn.rollback()
    if startup or explicit:
        require(pre.binding, "target")
    approval = approve(pre)
    mode = get_settings().database_migration_mode
    require(mode in {"auto", "validate"}, "permission")
    if not explicit and mode == "validate":
        conn.exec_driver_sql("SET TRANSACTION READ ONLY")
        if startup or "database_id" in approval:
            pre.validate(conn)
        else:
            from app.db.startup.streams import validate
            require(pre.owner and pre.domain, "history")
            validate(conn, pre)
            preflight(pre, approval)
            checked = inspect(conn, environment)
            require(checked.binding == approval and checked.route == pre.route and checked.owner == pre.owner)
            validate(conn, checked)
            persist(checked, approval, str(checked.owner["database_id"]))
        return
    require(approval["dedicated"], "permission")
    if startup:
        require("database_id" in approval, "target")
    with conn.begin():
        conn.exec_driver_sql("SET LOCAL lock_timeout='30s'")
        conn.exec_driver_sql("SELECT pg_advisory_xact_lock(1095782476,1)")
        target = inspect(conn, environment)
        require(pre.route == target.route and (not pre.owner or pre.owner == target.owner))
        require(pre.binding == target.binding, "target")
        preflight(target, approval)
        target = inspect(conn, environment)
        require(target.binding == approval and target.route == pre.route)
        if not target.owner or not conn.scalar(text("SELECT to_regnamespace('app')")):
            require(conn.scalar(text("SELECT has_database_privilege(current_database(), 'CREATE')")), "permission")
        dbid = migrate(conn, target, approval, conn.scalar(text("SELECT session_user")))
    persist(target, approval, dbid)
    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
    inspect(conn, environment).validate(conn)
