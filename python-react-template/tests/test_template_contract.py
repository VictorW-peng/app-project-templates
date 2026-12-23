from __future__ import annotations

import unittest
from pathlib import Path


REPOSITORY_ROOT = Path(__file__).resolve().parents[1]


class TemplateContractTests(unittest.TestCase):
    def test_initialization_guide_is_not_part_of_the_target_project(self) -> None:
        framework_guide = (REPOSITORY_ROOT / "docs/template-initialization.md").read_text(
            encoding="utf-8"
        )
        agents = (REPOSITORY_ROOT / "AGENTS.md").read_text(encoding="utf-8")

        self.assertIn("docs/template-initialization.md", framework_guide)
        self.assertIn("不属于最终业务项目", framework_guide)
        self.assertIn("不得把该模板控制文档和根模板测试复制", agents)

        for source_root in (REPOSITORY_ROOT / "frontend", REPOSITORY_ROOT / "backend"):
            for path in source_root.rglob("*"):
                if path.is_file() and path.suffix in {".md", ".py", ".mjs", ".ts", ".tsx"}:
                    self.assertNotIn(
                        "docs/template-initialization.md",
                        path.read_text(encoding="utf-8"),
                        str(path.relative_to(REPOSITORY_ROOT)),
                    )

    def test_target_project_keeps_ai_development_tools(self) -> None:
        required_paths = (
            ".gitattributes",
            ".gitignore",
            "AGENTS.md",
            "docs/development.md",
            "docs/README.md",
            "README.md",
            "frontend/AGENTS.md",
            "frontend/scripts/generate-module.mjs",
            "frontend/scripts/module-contract.example.json",
            "frontend/scripts/sync-openapi.mjs",
            "frontend/src/modules/reference-examples/README.md",
            "frontend/openapi/openapi.json",
            "frontend/src/generated/api/types.gen.ts",
            "frontend/runtime-config/runtime-config.local.json",
            "frontend/runtime-config/runtime-config.test.json",
            "frontend/runtime-config/runtime-config.production.json",
            "frontend/.env.local",
            "frontend/.env.test",
            "frontend/.env.production",
            "frontend/build.env",
            "frontend/package-lock.json",
            "backend/AGENTS.md",
            "backend/docs/database/README.md",
            "backend/docs/database/system-management-postgresql.sql",
            "backend/docs/database/system-management-oracle.sql",
            "backend/docs/database/system-management-seed-postgresql.template.sql",
            "backend/docs/database/system-management-seed-oracle.template.sql",
            "backend/scripts/export_openapi.py",
            "backend/.env.local",
            "backend/.env.test",
            "backend/.env.production",
            "backend/build.env",
            "backend/uv.lock",
        )

        for relative_path in required_paths:
            self.assertTrue(
                (REPOSITORY_ROOT / relative_path).is_file(),
                f"required target-project tool is missing: {relative_path}",
            )

        development_guide = (REPOSITORY_ROOT / "docs/development.md").read_text(
            encoding="utf-8"
        )
        for required_command in (
            "generate:module",
            "antd:query",
            "antd:lint",
            "api:check",
            "api:sync",
            "verify.sh",
        ):
            self.assertIn(required_command, development_guide)

    def test_common_standards_are_shared_and_python_contracts_stay_local(self) -> None:
        shared = REPOSITORY_ROOT / "standards"
        if not shared.is_dir():
            shared = REPOSITORY_ROOT.parent / "standards"
        for name in (
            "frontend/ai-feature-development-standard.md",
            "frontend/ai-ui-design-engineering-standard.md",
            "templates/frontend/ai-ui-design-brief.md",
            "database/postgresql-database-standard-v1.1.md",
        ):
            self.assertTrue((shared / name).is_file(), name)
        for name in ("database-compatibility-standard.md", "sql-mapper.md"):
            self.assertTrue((REPOSITORY_ROOT / "backend/docs/standards" / name).is_file())
        self.assertFalse((REPOSITORY_ROOT / "frontend/docs/standards/ai-ui-design-engineering-standard.md").exists())
        self.assertTrue((REPOSITORY_ROOT / "docs/template-initialization.md").is_file())

    def test_tracked_environment_files_are_documented_as_non_sensitive_templates(self) -> None:
        framework_guide = (REPOSITORY_ROOT / "docs/template-initialization.md").read_text(
            encoding="utf-8"
        )

        self.assertIn("已跟踪的 `.env.local`、`.env.test`、`.env.production`", framework_guide)
        self.assertIn("真实凭据通过进程环境或目标运行环境注入", framework_guide)
        self.assertIn(".env.*.local", (REPOSITORY_ROOT / "frontend/.gitignore").read_text())
        self.assertIn(".env.*.local", (REPOSITORY_ROOT / "backend/.gitignore").read_text())

    def test_project_name_and_target_directory_derive_default_technical_names(self) -> None:
        framework_guide = (REPOSITORY_ROOT / "docs/template-initialization.md").read_text(
            encoding="utf-8"
        )

        self.assertIn("默认只要求用户提供项目名称和新项目的完整目标目录", framework_guide)
        self.assertIn("项目名称：{项目名称}", framework_guide)
        self.assertIn("创建目录：{新项目完整目标目录}", framework_guide)
        self.assertIn("不再自动追加项目名", framework_guide)
        self.assertIn("`<project-id>-frontend`", framework_guide)
        self.assertIn("`<project-id>-backend`", framework_guide)
        self.assertIn("不逐项询问", framework_guide)
        self.assertIn("禁止覆盖现有项目", framework_guide)

    def test_target_project_initialization_is_static_and_does_not_build(self) -> None:
        framework_guide = (REPOSITORY_ROOT / "docs/template-initialization.md").read_text(
            encoding="utf-8"
        )
        agents = (REPOSITORY_ROOT / "AGENTS.md").read_text(encoding="utf-8")

        self.assertIn("新项目初始化不是代码验收", framework_guide)
        self.assertIn("只做静态核对", framework_guide)
        self.assertIn("不得在目标项目安装依赖", framework_guide)
        self.assertIn("不逐项罗列复制内容、工具或未运行的验证", framework_guide)
        self.assertIn("新项目初始化只做文件复制、项目标识替换和文档改写", agents)

    def test_development_risk_controls_are_explicit(self) -> None:
        agents = (REPOSITORY_ROOT / "AGENTS.md").read_text(encoding="utf-8")
        development_guide = (REPOSITORY_ROOT / "docs/development.md").read_text(
            encoding="utf-8"
        )

        for document in (agents, development_guide):
            self.assertTrue(
                "禁止自动建库、建 schema、建表" in document
                or "不得自动建库、建 schema、建表" in document
            )
            self.assertIn("bash ./start.sh local", document)
            self.assertIn("bash ./stop.sh", document)
        self.assertIn("未经授权不得连接 134", development_guide)


if __name__ == "__main__":
    unittest.main()
