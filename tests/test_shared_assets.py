"""Exercise the repository sync command without writing to any template."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = Path("scripts/sync_shared_assets.py")
SETUPS = [
    Path(template) / "scripts/setup_local.py"
    for template in (
        "java-backend-template",
        "python-backend-template",
        "java-service-template",
        "python-service-template",
        "react-frontend-template",
    )
]
JAVA = Path("java-backend-template/app-server/src/main/resources/db")
PYTHON = Path("python-backend-template/src/app/db/startup")
META = b'{\n    "2": [["table", "example", true]]\n  }'
REVIEW = (
    b'{\n  "project_meta": ' + META
    + b',\n  "agentscope": {"0005_voice_profiles": [["table", "voice"]]},'
    + b'\n  "agent_app": {"0011_native_thinking": [["table", "native"]]}\n}\n'
)


def run_command(root, *args):
    return subprocess.run(
        [sys.executable, "-B", root / SCRIPT, *args],
        cwd=root,
        capture_output=True,
        text=True,
    )


class SharedAssetTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.files = {
            SCRIPT: (ROOT / SCRIPT).read_bytes(),
            **dict.fromkeys(SETUPS, b"print('hello')\n"),
            JAVA / "project-meta.sql": b"SELECT 1;\n",
            PYTHON / "project-meta.sql": b"SELECT 1;\n",
            JAVA / "reviewed.json": REVIEW,
            PYTHON / "reviewed.json": REVIEW,
        }
        for name, content in self.files.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)

    def snapshot(self):
        return {name: (self.root / name).read_bytes() for name in self.files}

    def test_repository_is_in_sync(self):
        result = run_command(ROOT, "--check")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_default_and_explicit_check_are_read_only(self):
        for args in ((), ("--check",)):
            result = run_command(self.root, *args)
            self.assertEqual(result.returncode, 0, result.stderr)
        for name in [
            *SETUPS[1:],
            PYTHON / "project-meta.sql",
            PYTHON / "reviewed.json",
        ]:
            with self.subTest(path=name):
                path = self.root / name
                if name.suffix == ".json":
                    path.write_bytes(self.files[name].replace(b"true", b"false"))
                else:
                    path.write_bytes(b"drift\n")
                before = self.snapshot()
                result = run_command(self.root, "--check")
                self.assertEqual(result.returncode, 1, result.stderr)
                self.assertIn(name.as_posix(), result.stderr)
                self.assertEqual(self.snapshot(), before)
                path.write_bytes(self.files[name])

    def test_sync_checks_both_agent_domains_and_replaces_the_whole_review(self):
        target = self.root / PYTHON / "reviewed.json"
        for value in (b"voice", b"native"):
            with self.subTest(value=value):
                drift = REVIEW.replace(value, b"changed")
                target.write_bytes(drift)
                self.assertEqual(run_command(self.root, "--check").returncode, 1)
                self.assertEqual(target.read_bytes(), drift)
                self.assertEqual(run_command(self.root, "--sync").returncode, 0)
                self.assertEqual(target.read_bytes(), REVIEW)
                self.assertEqual(run_command(self.root, "--check").returncode, 0)

    def test_sync_normalizes_lf_for_all_shared_files(self):
        for name in (SETUPS[0], JAVA / "project-meta.sql"):
            (self.root / name).write_bytes(self.files[name].replace(b"\n", b"\r\n"))
        source = JAVA / "reviewed.json"
        (self.root / source).write_bytes(
            self.files[source].replace(META, META.replace(b"\n", b"\r\n"))
        )
        (self.root / SETUPS[-1]).write_bytes(b"drift\n")
        (self.root / PYTHON / "project-meta.sql").write_bytes(b"SELECT 2;\n")
        target = PYTHON / "reviewed.json"
        (self.root / target).write_bytes(
            self.files[target].replace(META, META.replace(b" ", b""))
        )
        before = self.snapshot()
        self.assertEqual(run_command(self.root).returncode, 1)
        self.assertEqual(self.snapshot(), before)
        result = run_command(self.root, "--sync")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.snapshot(), self.files)
        self.assertEqual(run_command(self.root, "--check").returncode, 0)

    def test_invalid_review_stops_sync_before_writing(self):
        (self.root / SETUPS[1]).write_bytes(b"drift\n")
        for invalid in (
            b"{",
            b"{}",
            b'{"project_meta": null}',
            b'{"project_meta":{},"project_meta":{}}',
            REVIEW.replace(b'"agent_app":', b'"agent_app": {}, "agent_app":'),
            REVIEW.replace(b'"agentscope":', b'"unknown":'),
        ):
            with self.subTest(invalid=invalid):
                (self.root / JAVA / "reviewed.json").write_bytes(invalid)
                before = self.snapshot()
                result = run_command(self.root, "--sync")
                self.assertEqual(result.returncode, 1, result.stderr)
                self.assertIn("reviewed.json", result.stderr)
                self.assertEqual(self.snapshot(), before)
