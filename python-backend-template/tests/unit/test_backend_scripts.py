from __future__ import annotations

import os
import shlex
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).parents[2]
SERVICE_SCRIPT = BACKEND_ROOT / "service.sh"
LOCK_CHECK_SCRIPT = BACKEND_ROOT / "scripts" / "check_dependency_lock.py"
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


def _prepare_backend(tmp_path: Path) -> Path:
    backend_root = tmp_path / "backend"
    backend_root.mkdir(parents=True)
    shutil.copy2(SERVICE_SCRIPT, backend_root)
    shutil.copytree(BACKEND_ROOT / "scripts/linux", backend_root / "scripts/linux")
    for name in ("start.sh", "check_dependency_lock.py", "check_config.py", "package.py"):
        shutil.copy2(BACKEND_ROOT / "scripts" / name, backend_root / "scripts")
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
    return backend_root


def test_dependency_lock_check_accepts_matching_project_metadata(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path)

    result = subprocess.run(
        [
            sys.executable,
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
    backend_root = _prepare_backend(tmp_path)
    (backend_root / "pyproject.toml").write_text(
        (backend_root / "pyproject.toml")
        .read_text(encoding="utf-8")
        .replace("example>=1,<2", "example>=2,<3"),
        encoding="utf-8",
    )

    result = subprocess.run(
        [
            sys.executable,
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
    backend_root = _prepare_backend(tmp_path)
    lock_file = backend_root / "uv.lock"
    lock_file.write_text(
        lock_file.read_text(encoding="utf-8")
        + '\n[[package]]\nname = "example"\nversion = "1.5.0"\n'
        + 'source = { registry = "http://nexus.example/simple" }\n',
        encoding="utf-8",
    )

    result = subprocess.run(
        [
            sys.executable,
            str(backend_root / "scripts" / LOCK_CHECK_SCRIPT.name),
            "--project",
            str(backend_root),
        ],
        check=False,
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr


def test_install_records_the_installed_inputs(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path)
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

    result = _run(backend_root / "service.sh", "install", environment=environment)

    assert result.returncode == 0, result.stderr
    for name in ("pyproject.toml", "uv.lock"):
        installed = backend_root / ".venv" / f".installed-{name}"
        assert installed.read_bytes() == (backend_root / name).read_bytes()


def test_install_refuses_to_change_a_running_environment(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path)
    runtime_dir = backend_root / ".runtime"
    runtime_dir.mkdir()
    (runtime_dir / "dev.pid").write_text(f"{os.getpid()}\n", encoding="utf-8")

    result = _run(backend_root / "service.sh", "install")

    assert result.returncode != 0
    assert "Conflicting process record" in result.stderr


def test_start_refuses_a_dependency_lock_mismatch(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path)
    (backend_root / ".env.local").write_text("APP__ENV=local\n", encoding="utf-8")
    venv_bin = backend_root / ".venv" / "bin"
    venv_bin.mkdir(parents=True)
    for command_name in ("python",):
        _write_executable(venv_bin / command_name, "#!/usr/bin/env bash\nexit 0\n")
    shutil.copy2(backend_root / "pyproject.toml", backend_root / ".venv/.installed-pyproject.toml")
    (backend_root / ".venv" / ".installed-uv.lock").write_text(
        "stale-lock\n",
        encoding="utf-8",
    )

    result = _run(backend_root / "service.sh", "start", "local")

    assert result.returncode != 0
    assert "do not match uv.lock" in result.stderr
    assert not (backend_root / ".runtime" / "dev.pid").exists()


def test_clean_preserves_dependencies_and_runtime(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path)
    for directory in ("dist", ".runtime", ".pytest_cache", "src/app/__pycache__"):
        target = backend_root / directory
        target.mkdir(parents=True)
        (target / "artifact").write_text("generated\n", encoding="utf-8")
    venv_file = backend_root / ".venv" / "keep-me"
    venv_file.parent.mkdir()
    venv_file.write_text("installed\n", encoding="utf-8")

    result = _run(backend_root / "service.sh", "clean")

    assert result.returncode == 0, result.stderr
    for directory in ("dist", ".pytest_cache", "src/app/__pycache__"):
        assert not (backend_root / directory).exists()
    assert venv_file.is_file()
    assert (backend_root / ".runtime/artifact").is_file()


def test_clean_refuses_to_remove_a_live_runtime(tmp_path: Path) -> None:
    backend_root = _prepare_backend(tmp_path)
    runtime_dir = backend_root / ".runtime"
    runtime_dir.mkdir()
    (runtime_dir / "dev.pid").write_text(f"{os.getpid()}\n", encoding="utf-8")

    result = _run(backend_root / "service.sh", "clean")

    assert result.returncode != 0
    assert "Conflicting process record" in result.stderr
    assert runtime_dir.is_dir()


def test_rejects_incorrect_production_artifact_before_install(tmp_path: Path) -> None:
    backend = _prepare_backend(tmp_path)
    (backend / "DEPENDENCY_MODE").write_text("wheels")
    (backend / "BUILD_ENV").write_text("test")
    result = _run(backend / "service.sh", "install", "production")
    assert result.returncode != 0
    assert "Expected a production artifact" in result.stderr
    assert not (backend / ".venv").exists()


def test_clean_refuses_linked_outputs_before_removal(tmp_path: Path) -> None:
    backend = _prepare_backend(tmp_path)
    external = tmp_path / "external"
    external.mkdir()
    (backend / "dist").symlink_to(external, target_is_directory=True)
    (backend / ".pytest_cache").mkdir()
    result = _run(backend / "service.sh", "clean")
    assert result.returncode != 0
    assert (backend / ".pytest_cache").exists()
    assert external.exists()


def test_build_only_keeps_runtime_files_and_non_secret_defaults(tmp_path: Path) -> None:
    backend = _prepare_backend(tmp_path)
    files = {
        "startup.json": "{}",
        "docs/startup.md": "Review",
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
    shutil.copy2(LOCK_CHECK_SCRIPT, backend / "scripts/check_dependency_lock.py")
    (backend / ".venv/bin").mkdir(parents=True)
    _write_executable(
        backend / ".venv/bin/python", f'#!/bin/sh\nexec {shlex.quote(sys.executable)} "$@"\n'
    )
    for name in ("pyproject.toml", "uv.lock"):
        shutil.copy2(backend / name, backend / ".venv" / f".installed-{name}")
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
        backend / "service.sh", "build", "production",
        environment={**os.environ, "UV_BIN": str(fake_uv)},
    )
    assert result.returncode == 0, result.stderr
    artifact = backend / "dist"
    assert not (artifact / "tests").exists()
    assert (artifact / "startup.json").is_file()
    for name in (".env", ".env.production.local", ".env.production", "docs/guide.md", "wheels"):
        assert not (artifact / name).exists()
    for name in ("service.sh", "scripts/linux/project.sh", "scripts/start.sh", "requirements.txt"):
        assert (artifact / name).is_file()
    assert (artifact / "DEPENDENCY_MODE").read_text().strip() == "index"
