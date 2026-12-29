"""Exercise version selection and native bundle boundaries in a disposable business repo."""

import argparse
import importlib.util
import json
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path, PurePosixPath
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("ops_release", PROJECT / "scripts/release.py")
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)


class ReleaseInputTests(unittest.TestCase):
    def test_docker_copy_sources_are_in_release_inputs(self):
        inputs = set(map(PurePosixPath, release.INPUTS))
        for line in (PROJECT / "Dockerfile").read_text(encoding="utf-8").splitlines():
            if not line.startswith("COPY ") or line.startswith("COPY --from="):
                continue
            for name in line.split()[1:-1]:
                path = PurePosixPath(name)
                self.assertTrue(path in inputs or not inputs.isdisjoint(path.parents), name)

    def test_budget_relative_imports_resolve_with_only_released_scripts(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "scripts").mkdir()
            for name in release.INPUTS:
                if PurePosixPath(name).match("scripts/*.mjs"):
                    shutil.copyfile(PROJECT / name, root / name)
            (root / "dist/.vite").mkdir(parents=True)
            (root / "dist/main.js").write_bytes(b"export {};")
            (root / "dist/.vite/manifest.json").write_text(
                json.dumps({"index.html": {"isEntry": True, "file": "main.js"}})
            )
            result = subprocess.run(
                ["node", "scripts/check-bundle-budget.mjs"], cwd=root, capture_output=True, text=True
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("Bundle budget passed.", result.stdout)


@unittest.skipUnless(
    sys.platform.startswith("linux") and shutil.which("git"), "Linux and Git required"
)
class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = Path(temp.name)
        self.app = self.repo / "services" / "orders"
        self.app.mkdir(parents=True)
        mock = patch.object(release, "ROOT", self.app)
        mock.start()
        self.addCleanup(mock.stop)
        self.git("init", "-q")
        self.git("config", "user.name", "Release Fixture")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "core.autocrlf", "false")
        (self.repo / "sibling").write_text("excluded")
        for name in release.INPUTS:
            if name == "application.json":
                continue  # Generated when deriving a business project.
            original = PROJECT / name
            self.assertTrue(original.exists(), name)
            target = self.app / name
            if original.is_dir():
                target = target / "fixture"
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_text("fixture\n")
        (self.app / "deploy/source").mkdir()
        (self.app / "deploy/source/app.service.in").write_text("unit")
        (self.app / "scripts/linux/service.sh").write_text("lock_runtime() { :; }\n")
        (self.app / "scripts/linux/project.sh").write_text(
            'project_package() { echo "$ENVIRONMENT" > "$1/artifact"; }\n'
        )
        (self.app / "scripts/linux/.env.production").write_text("probe")
        (self.app / "scripts/linux/.env.private").write_text("not for release")
        (self.app / "scripts/linux/.venv-windows").mkdir()
        (self.app / "scripts/linux/.venv-windows/cache").write_text("excluded")
        template = json.loads((PROJECT / "template.json").read_text())
        (self.app / "template.json").write_text(json.dumps(template))
        self.manifest = {
            "name": "orders-api",
            "version": "1.2.3",
            "template": template["repository"],
            "template_dir": template["directory"],
            "baseline": {"commit": "1" * 40, "version": template["version"]},
            "project_dir": "services/orders",
        }
        self.tag = "orders/v1.2.3"
        self.snapshot()

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.repo, check=True, capture_output=True)

    def snapshot(self):
        (self.app / "application.json").write_text(json.dumps(self.manifest))
        self.git("add", "--all")
        self.git("commit", "-qm", "fixture")
        self.git("tag", "-f", self.tag)

    def test_tagged_subtree(self):
        tree, fields = release.metadata(self.tag)
        self.assertEqual(fields["RELEASE_VERSION"], "1.2.3")
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            root = work / "source"
            release.export_inputs(tree, root)
            self.assertTrue((root / "template.json").is_file())
            self.assertTrue((root / "scripts/check-bundle-budget.mjs").is_file())
            self.assertTrue((root / "scripts/bundle-budget.mjs").is_file())
            self.assertFalse((root / "sibling").exists())
            self.assertFalse((root / "scripts/linux/.env.production").exists())
            self.assertFalse((root / "scripts/linux/.env.private").exists())
            self.assertFalse((root / "scripts/linux/.venv-windows").exists())
            if sys.platform.startswith("linux"):
                bundle = release.native_package(root, work, fields)
                with tarfile.open(bundle) as archive:
                    self.assertEqual(archive.extractfile("artifact").read(), b"production\n")
                    self.assertIn("service.sh", archive.getnames())
                    self.assertNotIn("Dockerfile", archive.getnames())

    def test_sibling_changes_block_release(self):
        (self.repo / "sibling").write_text("modified")
        with self.assertRaisesRegex(ValueError, "clean"):
            release.metadata(self.tag)

    def test_wrong_tag_or_checkout(self):
        self.git("tag", "v1.2.4")
        with self.assertRaisesRegex(ValueError, "version"):
            release.metadata("v1.2.4")
        self.git("commit", "--allow-empty", "-qm", "different commit")
        with self.assertRaisesRegex(ValueError, "clean"):
            release.metadata(self.tag)

    def test_wrong_directory_or_baseline(self):
        for field, value in (("project_dir", "."), ("template", "wrong"), ("name", "../invalid")):
            with self.subTest(field=field):
                before = self.manifest[field]
                self.manifest[field] = value
                self.snapshot()
                with self.assertRaises(ValueError):
                    release.metadata(self.tag)
                self.manifest[field] = before

    def test_incomplete_template_baseline(self):
        self.manifest["baseline"]["commit"] = "incomplete"
        self.snapshot()
        with self.assertRaisesRegex(ValueError, "baseline"):
            release.metadata(self.tag)

    def test_existing_archive_is_retained(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        output = Path(temp.name)
        archive = output / "orders-api-1.2.3-source.tar.gz"
        archive.write_text("previous")
        args = argparse.Namespace(tag=self.tag, output=str(output), artifact="source")
        with self.assertRaisesRegex(ValueError, "replace"):
            release.release_application(args)
        self.assertEqual(archive.read_text(), "previous")

    def test_image_identity_conflict(self):
        _, values = release.metadata(self.tag)
        values["RELEASE_IMAGE"] = "example.invalid/orders-api:1.2.3"
        with patch.object(release, "capture", side_effect=["present", '[{"Config":{}}]']):
            with self.assertRaisesRegex(ValueError, "conflicts"):
                release.prepare_image(self.app, values)
        image = values["RELEASE_IMAGE"]
        with patch.object(release, "remote_config", return_value="different"):
            with patch.object(release.subprocess, "run") as run:
                with self.assertRaisesRegex(ValueError, "different content"):
                    release.push_image(image, "expected")
                run.assert_not_called()
        with patch.object(release, "remote_config", return_value="expected"):
            with patch.object(release.subprocess, "run") as run:
                release.push_image(image, "expected")
                run.assert_not_called()
        with patch.object(release, "remote_config", side_effect=[None, "expected"]):
            with patch.object(release.subprocess, "run") as run:
                release.push_image(image, "expected")
                run.assert_called_once_with(["docker", "push", image], check=True)


if __name__ == "__main__":
    unittest.main()
