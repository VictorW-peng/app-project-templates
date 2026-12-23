from __future__ import annotations

import os
import shlex
import shutil
import subprocess
import sys
from hashlib import sha256
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).parents[2]
INSTALL_SCRIPT = BACKEND_ROOT / "install.sh"
LOCK_CHECK_SCRIPT = BACKEND_ROOT / "scripts" / "check_dependency_lock.py"
START_SCRIPT = BACKEND_ROOT / "start.sh"
PUBLISH_SCRIPT = BACKEND_ROOT / "publish.sh"
CLEAN_SCRIPT = BACKEND_ROOT / "clean.sh"
BUILD_SCRIPT = BACKEND_ROOT / "build.sh"

pytestmark = pytest.mark.skipif(
    os.name == "nt" or shutil.which("bash") is None,
    reason="backend script contracts require a Linux shell",
)


def _write_executable(path: Path, content: str) -> None:
    path.write_text(content, encoding="utf-8")
    path.chmod(0o755)


def _run(
    script: Path,
    *arguments: str,
    environment: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["bash", str(script), *arguments],
        check=False,
        capture_output=True,
        env=environment,
        text=True,
    )


def _prepare_backend(tmp_path: Path, script: Path) -> Path:
    backend_root = tmp_path / "backend"
    backend_root.mkdir(parents=True)
    shutil.copy2(script, backend_root / script.name)
    (backend_root / "build.env").write_text(
        "BACKEND_BUILD_ENVIRONMENT=production\n"
        "BACKEND_DEPENDENCY_MODE=index\n",
        encoding="utf-8",
    )
    (backend_root / "pyproject.toml").write_text(
        '[project]\nname = "test-backend"\nversion = "0.1.0"\n'
        'dependencies = ["example>=1,<2"]\n\n'
        '[dependency-groups]\ndev = ["pytest>=9,<10"]\n',
        encoding="utf-8",
    )
    (backend_root / "uv.lock").write_text(
        'version = 1\nrevision = 3\nrequires-python = ">=3.13"\n\n'
        '[[package]]\nname = "test-backend"\nversion = "0.1.0"\n'
        'source = { virtual = "." }\n\n'
        '[package.metadata]\n'
        'requires-dist = [{ name = "example", specifier = ">=1,<2" }]\n\n'
        '[package.metadata.requires-dev]\n'
        'dev = [{ name = "pytest", specifier = ">=9,<10" }]\n',
        encoding="utf-8",
    )
    if script == INSTALL_SCRIPT:
        scripts_dir = backend_root / "scripts"
        scripts_dir.mkdir()
        shutil.copy2(LOCK_CHECK_SCRIPT, scripts_dir / LOCK_CHECK_SCRIPT.name)
    return backend_root


def _prepare_lock_check(tmp_path: Path) -> Path:
    backend_root = _prepare_backend(tmp_path, LOCK_CHECK_SCRIPT)
    scripts_dir = backend_root / "scripts"
    scripts_dir.mkdir()
    shutil.move(backend_root / LOCK_CHECK_SCRIPT.name, scripts_dir / LOCK_CHECK_SCRIPT.name)
    return backend_root


