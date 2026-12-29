"""Run only with the designated loopback login fixtures. Never print process output or credentials."""
from http.client import HTTPConnection
from pathlib import Path
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time

from check_database import ROOT


def login(path, root):
    db = json.loads(path.read_bytes())
    assert db["database"] == path.stem and path.stem in {"app_loginj", "app_loginp", "app_revdisj", "app_revdisp"}
    assert db["host"] in {"127.0.0.1", "::1", "localhost"}
    java = path.stem.endswith("j")
    service = "java-backend" if java else "python-backend"
    base = ROOT / (service + "-template")
    shutil.copyfile(base / "startup.json", root / "startup.json")
    if java:
        shutil.copyfile(base / "app-server/target/java-backend-template.jar", root / "app.jar")
        cmd = [str(Path(os.environ["JAVA_HOME"]) / "bin" / ("java.exe" if os.name == "nt" else "java")),
               "-jar", "app.jar"]
        prepare = cmd + ["--startup-action=prepare"]
        health = "/api/actuator/health/readiness"
    else:
        shutil.copytree(base / "src", root / "src", ignore=shutil.ignore_patterns("__pycache__"))
        cmd = [sys.executable, "-B", "-m"]
        prepare = cmd + ["app.bootstrap.database", "prepare"]
        health = "/health/readiness"
    route = {k: db[k] for k in ("host", "port", "server_addr", "server_port", "database_oid")}
    target = root / ".startup/targets/local.json"
    target.parent.mkdir(parents=True)
    target.write_text(json.dumps(dict(format=1, project_id="quality-hub", environment="local",
                                      database_name=path.stem, instance_id="fixture", dedicated=True,
                                      domains=["application"], approved_routes=[route])))
    target.chmod(0o600)
    admin = root / "first-admin.json"
    user = dict(username="fixture", password=secrets.token_urlsafe(24))
    admin.write_text(json.dumps(dict(user, display_name="Fixture")))
    admin.chmod(0o600)
    env = dict(os.environ, PYTHONUNBUFFERED="1", PYTHONPATH=str(root / "src"), PYTHONUTF8="1", APP_ENV="local",
               PROJECT_ID="quality-hub", APP_NAME="quality-hub-backend", DATABASE_NAME=path.stem,
               CACHE_TYPE="database", TOKEN_SECRET=secrets.token_urlsafe(48), SCHEDULER_ENABLED="false")
    env.update({"DATABASE_" + k.upper(): str(db[k]) for k in ("host", "port", "username", "password", "ssl_mode")})
    env.pop("APP_ENV_FILE", None)
    managed_elsewhere = path.stem.startswith("app_revdis")
    if managed_elsewhere:
        import psycopg

        def action(name, ok=True, **extra):
            argv = prepare[:-1] + [("--startup-action=" if java else "") + name]
            r = subprocess.run(argv, cwd=root, env=env | extra, capture_output=True, timeout=120)
            assert db["password"].encode() not in r.stdout + r.stderr
            assert (r.returncode == 0) == ok, name
            return r.stdout

        with psycopg.connect(host=db["host"], port=db["port"], dbname=path.stem, user=db["username"],
                             password=db["password"], sslmode=db["ssl_mode"], autocommit=True) as connection:
            assert connection.execute("""SELECT host(inet_server_addr()),inet_server_port(),oid
                FROM pg_database WHERE datname=current_database()""").fetchone() == (
                db["server_addr"], db["server_port"], db["database_oid"])
            action("db-migrate")
            bound = json.loads(target.read_bytes())
            target.write_text(json.dumps({k: v for k, v in bound.items() if k != "database_id"}))
            unbound = target.read_bytes()
            env["DATABASE_MIGRATION_MODE"] = "validate"
            action("db-validate", False)
            assert target.read_bytes() == unbound
            action("db-prepare")
            assert json.loads(target.read_bytes()) == bound
            schema = "public" if java else "app"
            connection.execute(f"CREATE TABLE {schema}.external_fixture (id integer PRIMARY KEY)")
            action("db-validate", False)
            env["DATABASE_MIGRATION_MODE"] = "disabled"
            action("db-migrate", False)
            action("db-inspect")
            assert b"pending" in action("db-prepare").lower()
            assert b"pending" in action("db-validate").lower()
            action("admin-init" if java else "prepare", FIRST_ADMIN_FILE=str(admin))
            action("admin-init", FIRST_ADMIN_FILE=str(root / "absent.json"))
            assert b"ready" in action("db-prepare").lower()
            print(service, "binding recovery, external prepare and enrollment OK", flush=True)
    result = subprocess.run(prepare, cwd=root, env=env | {"FIRST_ADMIN_FILE": str(admin)},
                            capture_output=True, timeout=100)
    admin.unlink()
    assert result.returncode == 0 and db["password"].encode() not in result.stdout + result.stderr
    print(service, "prepared", flush=True)
    bound = target.read_bytes()
    target.chmod(0o400)
    for external in (False, True):
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        profile = dict(SERVER_HOST="127.0.0.1", SERVER_PORT=str(port), AUTH_COOKIE_PATH="/tools/api",
                       AUTH_WEB_ORIGINS="http://127.0.0.1:15010")
        if external:
            file = root / "selected.env"
            file.write_bytes("".join(f"{k}='{v}'\r\n" for k, v in profile.items()).encode())
            profile = dict(APP_ENV_FILE=str(file))
        args = cmd if java else cmd + ["uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)]
        with tempfile.TemporaryFile() as log:
            proc = subprocess.Popen(args, cwd=root, env=env | profile, stdout=log, stderr=subprocess.STDOUT)
            try:
                def request(method, url, payload=None, **headers):
                    connection = HTTPConnection("127.0.0.1", port, timeout=5)
                    try:
                        connection.request(method, url, json.dumps(payload) if payload else None,
                                           {"Content-Type": "application/json", **headers})
                        response = connection.getresponse()
                        return response, response.read()
                    finally:
                        connection.close()

                for _ in range(180):
                    if proc.poll() is not None:
                        raise AssertionError("unexpected early exit")
                    try:
                        ready, _ = request("GET", health)
                        if ready.status == 200:
                            break
                    except OSError:
                        pass
                    time.sleep(0.5)
                else:
                    raise AssertionError("readiness timeout")
                assert [ready.getheader("X-App-" + key) for key in ("Project", "Env", "Service")] == [
                    "quality-hub", "local", service]
                print(service, "ready", external, flush=True)
                headers = {"X-App-Client": "browser", "Origin": "http://127.0.0.1:15010"}
                response, body = request("POST", "/api/auth/login", user, **headers)
                assert response.status == 200 and "access_token" not in json.loads(body)
                cookie = response.getheader("Set-Cookie")
                assert "app_session_quality-hub-backend_local=" in cookie and "Path=/tools/api" in cookie
                headers["Cookie"] = cookie.split(";")[0]
                response, body = request("GET", "/api/auth/me", **headers)
                assert response.status == 200 and "admin" in json.loads(body)["user"]["roles"]
                assert request("POST", "/api/auth/logout", **headers)[0].status in (200, 204)
                assert request("GET", "/api/auth/me", **headers)[0].status == 401
                assert target.read_bytes() == bound
                print(service, "login, cookie path, me, logout, revocation OK", flush=True)
            finally:
                if proc.poll() is None:
                    proc.terminate()
                proc.wait(timeout=20)
                log.seek(0)
                output = log.read()
                if managed_elsewhere:
                    assert b"Version not verified" in output
                assert all(secret.encode() not in output for secret in (db["password"], user["password"], env["TOKEN_SECRET"]))
    target.chmod(0o600)


if __name__ == "__main__":
    temp = ROOT / ".codex-temp"
    temp.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=temp, prefix="login-") as folder:
        login(Path(sys.argv[1]), Path(folder))
