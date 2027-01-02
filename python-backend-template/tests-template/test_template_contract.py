from __future__ import annotations

import unittest
from pathlib import Path


TEMPLATE_ROOT = Path(__file__).resolve().parents[1]

# 旧模板标识与旧初始化文档路径按片段拼接构造，避免本文件自身命中被检字符串。
LEGACY_IDENTITY = "python-" + "react-template"
LEGACY_GUIDE_PATH = "docs/" + "template-initialization.md"

REQUIRED_PATHS = (
    ".gitattributes",
    ".gitignore",
    "AGENTS.md",
    "README.md",
    ".env.example",
    "pyproject.toml",
    "uv.lock",
    "service.sh",
    "service.ps1",
    "scripts/linux/project.sh",
    "scripts/linux/service.sh",
    "scripts/start.sh",
    "scripts/release.py",
    "template.json",
    "startup.json",
    "docs/startup.md",
    "src/app/db/startup/business/plan.json",
    "src/app/db/startup/framework/env.py",
    "src/app/db/startup/005.sql",
    "src/app/db/startup/objects-005.json",
    "src/app/db/startup/framework/versions/005_xinjing_jti_and_session_cleanup.py",
    "Dockerfile",
    ".dockerignore",
    "compose.yaml",
    "deploy/compose/compose.yaml",
    "deploy/compose/deploy.sh",
    "tests/ops/service-contract.sh",
    "docs/STATUS.md",
    "scripts/export_openapi.py",
    "src/app/bootstrap/init_app.py",
    "src/app/api/auth.py",
    "src/app/api/agent_access.py",
    "src/app/system/agent_access.py",
    "src/app/system/tooling.py",
    "src/app/sql/system/auth_find_reference.sql",
    "src/app/sql/system/auth_find_reference.oracle.sql",
    "tests/integration/test_agent_access.py",
    "src/app/api/admin.py",
    "src/app/api/xinjing.py",
    "src/app/system/xinjing.py",
    "src/app/system/xinjing_ticket.py",
    "src/app/system/xinjing_schemas.py",
    "src/app/sql/system/xinjing_sources.sql",
    "src/app/sql/system/xinjing_consume_ticket.sql",
    "src/app/sql/system/xinjing_consume_ticket.oracle.sql",
    "src/app/sql/system/xinjing_purge_expired_tickets.sql",
    "src/app/sql/system/xinjing_purge_expired_tickets.oracle.sql",
    "src/app/sql/system/auth_purge_expired_sessions.sql",
    "src/app/sql/system/auth_purge_expired_sessions.oracle.sql",
    "docs/database/xinjing-postgresql.sql",
    "docs/database/xinjing-oracle.sql",
    "tests/integration/test_xinjing.py",
    "src/app/api/example.py",
    "src/app/api/openapi.py",
    "src/app/system/management.py",
    "src/app/sql/system/audit.sql",
    "tests/integration/test_auth_api.py",
    "tests/system_store.py",
    "src/app/sql/system/auth_find_user.sql",
    "docs/README.md",
    "docs/guide.md",
    "docs/development.md",
    "docs/initialization.md",
    "docs/database/README.md",
    "scripts/windows/README.md",
    "scripts/windows/common.ps1",
    "scripts/windows/project.ps1",
    "scripts/windows/worker.ps1",
    "scripts/windows/process-job.cs",
    "scripts/windows/tests/control.tests.ps1",
    "scripts/windows/collect_linux_wheels.py",
)

IGNORED_DIRECTORIES = {
    ".git",
    ".venv",
    ".venv-windows",
    ".runtime",
    "dist",
    "node_modules",
    ".pytest_cache",
    ".ruff_cache",
    "__pycache__",
}
SCANNED_SUFFIXES = {".md", ".py", ".toml", ".sh", ".ps1", ".sql", ".json", ".lock", ".cs"}
SCANNED_NAMES = {".env.example", "build.env", ".gitattributes", ".gitignore"}


def _should_scan(path: Path) -> bool:
    relative = path.relative_to(TEMPLATE_ROOT)
    if any(part in IGNORED_DIRECTORIES for part in relative.parts):
        return False
    return path.suffix in SCANNED_SUFFIXES or path.name in SCANNED_NAMES


def _iter_scan_files() -> list[Path]:
    return [path for path in TEMPLATE_ROOT.rglob("*") if path.is_file() and _should_scan(path)]


class TemplateContractTests(unittest.TestCase):
    def test_backend_template_key_files_exist(self) -> None:
        self.assertFalse((TEMPLATE_ROOT / "docs/docs").exists())
        for relative_path in REQUIRED_PATHS:
            self.assertTrue(
                (TEMPLATE_ROOT / relative_path).is_file(),
                f"required backend template file is missing: {relative_path}",
            )

    def test_legacy_full_stack_layout_is_gone(self) -> None:
        self.assertFalse((TEMPLATE_ROOT / "frontend").is_dir())
        self.assertFalse((TEMPLATE_ROOT / "backend").is_dir())

    def test_sources_do_not_reference_legacy_identity_or_guide(self) -> None:
        for source_root in ("src", "scripts"):
            for path in (TEMPLATE_ROOT / source_root).rglob("*"):
                if not path.is_file() or not _should_scan(path):
                    continue
                content = path.read_text(encoding="utf-8")
                self.assertNotIn(
                    LEGACY_IDENTITY,
                    content,
                    str(path.relative_to(TEMPLATE_ROOT)),
                )
                self.assertNotIn(
                    LEGACY_GUIDE_PATH,
                    content,
                    str(path.relative_to(TEMPLATE_ROOT)),
                )

    def test_template_files_do_not_carry_legacy_identity(self) -> None:
        for path in _iter_scan_files():
            content = path.read_text(encoding="utf-8")
            self.assertNotIn(LEGACY_IDENTITY, content, str(path.relative_to(TEMPLATE_ROOT)))

    def test_initialization_guide_is_not_part_of_the_target_project(self) -> None:
        guide = (TEMPLATE_ROOT / "docs/initialization.md").read_text(encoding="utf-8")
        self.assertIn("不属于最终业务项目", guide)
        self.assertIn("--scope application", guide)
        self.assertIn("AUTH_COOKIE_PATH", guide)
        agents = (TEMPLATE_ROOT / "AGENTS.md").read_text(encoding="utf-8")
        self.assertIn("tests-template", agents)

    def test_database_boundary_and_startup_contract_stay_documented(self) -> None:
        agents = (TEMPLATE_ROOT / "AGENTS.md").read_text(encoding="utf-8")

        for requirement in ("禁止自动建库", "PostgreSQL", "Alembic", "生产默认", "Oracle", "不写库"):
            self.assertIn(requirement, agents)
        guide = (TEMPLATE_ROOT / "docs/initialization.md").read_text(encoding="utf-8")
        self.assertIn("版本化修订", guide)
        self.assertIn("不得自动接管", guide)
        self.assertIn("bash service.sh start local", agents)
        self.assertIn("bash service.sh stop", agents)
        self.assertIn(".venv-windows", agents)
        self.assertIn("src/app/bootstrap/", agents)


if __name__ == "__main__":
    unittest.main()
