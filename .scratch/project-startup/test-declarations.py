"""Cross-template public declarations, offline and independent of the initializer checkout."""
import json
from pathlib import Path
import tomllib
import unittest

ROOT = Path(__file__).resolve().parents[2]


class PublicContract(unittest.TestCase):
    def test_no_database(self):
        for name in ("java-service", "python-service", "react-frontend"):
            directory = ROOT / (name + "-template")
            data = json.loads((directory / "startup.json").read_text(encoding="utf-8"))
            self.assertEqual(data["template"], name)
            self.assertIsNone(data["database"])
            self.assertNotIn("prepare", data["actions"])
            keys = {entry["key"] for entry in data["inputs"]}
            self.assertEqual(keys, {"API_PROXY_TARGET"} if name == "react-frontend" else set())
            self.assertFalse(any(entry["sensitive"] for entry in data["inputs"]))
            if name == "python-service":
                source = tomllib.loads((directory / "pyproject.toml").read_text(encoding="utf-8"))
                self.assertEqual(source["project"]["requires-python"], ">=3.13,<3.14")


if __name__ == "__main__":
    unittest.main()
