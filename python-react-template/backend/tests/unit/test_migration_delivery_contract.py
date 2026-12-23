from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPOSITORY_ROOT = BACKEND_ROOT.parent


def test_backend_artifact_excludes_database_migration_tooling() -> None:
    build = (BACKEND_ROOT / "build.sh").read_text(encoding="utf-8")

    assert not (BACKEND_ROOT / "alembic.ini").exists()
    assert not (BACKEND_ROOT / "migrations").exists()
    assert not (BACKEND_ROOT / "scripts" / "migrate.py").exists()
    assert not (BACKEND_ROOT / "src" / "app" / "db" / "migrations.py").exists()
    assert "scripts/migrate.py" not in build
    assert "alembic.ini" not in build
    assert "docs/database" in build


def test_database_initialization_inputs_are_documented_and_bundled() -> None:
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
    assert "不会被 `install.sh`、`start.sh`、`build.sh`、`publish.sh`" in readme
    assert "REPLACE_WITH_" in (
        database_docs / "system-management-seed-postgresql.template.sql"
    ).read_text(encoding="utf-8")


def test_application_startup_never_runs_database_migrations() -> None:
    starts = (
        BACKEND_ROOT / "start.sh",
        BACKEND_ROOT / "scripts" / "start.sh",
    )

    for start_path in starts:
        start = start_path.read_text(encoding="utf-8")
        assert "scripts/migrate.py" not in start
        assert "RUN_MIGRATIONS" not in start
        assert "alembic" not in start.lower()
        assert "docs/database" not in start


def test_source_publish_requires_an_explicit_external_target() -> None:
    publish = (BACKEND_ROOT / "publish.sh").read_text(encoding="utf-8")

    assert 'DEPLOY_ROOT="${DEPLOY_ROOT:-}"' in publish
    assert "DEPLOY_ROOT is not configured" in publish
    assert "DEFAULT_DEPLOY_ROOT" not in publish


def test_source_documentation_does_not_reference_an_internal_deploy_tree() -> None:
    backend_readme = (BACKEND_ROOT / "README.md").read_text(encoding="utf-8")
    root_agents = (REPOSITORY_ROOT / "AGENTS.md").read_text(encoding="utf-8")

    assert "deploy/.env" not in backend_readme
    assert "deploy/start.sh" not in backend_readme
    assert "backend/src/app/bootstrap/" in root_agents
    assert "backend/app/bootstrap/" not in root_agents