def test_dependency_lock_check_accepts_matching_project_metadata(tmp_path: Path) -> None:
    backend_root = _prepare_lock_check(tmp_path)

    result = subprocess.run(
        [
            "python",
            str(backend_root / "scripts" / LOCK_CHECK_SCRIPT.name),
            "--project",
            str(backend_root),
        ],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr


def test_dependency_lock_check_rejects_changed_dependency(tmp_path: Path) -> None:
    backend_root = _prepare_lock_check(tmp_path)
    (backend_root / "pyproject.toml").write_text(
        (backend_root / "pyproject.toml")
        .read_text(encoding="utf-8")
        .replace("example>=1,<2", "example>=2,<3"),
        encoding="utf-8",
    )

    result = subprocess.run(
        [
            "python",
            str(backend_root / "scripts" / LOCK_CHECK_SCRIPT.name),
            "--project",
            str(backend_root),
        ],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode != 0
    assert "do not match pyproject.toml" in result.stderr


def test_dependency_lock_check_ignores_registry_location(tmp_path: Path) -> None:
    backend_root = _prepare_lock_check(tmp_path)
    lock_file = backend_root / "uv.lock"
    lock_file.write_text(
        lock_file.read_text(encoding="utf-8")
        + '\n[[package]]\nname = "example"\nversion = "1.5.0"\n'
        + 'source = { registry = "http://nexus.example/simple" }\n',
        encoding="utf-8",
    )

    result = subprocess.run(
        [
            "python",
            str(backend_root / "scripts" / LOCK_CHECK_SCRIPT.name),
            "--project",
            str(backend_root),
        ],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr


def test_install_records_the_installed_lock_digest(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path, INSTALL_SCRIPT)
    fake_bin = tmp_path / "bin"
    fake_bin.mkdir()
    _write_executable(
        fake_bin / "uv",
        """#!/usr/bin/env bash
set -euo pipefail
if [[ "${1:-}" == "venv" ]]; then
  venv_dir="${@: -1}"
  mkdir -p "${venv_dir}/bin"
  for command_name in python ruff pytest; do
    printf '#!/usr/bin/env bash\nexit 0\n' > "${venv_dir}/bin/${command_name}"
    chmod +x "${venv_dir}/bin/${command_name}"
  done
elif [[ "${1:-}" == "export" ]]; then
  while [[ $# -gt 0 ]]; do
    if [[ "$1" == "--output-file" ]]; then
      printf 'example==1.5.0 --hash=sha256:abc\n' > "$2"
      exit 0
    fi
    shift
  done
elif [[ "${1:-}" == "pip" ]]; then
  exit 0
fi
""",
    )
    _write_executable(
        fake_bin / "python3",
        """#!/usr/bin/env bash
set -euo pipefail
if [[ "${1:-}" == *"check_dependency_lock.py" ]]; then
  exit 0
fi
if [[ "${1:-}" == "-c" ]]; then
  exit 0
fi
exit 0
""",
    )
    for command_name in ("ruff", "pytest"):
        _write_executable(
            fake_bin / command_name,
            "#!/usr/bin/env bash\nexit 0\n",
        )
    environment = os.environ.copy()
    environment["PATH"] = f"{fake_bin}{os.pathsep}{environment['PATH']}"

    result = _run(backend_root / "install.sh", environment=environment)

    assert result.returncode == 0, result.stderr
    lock_stamp = backend_root / ".venv" / ".backend-lock.sha256"
    assert lock_stamp.read_text(encoding="utf-8").strip() == sha256(
        (backend_root / "uv.lock").read_bytes()
    ).hexdigest()


def test_install_refuses_to_change_a_running_environment(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path, INSTALL_SCRIPT)
    runtime_dir = backend_root / ".runtime"
    runtime_dir.mkdir()
    (runtime_dir / "dev.pid").write_text(f"{os.getpid()}\n", encoding="utf-8")

    result = _run(backend_root / "install.sh")

    assert result.returncode != 0
    assert "running" in result.stderr


def test_start_refuses_a_dependency_lock_mismatch(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path, START_SCRIPT)
    (backend_root / ".env.local").write_text("APP__ENV=local\n", encoding="utf-8")
    venv_bin = backend_root / ".venv" / "bin"
    venv_bin.mkdir(parents=True)
    for command_name in ("python",):
        _write_executable(venv_bin / command_name, "#!/usr/bin/env bash\nexit 0\n")
    (backend_root / ".venv" / ".backend-lock.sha256").write_text(
        "stale-lock\n",
        encoding="utf-8",
    )

    result = _run(backend_root / "start.sh", "local")

    assert result.returncode != 0
    assert "do not match uv.lock" in result.stderr
    assert not (backend_root / ".runtime" / "dev.pid").exists()


def test_clean_removes_dependencies_and_generated_artifacts(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path, CLEAN_SCRIPT)
    for directory in ("dist", ".runtime", ".pytest_cache", "src/app/__pycache__"):
        target = backend_root / directory
        target.mkdir(parents=True)
        (target / "artifact").write_text("generated\n", encoding="utf-8")
    (backend_root / ".runtime" / "dev.pid").write_text("99999999\n", encoding="utf-8")
    venv_file = backend_root / ".venv" / "keep-me"
    venv_file.parent.mkdir()
    venv_file.write_text("installed\n", encoding="utf-8")

    result = _run(backend_root / "clean.sh")

    assert result.returncode == 0, result.stderr
    for directory in ("dist", ".runtime", ".pytest_cache", "src/app/__pycache__"):
        assert not (backend_root / directory).exists()
    assert not venv_file.parent.exists()


def test_clean_refuses_to_remove_a_live_runtime(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path, CLEAN_SCRIPT)
    runtime_dir = backend_root / ".runtime"
    runtime_dir.mkdir()
    (runtime_dir / "dev.pid").write_text(f"{os.getpid()}\n", encoding="utf-8")

    result = _run(backend_root / "clean.sh")

    assert result.returncode != 0
    assert "run bash ./stop.sh first" in result.stderr
    assert runtime_dir.is_dir()


def test_publish_requires_an_explicit_deploy_root(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path, PUBLISH_SCRIPT)
    artifact_dir = tmp_path / "artifact"
    (artifact_dir / "src" / "app").mkdir(parents=True)
    (artifact_dir / "scripts").mkdir()
    (artifact_dir / "docs" / "database").mkdir(parents=True)
    for relative_path in (
        "src/app/main.py",
        "scripts/start.sh",
        "docs/database/README.md",
        "pyproject.toml",
        "uv.lock",
        ".env",
        "requirements.txt",
    ):
        artifact_file = artifact_dir / relative_path
        artifact_file.parent.mkdir(parents=True, exist_ok=True)
        artifact_file.write_text("", encoding="utf-8")
    (artifact_dir / "BUILD_ENV").write_text("production\n", encoding="utf-8")
    (artifact_dir / "DEPENDENCY_MODE").write_text("index\n", encoding="utf-8")
    manifest_lines = []
    for path in sorted(candidate for candidate in artifact_dir.rglob("*") if candidate.is_file()):
        relative_path = path.relative_to(artifact_dir).as_posix()
        manifest_lines.append(f"{sha256(path.read_bytes()).hexdigest()}  ./{relative_path}")
    (artifact_dir / "MANIFEST.sha256").write_text(
        "\n".join(manifest_lines) + "\n",
        encoding="utf-8",
    )
    environment = os.environ.copy()
    environment.pop("DEPLOY_ROOT", None)

    result = _run(
        backend_root / "publish.sh",
        "--artifact-dir",
        str(artifact_dir),
        "--environment",
        "production",
        environment=environment,
    )

    assert result.returncode != 0
    assert "DEPLOY_ROOT is not configured" in result.stderr
    assert not (tmp_path / "deploy").exists()


def test_publish_rejects_an_artifact_environment_mismatch(tmp_path: Path) -> None:
    artifact_dir = tmp_path / "artifact"
    (artifact_dir / "src" / "app").mkdir(parents=True)
    (artifact_dir / "scripts").mkdir()
    for relative_path in (
        "src/app/main.py",
        "scripts/start.sh",
        "docs/database/README.md",
        "pyproject.toml",
        "uv.lock",
        ".env",
        "requirements.txt",
        "MANIFEST.sha256",
    ):
        artifact_file = artifact_dir / relative_path
        artifact_file.parent.mkdir(parents=True, exist_ok=True)
        artifact_file.write_text("", encoding="utf-8")
    (artifact_dir / "BUILD_ENV").write_text("test\n", encoding="utf-8")
    (artifact_dir / "DEPENDENCY_MODE").write_text("index\n", encoding="utf-8")

    result = _run(
        PUBLISH_SCRIPT,
        "--artifact-dir",
        str(artifact_dir),
        "--environment",
        "production",
        "--deploy-root",
        str(tmp_path / "deploy"),
    )

    assert result.returncode != 0
    assert "artifact environment is test, expected production" in result.stderr
    assert not (tmp_path / "deploy" / "backend").exists()


def test_build_keeps_documentation_tree_and_non_secret_defaults(tmp_path: Path) -> None:
    backend = _prepare_backend(tmp_path, BUILD_SCRIPT)
    files = {
        "src/app/main.py": "app = object()\n",
        "scripts/start.sh": "#!/bin/sh\nexit 0\n",
        "docs/README.md": "[Guide](guide.md)\n",
        "docs/guide.md": "[Database](database/README.md)\n",
        "docs/database/README.md": "DBA input only\n",
        "docs/standards/sql-mapper.md": "Parameterized SQL rules\n",
        "README.md": "[Documentation](docs/README.md)\n",
        ".env.production": "APP__ENV=production\n",
        ".env.production.local": "DO_NOT_SHIP_REAL_CONFIGURATION\n",
    }
    for name, content in files.items():
        destination = backend / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(content, encoding="utf-8")
    _write_executable(backend / "verify.sh", "#!/bin/sh\necho 'Tests must be run separately' >&2\nexit 99\n")
    shutil.copy2(LOCK_CHECK_SCRIPT, backend / "scripts/check_dependency_lock.py")
    (backend / ".venv/bin").mkdir(parents=True)
    _write_executable(
        backend / ".venv/bin/python", f'#!/bin/sh\nexec {shlex.quote(sys.executable)} "$@"\n'
    )
    (backend / ".venv/.backend-lock.sha256").write_text(
        sha256((backend / "uv.lock").read_bytes()).hexdigest() + "\n"
    )
    (backend / "tests").mkdir()
    (backend / "tests/test_not_for_runtime.py").write_text("raise RuntimeError('do-not-package')\n")
    fake_uv = tmp_path / "fake-uv"
    _write_executable(fake_uv, """#!/usr/bin/env bash
set -eu
while [ "$#" -gt 0 ]; do
  if [ "$1" = --output-file ]; then
    printf 'example==1.5.0 --hash=sha256:abc\n' > "$2"
    exit 0
  fi
  shift
done
exit 1
""")
    result = _run(
        backend / "build.sh", "production",
        environment={**os.environ, "UV_BIN": str(fake_uv)},
    )
    assert result.returncode == 0, result.stderr
    artifact = backend / "dist"
    assert not (artifact / "tests").exists()
    assert (artifact / ".env").read_text() == "APP__ENV=production\n"
    for name in files:
        if name.startswith("docs/"):
            assert (artifact / name).read_text() == files[name]
    for line in (artifact / "MANIFEST.sha256").read_text().splitlines():
        checksum, name = line.split(maxsplit=1)
        assert sha256((artifact / name.lstrip("*")).read_bytes()).hexdigest() == checksum
