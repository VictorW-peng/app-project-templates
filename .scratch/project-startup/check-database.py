"""Opt-in checks against the caller's assigned, isolated PostgreSQL database only."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import secrets
import shutil
import socket
import httpx

from psycopg import connect
from sqlalchemy.engine import URL


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("credentials", type=Path)
    parser.add_argument("action")
    parser.add_argument("result", type=int)
    parser.add_argument("--migration-file", type=Path)
    parser.add_argument("--runtime", action="store_true")
    parser.add_argument("--bind", action="store_true")
    parser.add_argument("--login", action="store_true")
    parser.add_argument("--management", action="store_true")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--admin", choices=["pending","ready"])
    args = parser.parse_args()
    config = json.loads(args.credentials.read_text(encoding="utf-8"))
    role = config["runtime" if args.runtime else "migration"]
    java = "java" in args.directory.name
    name = "java-backend" if java else "python-backend"
    env = {k: v for k, v in os.environ.items() if k.upper() in {
        "SYSTEMROOT", "PATH", "OS", "USERPROFILE", "TEMP", "TMP", "JAVA_HOME", "PATHEXT",
        "HOME", "PROGRAMFILES", "LOCALAPPDATA", "APPDATA", "MAVEN_ARGS"}}
    host, port, db = (config[k] for k in ("host", "port", "database"))
    project = "test-startup"
    target = args.directory.resolve() / ".runtime" / "targets" / (args.credentials.stem + ".json")
    env.update(PROJECT_ID=project, DATABASE_TARGET_FILE=str(target))
    if args.runtime:
        env["DATABASE_MIGRATION_MODE"] = "validate"
    if args.migration_file:
        assert args.runtime
        env["DATABASE_MIGRATION_CREDENTIAL_FILE"] = str(args.migration_file.resolve())
        env["DATABASE_MIGRATION_MODE"] = "validate"
    if java:
        env.update(DATABASE_URL=f"jdbc:postgresql://{host}:{port}/{db}", DATABASE_USERNAME=role["username"],
                   DATABASE_PASSWORD=role["password"], TOKEN_SECRET=os.urandom(32).hex())
    else:
        url = URL.create("postgresql+psycopg", role["username"], role["password"], host, port, db)
        env["DATABASE__URL"] = url.render_as_string(hide_password=False)
    if java and os.name == "nt":
        env["MAVEN_ARGS"] = "--offline --settings .mvn/maven-settings.xml"
    if args.login:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            web_port = sock.getsockname()[1]
        env["SERVER_PORT" if java else "SERVER__PORT"] = str(web_port)
        env["SERVER_ADDRESS" if java else "SERVER__HOST"] = "127.0.0.1"
    with connect(host=host, port=port, dbname=db, user=role["username"], password=role["password"],
                 autocommit=True) as conn:
        def state():
            return conn.execute("SELECT oid, relname FROM pg_class WHERE relnamespace NOT IN "
                                "(SELECT oid FROM pg_namespace WHERE nspname LIKE 'pg_%' "
                                "OR nspname='information_schema') ORDER BY oid").fetchall()
        before = state()
        if args.bind and not target.exists():
            target.parent.mkdir(exist_ok=True, parents=True)
            with target.open("x", encoding="utf-8") as file:
                json.dump(dict(format=1, project_id=project, environment="local", database_name=db,
                               instance_id="isolated-test", dedicated=True, domains=["application"],
                               approved_routes=[dict(host=host, port=port, server_addr=host, server_port=port,
                                                     database_oid=config["database_oid"])]), file)
        command = (["pwsh", "-NoProfile", "-File", "service.ps1"] if sys.platform == "win32"
                   else ["bash", "service.sh"])
        with tempfile.TemporaryDirectory() as one_time:
            password = secrets.token_urlsafe(24)
            if args.action in {"admin-init", "prepare"}:
                file = Path(one_time) / "input.json"
                with file.open("x", encoding="utf-8") as handle:
                    json.dump(dict(username="first", display_name="First", password=password), handle)
                env["FIRST_ADMIN_FILE"] = str(file)
            flags = (["-Json"] if os.name == "nt" else ["--json"]) if args.json else []
            result = subprocess.run([*command, args.action, "local", *flags], cwd=args.directory, env=env,
                                    capture_output=True, timeout=300)
            assert password.encode() not in result.stdout + result.stderr
        assert config["migration"]["password"].encode() not in result.stdout + result.stderr
        assert role["password"].encode() not in result.stdout + result.stderr
        if args.json:
            assert len(result.stdout.splitlines()) == 1 and not result.stderr
            payload = json.loads(result.stdout)
            assert payload["phase"] == args.action and payload["environment"] == "local"
            assert payload["service"] == name and payload["protocol"] == 1
            assert payload["status"] in (("ok","pending") if args.result == 0 else ("blocked","failed"))
            if args.admin:
                assert payload["adminState"] == args.admin
            schema = Path(__file__).resolve().parents[3]/"project-initializer/docs/startup/result.schema.json"
            validation = subprocess.run([shutil.which("python"),"-B","-c",
                "import json,jsonschema,sys;jsonschema.validate(json.load(sys.stdin),json.load(open(sys.argv[1])))",
                str(schema)], input=result.stdout, capture_output=True)
            assert validation.returncode == 0, "JSON schema validation failed"
        if b"Database action blocked" in result.stdout + result.stderr:
            for code in (b"permission", b"config", b"execution", b"history", b"target", b"admin"):
                if b"(" + code + b")" in result.stdout + result.stderr:
                    print("Blocked:", code.decode())
        if args.action in {"db-inspect", "db-validate"} or args.result != 0:
            assert state() == before, "unexpected schema change"
        print(name, args.action, "exit", result.returncode, "objects", len(before), "->", len(state()))
        assert result.returncode == args.result
        if args.runtime and args.result == 0 and args.action == "db-migrate":
            schema = "public" if java else "app"
            audit = "sys_oper_log" if java else "sys_access_audit"
            assert not conn.execute("SELECT has_database_privilege(current_database(),'CREATE')").fetchone()[0]
            assert not conn.execute("SELECT has_schema_privilege(%s, 'CREATE')", (schema,)).fetchone()[0]
            assert conn.execute("SELECT has_table_privilege(%s,'INSERT')", (schema+"."+audit,)).fetchone()[0]
            assert not conn.execute("SELECT has_table_privilege(%s,'UPDATE,DELETE,TRUNCATE')", (schema+"."+audit,)).fetchone()[0]
            assert not conn.execute("SELECT has_table_privilege('project_meta.managed_domain','UPDATE,INSERT,DELETE')").fetchone()[0]
            print("Runtime DDL, audit and metadata permissions OK")
        if not args.login:
            return
        assert args.action == "prepare"
        env.pop("FIRST_ADMIN_FILE", None)
        def control(*parameters):
            result = subprocess.run([*command,*parameters], cwd=args.directory, env=env, capture_output=True, timeout=420)
            print(parameters[0], result.returncode, flush=True)
            assert role["password"].encode() not in result.stdout + result.stderr
            assert result.returncode == 0
        control("admin-init", "local")
        try:
            control("start", "local")
            with httpx.Client(base_url=f"http://127.0.0.1:{web_port}/api/auth/", trust_env=False, timeout=30) as web:
                auth = web.post("login", json={"username":"first","password":password})
                assert auth.status_code == 200
                assert auth.json()["user"]["id"] == 1
                web.headers.update({"Authorization": "Bearer " + auth.json()["access_token"]})
                assert web.get("me").status_code == 200
                if args.management:
                    origin = f"http://127.0.0.1:{web_port}/api"
                    roles = origin + "/admin/roles"
                    members = origin + "/admin/members"
                    code = "business:example:query"
                    def ok(response):
                        assert response.status_code == 200, response.status_code
                        return response.json()["data"]
                    item = ok(web.post(roles, json=dict(name="Probe", key="reader", permissions=[code])))
                    worker = dict(username="worker", password=secrets.token_urlsafe(16))
                    ok(web.post(members, json=dict(**worker, display_name="Probe", role_ids=[item["id"]])))
                    with httpx.Client(base_url=origin + "/", trust_env=False, timeout=30) as member:
                        session = member.post("auth/login", json=worker)
                        assert session.status_code == 200
                        member.headers.update({"Authorization":"Bearer " + session.json()["access_token"]})
                        assert member.get("business/example").status_code == 200
                        assert member.get("admin/members").status_code == 403
                        url = roles + "/" + str(item["id"]) + "/permissions"
                        assert web.put(url, json=dict(permissions=[])).status_code == 200
                        assert member.get("business/example").status_code == 403
                        assert member.post("auth/logout").status_code == 204
                    print("Grant, example, protected admin and immediate revocation OK")
                assert web.post("logout").status_code == 204
                assert web.get("me").status_code == 401
                print("login, me, logout and session revocation OK", flush=True)
        finally:
            control("stop")


if __name__ == "__main__":
    run()
