"""Run separately with Python 3.13. No install, service, database or private inputs."""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[2]
ENGINE = """import os, sys
assert sys.flags.isolated and sys.flags.dont_write_bytecode and sys.flags.utf8_mode
assert len(sys.argv) == 2
print('engine-' + sys.argv[1])
sys.exit(int(os.environ.get('ENGINE_EXIT', '0')))
"""


def exercise(shell, base):
    root = base / "nested" / "component with spaces"
    scripts = root / "scripts"
    windows = shell != "bash"
    target = "windows" if windows else "linux"
    adapter = scripts / target
    adapter.mkdir(parents=True)
    entry = "service.ps1" if windows else "service.sh"
    controller = "common.ps1" if windows else "service.sh"
    shutil.copyfile(SOURCE / entry, root / entry)
    shutil.copyfile(SOURCE / "scripts" / target / controller, adapter / controller)
    keys = ("PATH", "PATHEXT", "SystemRoot", "OS", "TEMP", "TMP")
    env = {k: os.environ[k] for k in keys if k in os.environ}
    if windows:
        cmd = [shell, "-NoProfile", "-NonInteractive", "-File", str(root / entry)]
        (adapter / "project.ps1").write_text(
            'function Invoke-WindowsAction { Write-Output "controller-$Action"; exit 27 }\n'
        )
    else:
        cmd = ["bash", str(root / entry)]
        if os.name == "nt":
            cmd[0] = str(Path(shutil.which("git")).parents[1] / "bin/bash.exe")
        (adapter / "project.sh").write_text(
            'lock_runtime() { echo "controller-$ACTION"; exit 27; }\n', newline="\n"
        )
        env["PATH"] = str(base) + os.pathsep + env["PATH"]
        env["TEST_PYTHON"] = Path(sys.executable).as_posix()
        for name in ("python3.13", "python3"):
            shim = base / name
            shim.write_text('#!/bin/sh\n: > "$0.used"\nexec "$TEST_PYTHON" "$@"\n', newline="\n")
            shim.chmod(0o700)

    def check(args, expected="", code=None, **overrides):
        result = subprocess.run(
            cmd + args, cwd=base, env=env | overrides, capture_output=True, timeout=25
        )
        events = [
            line
            for line in result.stdout.splitlines()
            if line.startswith((b"engine-", b"controller-"))
        ]
        ok = result.returncode != 0 if code is None else result.returncode == code
        assert ok and events == expected.encode().split(), (shell, args, result)
        assert b"private-marker" not in result.stdout + result.stderr

    engine = scripts / "setup_local.py"
    engine.write_text(ENGINE)
    git = root.parent / ".git"
    git.touch()
    check(["setup"], "engine-setup", 0)
    check(["setup", "local"], "engine-setup", 19, ENGINE_EXIT="19")
    check(["update"], "engine-update", 0)
    check(["update", "local"], "engine-update", 19, ENGINE_EXIT="19")
    if not windows:
        # The shim identifies the chosen executable even on hosts without Python 3.13.
        assert (base / "python3.13.used").exists()
        (base / "python3.13").unlink()
        check(["update"], "engine-update", 0)
        if not shutil.which("python3.13"):
            assert (base / "python3.used").exists()
    check(["setup"], APP_ENV="test")
    check(["update"], APP_ENV="test")
    check(["run"], "controller-run", 27, APP_ENV="test")
    check(["start"], FIRST_ADMIN_FILE="")
    for args in (
        ["setup", "test"],
        ["setup", "production"],
        ["setup", ""],
        ["setup", "local", "extra"],
        ["update", "test"],
        ["update", "production"],
        ["update", ""],
        ["update", "local", "extra"],
        ["start", "local", "extra"],
        ["run", ""],
    ):
        check(args)
    if "backend" in SOURCE.name:
        check(["update", "-Json" if windows else "--json"], code=2)
    if (SOURCE / "package.json").is_file() and windows:
        check(["update", "-CheckRegistry"])
    for action in ("setup", "update", "start"):
        check([action], APP_ENV="")
        check([action, "local"], APP_ENV="test")
        for key in (
            "FIRST_ADMIN_FILE",
            "FIRST_ADMIN_PASSWORD",
            "DATABASE_MIGRATION_CREDENTIAL_FILE",
        ):
            check([action], **{key: "private-marker"})
    for external in ("", "private-marker"):
        check(["setup"], APP_ENV_FILE=external)
        check(["update"], APP_ENV_FILE=external)
        check(["run"], "controller-run", 27, APP_ENV_FILE=external)
    check(["start"], "engine-launch", 19, ENGINE_EXIT="19")
    check(["run", "local"], "engine-launch controller-run", 27)
    check(["start", "test"], "controller-start", 27)
    check(["restart"], "controller-restart", 27)
    check(["install"], "controller-install", 27)
    check(["build"], "controller-build", 27)
    for parent in (root, root.parent, base):
        manifest = parent / "project-manifest.json"
        manifest.touch()
        check(["run"], "controller-run", 27)
        manifest.unlink()
    git.unlink()
    check(["run"], "controller-run", 27)
    (root / ".git").mkdir()
    # Even with all three env files and no pending marker, start/run local enters engine-launch
    # so scripts/setup_local.py can perform safe sync once inside Python.
    for name in ("local", "test", "production"):
        (root / f".env.{name}").touch()
    check(["run"], "engine-launch controller-run", 27)
    check(["start", "local"], "engine-launch controller-start", 27)
    check(["start"], "engine-launch", 19, ENGINE_EXIT="19")
    check(["restart"], "controller-restart", 27)
    (root / ".env.test").unlink()
    check(["start"], "engine-launch controller-start", 27)
    (root / ".env.test").touch()
    (root / ".startup").mkdir()
    (root / ".startup/setup-local.pending").touch()
    check(["start"], "engine-launch controller-start", 27)
    engine.unlink()
    check(["run"], "controller-run", 27)
    check(["setup"])
    check(["update"])
    print(SOURCE.name, shell, "passed")


if __name__ == "__main__":
    for host in sys.argv[1:] or (["powershell", "pwsh"] if os.name == "nt" else ["bash"]):
        with tempfile.TemporaryDirectory() as tmp:
            exercise(host, Path(tmp))
