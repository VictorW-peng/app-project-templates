"""Opt-in checks against the caller's assigned, isolated PostgreSQL database only."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

from psycopg import connect
from sqlalchemy.engine import URL


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("credentials", type=Path)
    parser.add_argument("action")
    parser.add_argument("result", type=int)
    parser.add_argument("--runtime", action="store_true")
    parser.add_argument("--bind", action="store_true")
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
    target = args.directory.resolve() / ".runtime" / "targets" / "local.json"
    env.update(PROJECT_ID=project, DATABASE_TARGET_FILE=str(target))
    if java:
        env.update(DATABASE_URL=f"jdbc:postgresql://{host}:{port}/{db}", DATABASE_USERNAME=role["username"],
                   DATABASE_PASSWORD=role["password"], TOKEN_SECRET=os.urandom(32).hex())
    else:
        url = URL.create("postgresql+psycopg", role["username"], role["password"], host, port, db)
        env["DATABASE__URL"] = url.render_as_string(hide_password=False)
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
        result = subprocess.run([*command, args.action, "local"], cwd=args.directory, env=env,
                                capture_output=True, timeout=300)
        assert role["password"].encode() not in result.stdout + result.stderr
        if args.action in {"db-inspect", "db-validate"} or args.result != 0:
            assert state() == before, "unexpected schema change"
        print(name, args.action, "exit", result.returncode, "objects", len(before), "->", len(state()))
        assert result.returncode == args.result


if __name__ == "__main__":
    run()
