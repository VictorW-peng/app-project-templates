"""Offline delivery checks. Run after Windows native builds. Never invokes Docker or publishes."""
import importlib.util
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import zipfile

import yaml

ROOT = Path(__file__).resolve().parents[2]
JAVA = ROOT / "java-backend-template"
PYTHON = ROOT / "python-backend-template"


def module(source):
    spec = importlib.util.spec_from_file_location(source.stem, source)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def app(folder, name="compose.yaml"):
    return yaml.safe_load((folder / name).read_bytes())["services"]["app"]


class Delivery(unittest.TestCase):
    def test_compositions(self):
        for directory in (JAVA, PYTHON):
            for folder in (directory, directory / "deploy/compose"):
                with self.subTest(component=directory.name, location=folder.name):
                    service = app(folder)
                    self.assertNotIn("env_file", service)
                    self.assertNotIn("APP_CONTAINER", service["environment"])
                    env = service["environment"]
                    self.assertEqual(env["APP_ENV"], "production")
                    self.assertEqual(env["DATABASE_TARGET_FILE"], "/app/.startup/targets/production.json")
                    for field in ("HOST", "PORT", "NAME", "USERNAME", "PASSWORD", "SSL_MODE", "SSL_ROOT_CERT", "MIGRATION_MODE"):
                        self.assertIsNone(env["DATABASE_" + field])
                    for key in ("FIRST_ADMIN_FILE", "DATABASE_MIGRATION_CREDENTIAL_FILE", "APP_ENV_FILE", "DATABASE_URL"):
                        self.assertNotIn(key, env)
                    self.assertFalse(any("__" in key for key in env))
                    volume = next(v for v in service["volumes"] if v.endswith(":/app/.startup/targets:ro"))
                    self.assertEqual(app(folder, "compose.prepare.yaml")["volumes"], [volume[:-2] + "rw"])
                    optional = app(folder, "compose.file.yaml")
                    mount, = optional["volumes"]
                    self.assertTrue(mount["read_only"])
                    self.assertFalse(mount["bind"]["create_host_path"])
                    self.assertEqual(mount["target"], optional["environment"]["APP_ENV_FILE"])
            release = (directory / "scripts/release.py").read_text(encoding="utf-8")
            self.assertIn('"compose.file.yaml", "compose.prepare.yaml"', release)
            deploy = (directory / "deploy/compose/deploy.sh").read_text(encoding="utf-8")
            self.assertIn("--env-file /dev/null", deploy)
            self.assertNotIn("handoff", deploy)

    def test_export_policy(self):
        for directory in ROOT.glob("*-template"):
            release = module(directory / "scripts/release.py")
            self.assertIn("startup.json", release.COMMON)
            self.assertNotIn(".env.production", release.COMMON)
            for name in (".env.production", "src/.env.local", "scripts/.startup/targets/local.json",
                         "deploy/.runtime/log", "src/first-admin.json", "src/secret.pem"):
                self.assertTrue(release.private(Path(name)))
            dockerfile = (directory / "Dockerfile").read_text()
            self.assertIn("startup.json", dockerfile)
            for line in dockerfile.splitlines():
                if line.startswith("COPY "):
                    self.assertNotIn(".env.", line)
                    self.assertNotIn(".startup", line)

    def test_clean_export_without_build_env(self):
        for source in (PYTHON, ROOT / "react-frontend-template"):
            with tempfile.TemporaryDirectory(dir=ROOT / ".codex-temp") as tmp:
                tree = Path(tmp) / "source"
                tree.mkdir()
                out = Path(tmp) / "out"
                release = module(source / "scripts/release.py")
                release.ROOT = tree
                for name in release.INPUTS:
                    if name in {"build.env", "application.json"}:
                        continue
                    src, dest = source / name, tree / name
                    dest.parent.mkdir(exist_ok=True, parents=True)
                    if src.is_dir():
                        shutil.copytree(src, dest, ignore=shutil.ignore_patterns("__pycache__", ".env*", ".runtime", ".startup"))
                    else:
                        shutil.copyfile(src, dest)
                (tree / "application.json").write_text("{}")
                def git(*args):
                    subprocess.run(["git", *args], cwd=tree, check=True, capture_output=True)
                git("init", "-q")
                git("add", "--", ".")
                git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                    "-c", "commit.gpgsign=false", "commit", "-qm", "fixture")
                git("-c", "tag.gpgsign=false", "tag", "fixture")
                release.export_inputs("fixture", out)
                self.assertTrue((out / "startup.json").is_file())
                self.assertFalse((out / "build.env").exists())
                self.assertFalse(any(release.private(f.relative_to(out)) for f in out.rglob("*")))

    def test_native_outputs(self):
        jar = JAVA / "app-server/target/java-backend-template.jar"
        with tempfile.TemporaryDirectory(dir=ROOT / ".codex-temp") as tmp:
            module(JAVA / "scripts/review_startup.py").export(Path(tmp) / "review", jar)
        with zipfile.ZipFile(jar) as archive:
            self.assertFalse(any(module_private(name) for name in archive.namelist()))
        dist = PYTHON / "dist"
        self.assertTrue((dist / "startup.json").is_file())
        self.assertTrue((dist / "src/app/db/startup/project-meta.sql").is_file())
        self.assertFalse(any(module_private(file.relative_to(dist)) for file in dist.rglob("*")))


def module_private(name):
    return any(part.startswith(".env") or part in {".startup", ".runtime", "first-admin.json"} for part in Path(name).parts)


if __name__ == "__main__":
    (ROOT / ".codex-temp").mkdir(exist_ok=True)
    unittest.main()
