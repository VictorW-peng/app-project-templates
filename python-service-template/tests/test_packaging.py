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
        (tmp_path / name).parent.mkdir(exist_ok=True, parents=True)
        (tmp_path / name).write_text("template\n")
    for folder in ["src", "scripts", "tests", "docs", "scripts/windows"]:
        (tmp_path / folder).mkdir(exist_ok=True)
        (tmp_path / folder / "example.py").write_text("source\n")
    for name in [".env.local", ".env.test", ".env.production", ".env.private", "private.key"]:
        (tmp_path / name).write_text("private\n")
    (tmp_path / "src/__pycache__").mkdir()
    (tmp_path / "src/__pycache__/cache.pyc").write_bytes(b"cache")
    (tmp_path / "src/private.key").write_text("private placeholder\n")
    (tmp_path / "scripts/windows/tests").mkdir()
    (tmp_path / "scripts/windows/tests/control.tests.ps1").write_text("throw 'test only'\n")
    production = {p.as_posix() for p in module.runtime_files(production_only=True)}
    assert "startup.json" in production and ".env.production" not in production
    assert not production.intersection({".env.local", ".env.test"})
    archive = module.package()
    with tarfile.open(archive) as bundle:
        names = bundle.getnames()
        assert "startup.json" in names
        assert not any(Path(name).name.startswith(".env") for name in names)
        assert "src/example.py" in names
        assert "service.sh" in names
        assert "scripts/linux/project.sh" in names
        assert "scripts/linux/service.sh" in names
        assert "scripts/windows/example.py" not in names
        assert "src/private.key" not in names
        assert not any("tests" in Path(name).parts for name in names)
        assert not any(
            name.endswith((".local.local", ".test.local", ".production.local")) for name in names
        )
        assert "private.key" not in names
        assert not any("__pycache__" in name for name in names)
    assert list((tmp_path / "dist").iterdir()) == [archive]


def test_refuses_symlink_output(tmp_path):
    module = load_packager()
    module.ROOT = tmp_path
    try:
        (tmp_path / "dist").symlink_to(tmp_path / "elsewhere", target_is_directory=True)
    except OSError as exc:
        if getattr(exc, "winerror", None) != 1314:
            raise
        pytest.skip("Windows requires symbolic link privileges")
    with pytest.raises(ValueError, match="symlink"):
        module.package()
