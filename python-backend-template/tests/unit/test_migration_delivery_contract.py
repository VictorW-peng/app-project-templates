import json
from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[2]


def test_backend_artifact_carries_only_reviewed_migration_tooling() -> None:
    build = (BACKEND_ROOT / "scripts/package.py").read_text(encoding="utf-8")

    startup = BACKEND_ROOT / "src/app/db/startup"
    assert (startup / "framework/env.py").is_file()
    assert (startup / "project-meta.sql").is_file()
    assert (startup / "004.sql").is_file()
    assert (startup / "005.sql").is_file()
    spec = json.loads((BACKEND_ROOT / "startup.json").read_text(encoding="utf-8"))
    assert spec["database"]["dba"] == "docs/startup.md"
    assert spec["database"]["revisions"][0]["to"] == "005"
    assert {"domain": "application", "from": "004", "to": "005"} in spec["database"]["revisions"]
    assert len(list((startup / "framework/versions").glob("*.py"))) >= 5
    assert "src/app/db/startup" in build
    assert "startup.json" in build and "docs/startup.md" in build
    ignore = (BACKEND_ROOT / ".dockerignore").read_text(encoding="utf-8")
    for extension in ("sql", "json"):
        assert f"!src/app/db/startup/**/*.{extension}" in ignore
    assert (startup / "business/plan.json").is_file()
    assert not (BACKEND_ROOT / "alembic.ini").exists()
    assert not (BACKEND_ROOT / "migrations").exists()
    assert not (BACKEND_ROOT / "scripts" / "migrate.py").exists()
    assert not (BACKEND_ROOT / "src" / "app" / "db" / "migrations.py").exists()
    assert "scripts/migrate.py" not in build
    assert "alembic.ini" not in build
    assert "docs/database" not in build


def test_database_initialization_inputs_are_documented_for_dba() -> None:
    database_docs = BACKEND_ROOT / "docs" / "database"

    for relative_path in (
        "README.md",
        "system-management-postgresql.sql",
        "system-management-oracle.sql",
        "system-management-seed-postgresql.template.sql",
        "system-management-seed-oracle.template.sql",
    ):
        assert (database_docs / relative_path).is_file()

    readme = (database_docs / "README.md").read_text(encoding="utf-8")
    assert "不会被应用或脚本执行" in readme
    assert "REPLACE_WITH_" in (
        database_docs / "system-management-seed-postgresql.template.sql"
    ).read_text(encoding="utf-8")


def test_application_does_not_execute_dba_scripts_or_uncontrolled_migrations() -> None:
    starts = (
        BACKEND_ROOT / "service.sh",
        BACKEND_ROOT / "scripts/linux/project.sh",
        BACKEND_ROOT / "scripts" / "start.sh",
    )

    for start_path in starts:
        start = start_path.read_text(encoding="utf-8")
        assert "scripts/migrate.py" not in start
        assert "RUN_MIGRATIONS" not in start
        assert "alembic" not in start.lower()
        assert "docs/database" not in start


def test_production_image_excludes_dba_inputs_and_legacy_publication() -> None:
    assert not (BACKEND_ROOT / "publish.sh").exists()
    assert "docs/" not in (BACKEND_ROOT / "Dockerfile").read_text(encoding="utf-8")
    assert (BACKEND_ROOT / "scripts/release.py").is_file()


def test_source_documentation_does_not_reference_an_internal_deploy_tree() -> None:
    backend_readme = (BACKEND_ROOT / "README.md").read_text(encoding="utf-8")
    agents = (BACKEND_ROOT / "AGENTS.md").read_text(encoding="utf-8")

    assert "deploy/.env" not in backend_readme
    assert "deploy/start.sh" not in backend_readme
    assert "src/app/bootstrap/" in agents
    assert "backend/app/bootstrap/" not in agents
