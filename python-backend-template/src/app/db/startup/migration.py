"""Migrate a confirmed PostgreSQL application domain in one locked transaction."""
import json
import os
from pathlib import Path
import sys
import tempfile
from uuid import uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, text

from app.db.startup.target import HERE, Target, inspect, read_json, require

HEAD = "003"


def approve(target: Target) -> dict:
    if target.binding:
        return target.binding
    require(sys.stdin.isatty() and target.environment != "production", "target")
    endpoint = f'{target.route["server_addr"]}:{target.route["server_port"]}'
    prompt = f"Confirm dedicated database {target.database} at {endpoint}, {target.project} ({target.environment}), app. Type yes: "
    require(input(prompt) == "yes")
    return dict(format=1, project_id=target.project, environment=target.environment,
                database_name=target.database, instance_id=endpoint, dedicated=True,
                approved_routes=[target.route], domains=["application"])


def persist(target: Target, binding: dict, dbid: str) -> None:
    if target.binding and target.binding.get("database_id") == dbid:
        return
    path = target.file
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as f:
        tmp = Path(f.name)
        json.dump({**binding, "database_id": dbid}, f)
    try:
        if target.binding is None:
            os.link(tmp, path)
        else:
            require(read_json(path) == target.binding)
            os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def manifest(version):
    if not version:
        return []
    require(version in {"001", "002", HEAD}, "history")
    return json.loads((HERE / ("objects-001.json" if version == "001" else "objects-002.json")).read_text())


def catalog(target: Target, version):
    expected = {(o["kind"], o["object_name"], o["parent_name"]) for o in manifest(version)}
    if version:
        expected.update({("table", "alembic_version", ""), ("index", "alembic_version_pkc", ""),
                         ("constraint", "alembic_version_pkc", "alembic_version")})
    actual = {(o["kind"], o["object_name"], o["parent_name"]) for o in target.objects
              if o["schema_name"] == "app"}
    require(expected == actual, "history")


def current(conn: Connection, target: Target):
    stream = target.streams.get("framework")
    require(not set(target.streams) - {"framework"}, "history")
    if not stream:
        catalog(target, None)
        return None
    require(stream["history_schema"] == "app" and stream["history_table"] == "alembic_version"
            and stream["state"] == "ready" and stream["baseline"] == "001", "history")
    version = conn.execute(text("SELECT version_num FROM app.alembic_version")).scalar_one()
    require(version == stream["revision"], "history")
    catalog(target, version)
    return version


def migrate(conn: Connection, target: Target, approval: dict, runtime: str) -> str:
    role = conn.scalar(text("SELECT session_user"))
    version = current(conn, target)
    if target.domain:
        require(target.domain["migration_role"] == role and target.domain["runtime_role"] == runtime, "permission")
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
            SELECT project_meta.approve_domain('app','python-backend','application','alembic',:migration,:runtime)
        """), dict(migration=role, runtime=runtime))
    if version == HEAD:
        return dbid
    if version is None and not conn.scalar(text("SELECT 1 FROM pg_namespace WHERE nspname='app'")):
        conn.exec_driver_sql("CREATE SCHEMA app")
    conn.execute(text("""
        SELECT project_meta.begin_stream('app','framework','app','alembic_version','001',:current,
                                         :head,NULL,CAST(:objects AS jsonb))
    """), dict(current=version, head=HEAD, objects=json.dumps(manifest(HEAD))))
    config = Config()
    config.set_main_option("script_location", str(HERE / "framework").replace("%", "%%"))
    config.attributes["connection"] = conn
    command.upgrade(config, HEAD)
    require(conn.execute(text("SELECT version_num FROM app.alembic_version")).scalar_one() == HEAD, "history")
    catalog(inspect(conn, target.environment), HEAD)
    conn.execute(text("SELECT project_meta.finish_stream('app','framework',:head)"), dict(head=HEAD))
    return dbid


def prepare(conn: Connection, environment: str):
    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
    pre = inspect(conn, environment)
    conn.rollback()
    approval = approve(pre)
    mode = os.getenv("DATABASE_MIGRATION_MODE", "auto" if environment == "local" and approval["dedicated"] else "validate")
    if mode == "validate":
        conn.exec_driver_sql("SET TRANSACTION READ ONLY")
        pre.validate(conn)
        return
    require(mode == "auto" and environment != "production" and approval["dedicated"], "permission")
    with conn.begin():
        conn.exec_driver_sql("SET LOCAL lock_timeout='30s'")
        conn.exec_driver_sql("SELECT pg_advisory_xact_lock(1095782476,1)")
        target = inspect(conn, environment)
        require(pre.route == target.route and (not pre.owner or pre.owner == target.owner))
        dbid = migrate(conn, target, approval, conn.scalar(text("SELECT session_user")))
    persist(target, approval, dbid)
    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
    inspect(conn, environment).validate(conn)
