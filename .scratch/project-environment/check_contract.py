"""Offline public contract checks. No runtime input, database or network required."""
import json
from pathlib import Path
import subprocess
import unittest


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


class PublicContract(unittest.TestCase):
    def test_protocol(self):
        protocol = HERE / "protocol-v2"
        for path in ("java-backend-template/app-server/src/main/resources/db",
                     "python-backend-template/src/app/db/startup"):
            resources = ROOT / path
            sql = (resources / "project-meta.sql").read_bytes()
            self.assertNotIn(b"\r", sql)
            self.assertEqual((protocol / "project-meta.sql").read_bytes(), sql)
            expected = json.loads((protocol / "shape.json").read_bytes())
            actual = json.loads((resources / "shape.json").read_bytes())
            self.assertEqual({k: actual[k] for k in expected}, expected)
            for name in ("reviewed.json", "reviewed.sql", "agent-streams.sql", "agent-business.json", "ownership.sql", "functions.sql"):
                reference = ROOT / "python-backend-template/src/app/db/startup" / name
                self.assertEqual(reference.read_text(encoding="utf-8"),
                                 (resources / name).read_text(encoding="utf-8"))
            self.assertIn("eol: lf", git("check-attr", "eol", "--", path + "/project-meta.sql"))

    def test_declarations(self):
        for directory in ROOT.glob("*-template"):
            data = json.loads((directory / "startup.json").read_bytes())
            self.assertEqual(2, data["schema_version"])
            inputs = {i["key"]: i for i in data["inputs"] + data["business_inputs"]}
            example = (directory / ".env.example").read_text(encoding="utf-8")
            self.assertEqual([directory.name + "/.env.example"],
                             git("ls-files", "--", directory.name + "/.env*").splitlines())
            for key in ("PROJECT_ID", "APP_NAME", "SERVER_HOST", "SERVER_PORT"):
                self.assertIn(key, inputs)
            for key, item in inputs.items():
                if item["scope"] == "first_admin":
                    self.assertNotIn(key + "=", example)
                    continue
                value = item["defaults"].get("local")
                self.assertIn(f"# {key}=" if value is None else f"{key}={value}", example.splitlines())
                if item["sensitive"]:
                    self.assertFalse(item["defaults"])
            for path in (".env.local", ".env.test", ".env.production", ".env.private",
                         ".startup/targets/local.json", ".runtime/windows/state"):
                self.assertTrue(git("check-ignore", "--", directory.name + "/" + path))


if __name__ == "__main__":
    unittest.main()
