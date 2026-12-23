"""Checks for the generic documentation library only; project contracts stay local."""

from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = ROOT / "standards"


class GenericDocumentationTests(unittest.TestCase):
    def test_shared_markdown_links_resolve(self):
        errors = []
        for path in LIBRARY.rglob("*.md"):
            for target in re.findall(r"\]\(([^)]+)\)", path.read_text(encoding="utf-8")):
                target = target.split("#", 1)[0]
                if not target or "://" in target or target.startswith(("mailto:", "data:")):
                    continue
                if not (path.parent / target).exists():
                    errors.append((str(path.relative_to(ROOT)), target))
        self.assertEqual(errors, [])

    def test_shared_library_has_no_project_specific_contract_documents(self):
        project_documents = {
            "backend-api-development-standard.md", "business-module-development-standard.md",
            "enterprise-backend-development-standard.md", "error-code-standard.md",
            "spring-boot-ruoyi-development-standard.md", "database-compatibility-standard.md",
            "sql-mapper.md", "xinjing-integrated-ai-app-ui-standard-v3.2.md",
            "business-module-blueprint.md", "backend-feature-design-template.md",
            "template-initialization.md", "initialization.md",
        }
        self.assertFalse(project_documents & {path.name for path in LIBRARY.rglob("*.md")})

    def test_generic_java_rules_do_not_define_platform_modules(self):
        for name in ("alibaba-java-taishan-coding-standard.md", "spring-boot-common-development-standard.md"):
            text = (LIBRARY / "java" / name).read_text(encoding="utf-8")
            for symbol in ("platform-business", "AjaxResult", "TableDataInfo", "SysConfigController"):
                self.assertNotIn(symbol, text)

    def test_shared_reference_materials_exist(self):
        for name in (
            "python/python-development-standard.md",
            "frontend/ai-ui-design-engineering-standard.md",
            "frontend/ai-feature-development-standard.md",
            "database/postgresql-database-standard-v1.1.md",
            "ui/xinjing-integrated-ai-app-ui-standard-20260604.md",
            "ui/xinjing-integrated-ai-app-ui-standard-v3.2.html",
            "templates/frontend/ai-ui-design-brief.md", "templates/service-feature-design.md",
        ):
            self.assertTrue((LIBRARY / name).is_file(), name)


if __name__ == "__main__":
    unittest.main()
