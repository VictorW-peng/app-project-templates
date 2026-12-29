"""Exercise real application commands with a synthetic peer on assigned PG17 fixtures only."""
import json
import re
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile

import psycopg

from check_database import ROOT

RESOURCES = ROOT / "python-backend-template/src/app/db/startup"
REVIEW = json.loads((RESOURCES / "reviewed.json").read_bytes())
AGENT_HEAD = next(reversed(REVIEW["agent_app"]))
BUSINESS = "fixture_domain"
HISTORY = [r for r in REVIEW["agent_app"][AGENT_HEAD] if r[2].startswith("alembic_version")]
OBJECTS = json.loads(json.dumps(HISTORY).replace("agent_app.", BUSINESS + ".")) + [
    ["table", "", "orders", ["r", "p", False, False, [["amount", "integer", True, "", "", None, "-"]]]]]
MANIFEST = {BUSINESS: {"001": dict(baseline="001", objects=OBJECTS, requires_framework=[AGENT_HEAD])}}


def register(conn, schema, baseline, revision, rows, deps=None):
    # Build a test-only peer from the checked-in review inputs, never from target database data.
    conn.execute(f"CREATE SCHEMA IF NOT EXISTS {schema}")
    conn.execute("SELECT project_meta.approve_domain(%s,'agent',%s,'alembic')", (schema, schema))
    objects = [dict(kind=k, parent_name=p, object_name=n) for k, p, n, _ in rows
               if n not in ("alembic_version", "alembic_version_pkc")]
    conn.execute("SELECT project_meta.begin_stream(%s,%s,%s,'alembic_version',%s,NULL,%s,%s,%s::jsonb)",
                 (schema, schema, schema, baseline, revision, deps, json.dumps(objects)))
    for kind, _, name, definition in rows:
        if kind == "sequence":
            conn.execute(f"CREATE SEQUENCE {schema}.{name}")
    for kind, _, name, definition in rows:
        if kind == "table":
            columns = [f'"{key}" {dtype}' + (f" DEFAULT {default}" if default else "") +
                       (" NOT NULL" if required else "")
                       for key, dtype, required, _, _, default, _ in definition[-1]]
            conn.execute(f"CREATE TABLE {schema}.{name} (" + ", ".join(columns) + ")")
    constraints = set()
    for kind, parent, name, definition in rows:
        if kind == "sequence":
            conn.execute(f"ALTER SEQUENCE {schema}.{name} OWNED BY {definition[-2]}.{definition[-1]}")
        if kind == "constraint":
            constraints.add(name)
            definition = list(definition)
            definition[0] = re.sub(r"\((\w+)\)::text <> ALL \(\(ARRAY\[(.*?)\]\)::text\[\]\)", r"\1 NOT IN (\2)", definition[0])
            expression = re.sub(r'\(([\w"]+)\)::text = ANY \(\(ARRAY\[(.*?)\]\)::text\[\]\)',
                                r"\1 IN (\2)", definition[0])
            conn.execute(f'ALTER TABLE {schema}.{parent} ADD CONSTRAINT "{name}" {expression}')
    for kind, _, name, definition in rows:
        if kind == "index" and name not in constraints:
            conn.execute(definition[0])
    conn.execute(f"INSERT INTO {schema}.alembic_version VALUES (%s)", (revision,))
    conn.execute("SELECT project_meta.finish_stream(%s,%s,%s)", (schema, schema, revision))
    query = (RESOURCES / "reviewed.sql").read_text().replace("?", "%s")
    difference = conn.execute(query, (schema, json.dumps(rows))).fetchall()
    assert not difference, (schema, [r[0][:3] for r in difference[:4]])


