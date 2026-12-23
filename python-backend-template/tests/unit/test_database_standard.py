from pathlib import Path

from sqlalchemy import BigInteger, Computed, DateTime

from app.db.models.runtime_state import RuntimeState


BACKEND_ROOT = Path(__file__).resolve().parents[2]
STANDARDS_ROOT = "../standards" if (BACKEND_ROOT.parent / "standards").is_dir() else "../../standards"
STANDARD_RELATIVE = f"{STANDARDS_ROOT}/database/postgresql-database-standard-v1.1.md"
COMPATIBILITY_STANDARD_RELATIVE = "docs/standards/database-compatibility-standard.md"


def test_database_standard_is_shared_and_required() -> None:
    standard = (BACKEND_ROOT / STANDARD_RELATIVE).read_text(encoding="utf-8")
    agents = (BACKEND_ROOT / "AGENTS.md").read_text(encoding="utf-8")
    readme = (BACKEND_ROOT / "README.md").read_text(encoding="utf-8")

    assert "# PostgreSQL 数据库使用规范" in standard
    assert "### 13.5 Code Review 检查清单" in standard
    assert STANDARD_RELATIVE in agents
    assert STANDARD_RELATIVE in readme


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


def test_database_schema_management_is_external_to_the_backend() -> None:
    compatibility_standard = (
        BACKEND_ROOT / COMPATIBILITY_STANDARD_RELATIVE
    ).read_text(encoding="utf-8")

    assert not (BACKEND_ROOT / "migrations").exists()
    assert not (BACKEND_ROOT / "alembic.ini").exists()
    assert "数据库结构由外部 DBA" in compatibility_standard
