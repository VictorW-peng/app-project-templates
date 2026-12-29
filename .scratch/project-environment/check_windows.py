"""Pass empty strings from a native parent. Never launch a real component."""
import os
from pathlib import Path
import subprocess
import unittest


ROOTS = sorted(Path(__file__).resolve().parents[2].glob("*-template"))


class Windows(unittest.TestCase):
    def test_selectors(self):
        for root in ROOTS:
            for shell in ("powershell.exe", "pwsh.exe"):
                with self.subTest(component=root.name, shell=shell):
                    # Even a broken controller refuses production on Windows before launching a process.
                    process = subprocess.run([shell, "-NoProfile", "-File", "service.ps1", "run", "production"],
                                             cwd=root, env=os.environ | {"APP_ENV": ""}, capture_output=True)
                    self.assertEqual(process.returncode, 2)

    def test_worker_chain(self):
        for root in ROOTS:
            with self.subTest(component=root.name):
                process = subprocess.run(["powershell.exe", "-NoProfile", "-File",
                                          "scripts/windows/tests/control.tests.ps1"], cwd=root,
                                         env=os.environ | {"EXPECT_EMPTY_OVERRIDE": "1", "AGENT_PROXY_TARGET": "",
                                                           "LOG_CONSOLE_FORMAT": "", "DATABASE_HOST": ""},
                                         capture_output=True, timeout=120)
                self.assertEqual(process.returncode, 0, process.stderr[-500:])


if __name__ == "__main__":
    unittest.main()