def check(path, root):
    db = json.loads(path.read_bytes())
    name = db["database"]
    assert name == path.stem and name in {"app_revpeerj", "app_revpeerp", "app_revagtj", "app_revagtp"}
    assert db["host"] in {"127.0.0.1", "::1", "localhost"}
    java = name.endswith("j")
    peer_first = "agt" in name
    base = ROOT / ("java-backend-template" if java else "python-backend-template")
    shutil.copy(base / "startup.json", root)
    target = root / "approval.json"
    route = {k: db[k] for k in ("host", "port", "server_addr", "server_port", "database_oid")}
    approval = dict(format=1, project_id="quality-hub", environment="local", instance_id="fixture",
                    database_name=name, dedicated=True, domains=["application"], approved_routes=[route])
    env = dict(os.environ, APP_ENV="local", PROJECT_ID="quality-hub", CACHE_TYPE="database",
               TOKEN_SECRET=secrets.token_urlsafe(48), DATABASE_TARGET_FILE=str(target),
               PYTHONPATH=str(root / "src"), PYTHONUTF8="1", STARTUP_MACHINE_RESULT="1")
    env.update({"DATABASE_" + k.upper(): str(db[k]) for k in ("host", "port", "username", "password", "ssl_mode")})
    env["DATABASE_NAME"] = name
    if java:
        jar = base / "app-server/target/java-backend-template.jar"
        with ZipFile(jar) as source, ZipFile(root / "approved.jar", "w") as output:
            for info in source.infolist():
                data = source.read(info)
                if info.filename == "BOOT-INF/classes/db/agent-business.json":
                    data = json.dumps(MANIFEST).encode()
                output.writestr(info, data)
    else:
        shutil.copytree(base / "src", root / "src", ignore=shutil.ignore_patterns("__pycache__"))
        (root / "src/app/db/startup/agent-business.json").write_text(json.dumps(MANIFEST))

    def action(op, ok=True, approved=True):
        if java:
            cmd = [str(Path(os.environ["JAVA_HOME"]) / "bin/java.exe"), "-jar",
                   "approved.jar" if approved else str(jar), "--startup-action=" + op]
        else:
            cmd = [sys.executable, "-B", "-m", "app.bootstrap.database", op]
        result = subprocess.run(cmd, cwd=root, env=env if approved else env | {"PYTHONPATH": str(base / "src")},
                                capture_output=True, timeout=100)
        assert db["password"].encode() not in result.stdout + result.stderr
        assert (result.returncode == 0) == ok, (name, op, ok)

    with psycopg.connect(host=db["host"], port=db["port"], dbname=name, user=db["username"],
                         password=db["password"], sslmode=db["ssl_mode"], autocommit=True) as conn:
        assert conn.execute("""SELECT host(inet_server_addr()),inet_server_port(),oid
            FROM pg_database WHERE datname=current_database()""").fetchone() == (
            db["server_addr"], db["server_port"], db["database_oid"])
        existing = conn.execute("SELECT to_regnamespace('project_meta')").fetchone()[0]
        if not peer_first:
            conn.execute("CREATE SCHEMA IF NOT EXISTS fixture_domain")
            target.write_text(json.dumps(approval))
            action("db-inspect", False)
            approval["approved_empty_schemas"] = [BUSINESS]
        target.write_text(json.dumps(approval))
        if not peer_first:
            action("db-inspect", False, False)
            action("db-prepare")
        with conn.transaction():
            conn.execute("SELECT pg_advisory_xact_lock(1095782476,1)")
            if peer_first and not existing:
                conn.execute((RESOURCES / "project-meta.sql").read_text())
                conn.execute("""INSERT INTO project_meta.database_owner
                    (project_id,environment,instance_id,database_name,database_id)
                    VALUES ('quality-hub','local','fixture',current_database(),gen_random_uuid())""")
            if not conn.execute("SELECT 1 FROM project_meta.managed_domain WHERE schema_name='fixture_domain'").fetchall():
                for schema in ("agentscope", "agent_app"):
                    revisions = REVIEW[schema]
                    head = next(reversed(revisions))
                    register(conn, schema, next(iter(revisions)), head, revisions[head])
                deps = json.dumps([dict(schema_name="agent_app", stream_id="agent_app", revisions=[AGENT_HEAD])])
                register(conn, BUSINESS, "001", "001", OBJECTS, deps)
        action("db-inspect", False, False)
        action("db-prepare")
        action("db-validate")
        assert str(conn.execute("SELECT database_id FROM project_meta.database_owner").fetchone()[0]) == json.loads(target.read_bytes())["database_id"]
        if peer_first:
            conn.execute("UPDATE fixture_domain.alembic_version SET version_num='unknown'")
        else:
            conn.execute("CREATE TABLE fixture_domain.unreviewed (n integer)")
        action("db-validate", False)
        action("db-migrate", False)
        print(name, "registration, trusted approvals, drift refusal OK")


if __name__ == "__main__":
    scratch = ROOT / ".codex-temp"
    scratch.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=scratch, prefix="peer-") as tmp:
        try:
            check(Path(sys.argv[1]), Path(tmp))
        except psycopg.Error as error:
            sys.exit(f"{type(error).__name__} {error.sqlstate}")
