"""Direct Python CLI check using an approved runtime connection and disposable copy only."""
import json
import os
from pathlib import Path
import subprocess
import sys
from sqlalchemy.engine import URL

source = Path(sys.argv[1])
root = Path(sys.argv[2]).resolve()
assert root == (Path.cwd()/".codex-temp/project-startup-py").resolve()
override = root/".env.local.local"
assert not override.exists() and not (root/".env.private").exists()
data = json.loads(source.read_text())
role = data["runtime"]
env = {k: v for k,v in os.environ.items() if k.upper() in {"PATH","SYSTEMROOT","USERPROFILE","TEMP","TMP"}}
env.update(APP__ENV="local",PYTHONPATH="src")
target = root/".runtime/targets"/source.name
assert target.is_file()


def check(command, expected):
    result = subprocess.run([sys.executable,"-B",*command], env=env, cwd=root, capture_output=True, timeout=60)
    assert role["password"].encode() not in result.stderr+result.stdout
    assert result.returncode == expected


try:
    config = ["scripts/check_config.py","local"]
    dummy = "DATABASE__URL=postgresql+psycopg://qa:${x} #fixture@localhost/sample\n"
    for item in ("PROJECT_ID=\n","PROJECT_ID=bad name\n","DATABASE_TARGET_FILE=\n","PROJECT_ID=x\nPROJECT_ID=y\n"):
        override.write_text(dummy+item)
        check(config,1)
    override.write_text(dummy)
    check(config,0)
    url = URL.create("postgresql+psycopg",role["username"],role["password"],data["host"],data["port"],data["database"])
    env["DATABASE__URL"] = url.render_as_string(hide_password=False)
    override.write_text(f"PROJECT_ID=test-startup\nDATABASE_TARGET_FILE={target}\nDATABASE_MIGRATION_MODE=validate\n")
    check(["-m","app.bootstrap.database","db-inspect"],0)
    check(["-m","app.bootstrap.database","db-validate"],0)
    print("Direct Python config and checked runtime target OK")
finally:
    override.unlink(missing_ok=True)
