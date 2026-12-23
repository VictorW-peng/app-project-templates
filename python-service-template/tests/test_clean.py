import shutil
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.skipif(sys.platform != "linux", reason="Lifecycle scripts require Linux")


def fixture_root(tmp_path):
    source = Path(__file__).resolve().parents[1]
    shutil.copy(source / "service.sh", tmp_path)
    shutil.copytree(source / "scripts/linux", tmp_path / "scripts/linux")
    for name in ["src", "tests", "dist", ".pytest_cache", ".venv", ".runtime"]:
        (tmp_path / name).mkdir()
    for name in [".env.local", ".venv/marker", ".runtime/service.log", "src/marker.py"]:
        (tmp_path / name).write_text("keep\n")
    (tmp_path / "src/__pycache__").mkdir()
    return tmp_path


def clean(root, *args):
    return subprocess.run(
        ["bash", "service.sh", "clean", *args], cwd=root, capture_output=True, text=True
    )


def test_clean_only_removes_disposable_files(tmp_path):
    root = fixture_root(tmp_path)
    assert clean(root).returncode == 0
    for name in ["dist", ".pytest_cache", "src/__pycache__"]:
        assert not (root / name).exists()
    for name in [".env.local", ".venv/marker", ".runtime/service.log", "src/marker.py"]:
        assert (root / name).is_file()
    assert clean(root).returncode == 0
    assert clean(root, "--all").returncode != 0


def test_clean_rejects_pid_before_deleting(tmp_path):
    root = fixture_root(tmp_path)
    (root / ".runtime/service.pid").write_text("invalid-pid\n")
    assert clean(root).returncode != 0
    assert (root / "dist").exists()


def test_clean_rejects_symlink_before_deleting(tmp_path):
    root = fixture_root(tmp_path)
    (root / "dist").rmdir()
    external = tmp_path / "external"
    external.mkdir()
    (root / "dist").symlink_to(external, target_is_directory=True)
    assert clean(root).returncode != 0
    assert (root / ".pytest_cache").exists()
    assert external.exists()
