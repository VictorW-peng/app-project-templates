"""Windows 5.1 public controller regression. Run only in an installed disposable copy."""
import json
import os
from pathlib import Path
import subprocess
import sys

root = Path(sys.argv[1]).resolve()
assert root.parent == (Path.cwd()/".codex-temp").resolve()
assert root.name in ("project-startup-java","project-startup-py")
java = root.name.endswith("java")
private = root/".env.private"
override = root/".env.local.local"
assert not private.exists() and not override.exists()
env = {k:v for k,v in os.environ.items() if k.upper() in {
    "SYSTEMROOT","PATH","OS","USERPROFILE","TEMP","TMP","JAVA_HOME","PATHEXT","HOME",
    "PROGRAMFILES","LOCALAPPDATA","APPDATA"}}
key = "DATABASE_PASSWORD" if java else "DATABASE__URL"
value = "fixture" if java else "postgresql+psycopg://qa:fixture@localhost/sample"
try:
    private.write_text(f"{key}={value}\nTOKEN_SECRET=fixture\n")
    for source, code in (("",0), (key+"=\n",1), ("PROJECT_ID=a\nPROJECT_ID=b\n",1),
                         ("PROJECT_ID=\n",1), ("DATABASE_TARGET_FILE=\n",1)):
        override.write_text(source)
        child = subprocess.run(["powershell.exe","-NoProfile","-File","service.ps1","check","local"],
                               cwd=root,env=env,capture_output=True,timeout=60)
        assert b"fixture" not in child.stdout + child.stderr
        assert child.returncode == code, (source, child.returncode)
    for action, environment, expected in (("check","local",1), ("check","unknown",2),
                                          ("unknown","local",2), ("check","local",0)):
        if expected == 0:
            override.write_text("")
        child = subprocess.run(["powershell.exe","-NoProfile","-File","service.ps1",action,environment,"-Json"],
                               cwd=root,env=env,capture_output=True,timeout=60)
        assert child.returncode == expected and len(child.stdout.splitlines()) == 1 and not child.stderr
        assert b"fixture" not in child.stdout
        assert json.loads(child.stdout)["status"] == ["ok","blocked","failed"][expected]
    print(root.name, "literal priority, duplicate key and machine result checks passed")
finally:
    private.unlink(missing_ok=True)
    override.unlink(missing_ok=True)
