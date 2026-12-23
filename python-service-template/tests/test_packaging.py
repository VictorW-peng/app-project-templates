import hashlib
import importlib.util
import tarfile
from pathlib import Path

import pytest


def load_packager():
    spec = importlib.util.spec_from_file_location(
        "packager", Path(__file__).resolve().parents[1] / "scripts/package.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_source_archive_excludes_private_and_generated_files(tmp_path):
    module = load_packager()
    module.ROOT = tmp_path
    for name in module.ROOT_FILES:
        (tmp_path / name).write_text("template\n")
    for folder in ["src", "scripts", "tests", "docs", "windows"]:
        (tmp_path / folder).mkdir()
        (tmp_path / folder / "example.txt").write_text("source\n")
    for name in [".env.local.local", ".env.test.local", ".env.production.local", "private.key"]:
        (tmp_path / name).write_text("private\n")
    (tmp_path / "src/__pycache__").mkdir()
    (tmp_path / "src/__pycache__/cache.pyc").write_bytes(b"cache")
    (tmp_path / "standards").mkdir()
    (tmp_path / "standards/README.md").write_text("adopted standards\n")
    (tmp_path / "standards/private.key").write_text("private placeholder\n")
    (tmp_path / "windows/tests").mkdir()
    (tmp_path / "windows/tests/control.tests.ps1").write_text("throw 'not a runtime resource'\n")
    archive = module.package()
    with tarfile.open(archive) as bundle:
        names = bundle.getnames()
        assert ".env.local" in names
        assert ".env.test" in names
        assert ".env.production" in names
        assert "src/example.txt" in names
        assert "windows/example.txt" in names
        assert "standards/README.md" in names
        assert "standards/private.key" not in names
        assert not any("tests" in Path(name).parts for name in names)
        assert not any(
            name.endswith((".local.local", ".test.local", ".production.local")) for name in names
        )
        assert "private.key" not in names
        assert not any("__pycache__" in name for name in names)
    assert (tmp_path / "dist/SHA256SUMS").read_text().split()[0] == hashlib.sha256(
        archive.read_bytes()
    ).hexdigest()


def test_refuses_symlink_output(tmp_path):
    module = load_packager()
    module.ROOT = tmp_path
    (tmp_path / "dist").symlink_to(tmp_path / "elsewhere", target_is_directory=True)
    with pytest.raises(ValueError, match="symlink"):
        module.package()
