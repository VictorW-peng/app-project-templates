import json
from pathlib import Path

import pytest
from sqlalchemy import BigInteger, Computed, DateTime

from app.db.models.runtime_state import RuntimeState


BACKEND_ROOT = Path(__file__).resolve().parents[2]
STANDARD = Path("standards/database/postgresql-database-standard-v1.1.md")
COMPATIBILITY_STANDARD_RELATIVE = "docs/standards/database-compatibility-standard.md"


def _standard_path(backend: Path) -> Path:
    manifest = backend / "application.json"
    if not manifest.exists():
        root = backend if (backend / "standards").is_dir() else backend.parent
        return root / STANDARD

    data = json.loads(manifest.read_text(encoding="utf-8"))
    declared = data.get("project_dir") if isinstance(data, dict) else None
    if declared == ".":
        return backend / STANDARD
    # 按清单中的 POSIX 路径逐段核对，不能向上搜索其他项目的规范。
    parts = tuple(declared.split("/")) if isinstance(declared, str) else ()
    if not parts or backend.parts[-len(parts):] != parts:
        raise ValueError(f"application.json project_dir does not match {backend}")
    return backend.parents[len(parts) - 1] / STANDARD


@pytest.mark.parametrize("directory", [".", "backend", "services/backend", "custom/servers/api"])
def test_derived_standard_uses_manifest_root(tmp_path: Path, directory: str) -> None:
    backend = tmp_path / directory
    backend.mkdir(parents=True, exist_ok=True)
    (backend / "application.json").write_text(json.dumps({"project_dir": directory}), encoding="utf-8")
    assert _standard_path(backend) == tmp_path / STANDARD


@pytest.mark.parametrize(
    "directory",
    ["", None, "../backend", "other/backend", "/services/backend", "services//backend", "services/Backend"],
)
def test_invalid_project_dir_is_rejected(tmp_path: Path, directory: str | None) -> None:
    backend = tmp_path / "services/backend"
    backend.mkdir(parents=True)
    (backend / "application.json").write_text(json.dumps({"project_dir": directory}), encoding="utf-8")
    with pytest.raises(ValueError, match="project_dir"):
        _standard_path(backend)


def test_missing_derived_standard_never_uses_parent_copy(tmp_path: Path) -> None:
    backend = tmp_path / "standalone"
    backend.mkdir()
    (backend / "application.json").write_text('{"project_dir":"."}', encoding="utf-8")
    (tmp_path / STANDARD).parent.mkdir(parents=True)
    (tmp_path / STANDARD).write_text("outside", encoding="utf-8")
    with pytest.raises(FileNotFoundError):
        _standard_path(backend).read_text(encoding="utf-8")


def test_no_manifest_preserves_template_layouts(tmp_path: Path) -> None:
    backend = tmp_path / "backend"
    backend.mkdir()
    assert _standard_path(backend) == tmp_path / STANDARD
    (backend / "standards").mkdir()
    assert _standard_path(backend) == backend / STANDARD


def test_database_standard_is_shared_and_required() -> None:
    path = _standard_path(BACKEND_ROOT)
    relative = path.relative_to(BACKEND_ROOT, walk_up=True).as_posix()
    standard = path.read_text(encoding="utf-8")
    agents = (BACKEND_ROOT / "AGENTS.md").read_text(encoding="utf-8")
    readme = (BACKEND_ROOT / "README.md").read_text(encoding="utf-8")

    assert "# PostgreSQL 数据库使用规范" in standard
    assert "### 13.5 Code Review 检查清单" in standard
    assert f"]({relative})" in agents
    assert f"]({relative})" in readme


def test_project_database_compatibility_standard_is_local_and_required() -> None:
    standard = (BACKEND_ROOT / COMPATIBILITY_STANDARD_RELATIVE).read_text(
        encoding="utf-8"
    )
    agents = (BACKEND_ROOT / "AGENTS.md").read_text(encoding="utf-8")
    readme = (BACKEND_ROOT / "README.md").read_text(encoding="utf-8")

    assert "# PostgreSQL 与 Oracle 数据库兼容标准" in standard
    assert "oracle+oracledb" in standard
    assert COMPATIBILITY_STANDARD_RELATIVE in agents
    assert COMPATIBILITY_STANDARD_RELATIVE in readme


def test_example_table_follows_database_naming_and_audit_baseline() -> None:
    table = RuntimeState.__table__

    assert table.schema == "app"
    assert table.name == "t_runtime_state"
    assert table.comment
    assert isinstance(table.c.id.type, BigInteger)
    assert isinstance(table.c.created_at.type, DateTime)
    assert table.c.created_at.type.timezone is True
    assert isinstance(table.c.updated_at.type, DateTime)
    assert table.c.updated_at.type.timezone is True
    assert {
        "id",
        "component",
        "active_component",
        "status",
        "version",
        "is_deleted",
        "created_at",
        "updated_at",
        "created_by",
        "updated_by",
    } <= set(table.c.keys())
    assert all(column.comment for column in table.c)
    assert isinstance(table.c.active_component.computed, Computed)
    assert {index.name for index in table.indexes} == {
        "uk_t_runtime_state_component",
        "idx_t_runtime_state_status_id",
    }

    indexes = {index.name: index for index in table.indexes}
    assert [column.name for column in indexes["uk_t_runtime_state_component"].columns] == [
        "active_component"
    ]
    assert indexes["uk_t_runtime_state_component"].unique is True
    assert [column.name for column in indexes["idx_t_runtime_state_status_id"].columns] == [
        "is_deleted",
        "status",
        "id",
    ]


def test_legacy_dba_scripts_are_separate_from_postgresql_revisions() -> None:
    compatibility_standard = (
        BACKEND_ROOT / COMPATIBILITY_STANDARD_RELATIVE
    ).read_text(encoding="utf-8")

    assert not (BACKEND_ROOT / "migrations").exists()
    assert not (BACKEND_ROOT / "alembic.ini").exists()
    assert "Oracle 数据库结构由外部 DBA" in compatibility_standard
    assert "Alembic" in compatibility_standard
