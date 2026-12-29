"""Only the specifically assigned disposable PostgreSQL fixtures may be used."""
from pathlib import Path
import json
import os
import secrets
import subprocess
import sys
import tempfile

import psycopg

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = {"app_java": "local", "app_python": "local", "app_presetj": "test",
            "app_presetp": "test", "app_autoj": "production", "app_autop": "production"}


def exercise(path, temp):
    db = json.loads(path.read_bytes())
    name = db["database"]
    assert name in FIXTURES and path.stem == name and db["host"] in {"localhost", "127.0.0.1", "::1"}
    env = FIXTURES[name]
    java = name.endswith(("java", "j"))
    base = ROOT / ("java-backend-template" if java else "python-backend-template")
    target = temp / "target.json"
    admin = temp / "admin.json"
    admin.write_text(json.dumps(dict(username="fixture", display_name="Test", password=secrets.token_urlsafe(28))))
    admin.chmod(0o600)
    route = {k: db[k] for k in ("host", "port", "server_addr", "server_port", "database_oid")}
    approval = dict(format=1, project_id="quality-hub", environment=env, instance_id="fixture",
                    database_name=name, dedicated=True, domains=["application"], approved_routes=[route])
    values = dict(os.environ, APP_ENV=env, PROJECT_ID="quality-hub", APP_NAME="quality-hub-backend",
                  AUTH_WEB_ORIGINS="https://example.invalid", CACHE_TYPE="database",
                  TOKEN_SECRET=secrets.token_urlsafe(48), DATABASE_TARGET_FILE=str(target),
                  PYTHONPATH=str(base / "src"), PYTHONUTF8="1", STARTUP_MACHINE_RESULT="1")
    values.update({"DATABASE_" + k.upper(): str(db[k]) for k in ("host", "port", "username", "password", "ssl_mode")})
    values["DATABASE_NAME"] = name
    with psycopg.connect(host=db["host"], port=db["port"], dbname=name, user=db["username"],
                         password=db["password"], sslmode=db["ssl_mode"], autocommit=True) as conn:
        conn.execute("SET default_transaction_read_only=on")
        assert conn.execute("""SELECT host(inet_server_addr()),inet_server_port(),oid
            FROM pg_database WHERE datname=current_database()""").fetchone() == (
                db["server_addr"], db["server_port"], db["database_oid"])

        def count():
            return conn.execute((ROOT / "python-backend-template/src/app/db/startup/inventory.sql").read_text()).fetchall()

        def call(action, ok=True, **overrides):
            if java:
                command = [str(Path(os.environ["JAVA_HOME"]) / "bin" / ("java.exe" if os.name == "nt" else "java")),
                           "-jar", "app-server/target/java-backend-template.jar",
                           "--startup-action=" + action]
            else:
                command = [str(base / ".venv-windows/Scripts/python.exe"), "-B", "-m",
                           "app.bootstrap.database", action]
            proc = subprocess.run(command, env=values | overrides, cwd=base, capture_output=True, timeout=120)
            log = proc.stdout + proc.stderr
            assert db["password"].encode() not in log
            if (proc.returncode == 0) != ok:
                raise AssertionError((action, "unexpected success" if proc.returncode == 0 else "blocked"))
            print(name, action, "ok" if ok else "rejected", flush=True)

        empty = not count()
        call("db-prepare", False)
        target.write_text(json.dumps(approval))
        target.chmod(0o400)
        try:
            call("db-migrate", False)
        finally:
            target.chmod(0o600)
        if empty:
            call("db-validate", False)
            if env != "local":
                call("db-prepare", False)
            # A directory where the binding is expected is never a writable binding.
            call("db-migrate", False, DATABASE_TARGET_FILE=str(temp))
            assert not count()
        call("db-prepare" if env == "local" else "db-migrate")
        bound = target.read_bytes()
        binding = json.loads(bound)
        assert str(conn.execute("SELECT database_id FROM project_meta.database_owner").fetchone()[0]) == binding["database_id"]
        call("db-validate")
        call("admin-init", FIRST_ADMIN_FILE=str(admin))
        call("admin-init", FIRST_ADMIN_FILE=str(temp / "missing"))
        target.write_text(json.dumps(approval))
        call("db-prepare", DATABASE_MIGRATION_MODE="auto")
        assert json.loads(target.read_bytes()) == binding
        prior = target.stat().st_mtime_ns
        target.chmod(0o400)
        try:
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(2) as pool:
                list(pool.map(lambda _: call("db-prepare", DATABASE_MIGRATION_MODE="auto"), range(2)))
        finally:
            target.chmod(0o600)
        assert target.stat().st_mtime_ns == prior
        call("db-prepare", DATABASE_MIGRATION_MODE="validate")
        call("db-migrate", False, DATABASE_MIGRATION_MODE="disabled")
        call("prepare", DATABASE_MIGRATION_MODE="disabled")
        for mutation in ({"format": 2}, {"database_id": "40000000-0000-4000-8000-000000000001"},
                         {"approved_routes": [dict(route, database_oid=1)]},
                         {"approved_empty_schemas": ["project_meta"]}):
            target.write_text(json.dumps(binding | mutation))
            call("db-validate", False)
        assert conn.execute("SELECT count(*) FROM project_meta.revision_stream WHERE state!='ready'").fetchone() == (0,)


if __name__ == "__main__":
    temp = ROOT / ".codex-temp"
    temp.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=temp, prefix="v2-check-") as directory:
        try:
            exercise(Path(sys.argv[1]), Path(directory))
        except psycopg.Error as exc:
            sys.exit(type(exc).__name__)
