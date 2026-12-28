"""Test the same short job and production preflight as Web without serving HTTP."""
import argparse
import json
import os
import atexit
import select
import socket
import socketserver
import threading
import tempfile
from pathlib import Path
import subprocess

from sqlalchemy.engine import URL

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
parser.add_argument("credentials", type=Path)
parser.add_argument("--forward", action="store_true")
args = parser.parse_args()
config = json.loads(args.credentials.read_text())
java = "java" in args.directory.name
role = config["runtime"]
host, port, db = (config[k] for k in ("host", "port", "database"))
target = args.directory.resolve() / ".runtime" / "targets" / (args.credentials.stem + ".json")
project = "handoff-test"
if not target.exists():
    target.parent.mkdir(exist_ok=True, parents=True)
    with target.open("x", encoding="utf-8") as file:
        json.dump(dict(format=1, project_id=project, environment="production", database_name=db,
                       instance_id="isolated-test", dedicated=True, domains=["application"],
                       approved_routes=[dict(host=host, port=port, server_addr=host, server_port=port,
                                             database_oid=config["database_oid"])]), file)
env = {k:v for k,v in os.environ.items() if k.upper() in {
    "SYSTEMROOT","PATH","OS","TEMP","TMP","PATHEXT","JAVA_HOME","USERPROFILE","HOME"}}
if args.forward:
    assert host == "127.0.0.1"
    upstream = (host, port)

    class Relay(socketserver.BaseRequestHandler):
        def handle(self):
            with socket.create_connection(upstream, timeout=20) as server:
                while True:
                    readable, _, _ = select.select([self.request, server], [], [], 90)
                    if not readable:
                        return
                    for sock in readable:
                        data = sock.recv(65536)
                        if not data:
                            return
                        (self.request if sock is server else server).sendall(data)

    relay = socketserver.ThreadingTCPServer((host, 0), Relay)
    relay.daemon_threads = True
    threading.Thread(target=relay.serve_forever, daemon=True).start()
    atexit.register(relay.server_close)
    atexit.register(relay.shutdown)
    port = relay.server_address[1]
    binding = json.loads(target.read_text())
    assert binding["database_id"]
    binding["approved_routes"].append({**binding["approved_routes"][0], "port":port})
    temporary = tempfile.TemporaryDirectory()
    atexit.register(temporary.cleanup)
    target = Path(temporary.name) / "approval.json"
    target.write_text(json.dumps(binding))
env.update(PROJECT_ID=project, DATABASE_TARGET_FILE=str(target), DATABASE_MIGRATION_MODE="auto")
if java:
    env.update(APP_ENV="production",DATABASE_URL=f"jdbc:postgresql://{host}:{port}/{db}",
               DATABASE_USERNAME=role["username"], DATABASE_PASSWORD=role["password"])
    def command(action):
        return [str(Path(env["JAVA_HOME"])/"bin/java.exe"),"-jar","app-server/target/java-backend-template.jar","--startup-action="+action]
else:
    url = URL.create("postgresql+psycopg", role["username"], role["password"], host, port, db)
    env.update(APP__ENV="production", AUTH__WEB_ORIGINS="https://app.invalid", DATABASE__URL=url.render_as_string(hide_password=False), PYTHONPATH="src")
    def command(action):
        return [str((args.directory/".venv-windows/Scripts/python.exe").resolve()),"-B","-m","app.bootstrap.database",action]


def refused(action, payload=b""):
    result = subprocess.run(command(action), cwd=args.directory, env=env, input=payload, capture_output=True, timeout=60)
    assert result.returncode == 1


refused("db-handoff")
refused("db-receive")
job_env = {**env, "DATABASE_MIGRATION_CREDENTIAL_FILE":str(args.credentials.with_suffix(".credential.json").resolve())}
with subprocess.Popen(command("db-handoff"),cwd=args.directory,env=job_env,stdout=subprocess.PIPE,stderr=subprocess.PIPE) as job:
    message = job.stdout.readline()
    if not message.startswith(b"handoff "):
        output = job.communicate(timeout=90)
        print("job exit", job.returncode, "unexpected stdout", bool(message),
              [code for code in ("config","permission","history","execution","target","admin")
               if ("("+code+")").encode() in output[1]])
        raise AssertionError("No migration handoff")
    fields = message.split()
    assert fields[5] == (b"framework=4" if java else b"framework=004")
    refused("db-receive",message.replace(fields[5],b"framework=wrong")+b"done\n")
    with subprocess.Popen(command("db-receive"),cwd=args.directory,env=env,stdin=subprocess.PIPE,
                          stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as app:
        app.stdin.write(message)
        app.stdin.flush()
        assert job.wait(timeout=80) == 0
        app.stdin.write(b"done\n")
        app.stdin.close()
        assert app.wait(timeout=60) == 0
refused("db-receive",message+b"done\n")
print("Missing secret, missing handoff and replay refused. Fresh production handoff OK.")
