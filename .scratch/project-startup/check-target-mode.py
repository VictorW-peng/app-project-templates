"""Run only as root inside a disposable, offline test container. No database required."""
import json
import os
from pathlib import Path
from types import SimpleNamespace

from app.db.startup.migration import persist

assert os.geteuid() == 0 and Path("/.dockerenv").exists()
directory = Path("/tmp/startup-permissions")
directory.mkdir(mode=0o750)
directory.chmod(0o750)
os.chown(directory, 21001, 21003)
target = directory/"approved.json"
target.write_text("{}")
target.chmod(0o640)
os.chown(target, 21001, 21003)
private = directory/"job"
private.write_text("fixture")
private.chmod(0o600)
os.chown(private, 21001, 21003)


def test(uid, groups):
    pid = os.fork()
    if pid == 0:
        os.setgroups(groups)
        os.setgid(uid)
        os.setuid(uid)
        if uid == 21001:
            persist(SimpleNamespace(file=target,binding={}), {}, "fixture")
            assert not target.stat().st_mode & 0o137
        elif uid == 21002:
            assert json.loads(target.read_text()) == {"database_id":"fixture"}
            assert not os.access(target,os.W_OK) and not os.access(private,os.R_OK)
        else:
            assert not os.access(target,os.R_OK)
        os._exit(0)
    assert os.waitpid(pid,0)[1] == 0


test(21001,[21003])
test(21002,[21003])
test(21004,[])
print("POSIX target replacement, runtime read-only and third-party denial OK")
