"""Targeted offline tests for SETUP_LOCAL_UPDATE=1 dependency skip/reinstall across all 5 templates.

Exercises real project.ps1 (PowerShell) and project.sh (Git Bash) adapters with stubbed package managers,
verifying zero reinstall when receipts match, reinstall when lockfiles/POMs change, Java JAR receipt preservation,
and Python service CLI mode preservation.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


def bash_exe():
    if os.name == "nt":
        return str(Path(shutil.which("git")).parents[1] / "bin/bash.exe")
    return "bash"


def win_digest(root, names):
    hashes = [hashlib.sha256((root / n).read_bytes()).hexdigest().upper() for n in names]
    return hashlib.sha256("\n".join(hashes).encode("utf-8")).hexdigest()


class UpdateDepsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)

    def run_ps(self, script_text, cwd, extra_env=None):
        env = {k: os.environ[k] for k in ("PATH", "PATHEXT", "SystemRoot", "OS", "TEMP", "TMP") if k in os.environ}
        if extra_env:
            env.update(extra_env)
        return subprocess.run(
            ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script_text],
            cwd=cwd,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=30,
        )

    def run_bash(self, script_text, cwd, extra_env=None):
        env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "OS", "TEMP", "TMP") if k in os.environ}
        if extra_env:
            env.update(extra_env)
        return subprocess.run(
            [bash_exe(), "-euo", "pipefail", "-c", script_text],
            cwd=cwd,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=30,
        )

    @unittest.skipUnless(os.name == "nt", "Windows PowerShell adapter test")
    def test_java_templates_windows_skip_reinstall_and_preserve_jar_receipt(self):
        for name, modules in (
            ("java-backend-template", ["app-common", "app-core", "app-system", "app-business", "app-server"]),
            ("java-service-template", []),
        ):
            with self.subTest(template=name):
                fixture = self.base / f"win-{name}"
                (fixture / "scripts/windows").mkdir(parents=True)
                for fn in ("common.ps1", "jar.ps1", "project.ps1"):
                    shutil.copyfile(ROOT / name / "scripts/windows" / fn, fixture / "scripts/windows" / fn)
                (fixture / ".mvn").mkdir()
                (fixture / ".mvn/maven-settings.xml").write_text("<settings/>", encoding="utf-8")
                (fixture / "pom.xml").write_text("<project/>", encoding="utf-8")
                for mod in modules:
                    (fixture / mod).mkdir()
                    (fixture / mod / "pom.xml").write_text(f"<project>{mod}</project>", encoding="utf-8")
                (fixture / ".runtime/windows").mkdir(parents=True)
                (fixture / ".runtime/windows/jar-build").write_text("KEEP-JAR-RECEIPT", encoding="utf-8")

                inputs = ["pom.xml", *(f"{m}/pom.xml" for m in modules), ".mvn/maven-settings.xml"]
                receipt = "\n".join(
                    f"{p}:{base64.b64encode((fixture / p).read_bytes()).decode('ascii')}" for p in inputs
                )
                (fixture / ".runtime/windows/maven-inputs").write_text(receipt, encoding="utf-8", newline="\n")

                harness = (
                    ". ./scripts/windows/common.ps1\n"
                    ". ./scripts/windows/project.ps1\n"
                    "$script:mvnCalls = 0\n"
                    "function Get-MavenTools { $script:MavenVersion = 'stub' }\n"
                    "function Invoke-Maven([string[]]$Arguments) { $script:mvnCalls++ }\n"
                    "function Invoke-JarPackage([string]$Jar, [switch]$Reuse) { $script:mvnCalls++ }\n"
                    "Invoke-ProjectAction 'install' 'local' 'http'\n"
                    "Write-Output \"MVN_CALLS=$script:mvnCalls\"\n"
                )
                # 1) Unchanged POMs with SETUP_LOCAL_UPDATE=1 -> 0 Maven calls, jar-build preserved!
                res = self.run_ps(harness, fixture, {"SETUP_LOCAL_UPDATE": "1"})
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertIn("MVN_CALLS=0", res.stdout)
                self.assertEqual("KEEP-JAR-RECEIPT", (fixture / ".runtime/windows/jar-build").read_text(encoding="utf-8"))

                # 2) Changed pom.xml with SETUP_LOCAL_UPDATE=1 -> runs Maven and refreshes maven-inputs!
                (fixture / "pom.xml").write_text("<project>v2</project>", encoding="utf-8")
                res = self.run_ps(harness, fixture, {"SETUP_LOCAL_UPDATE": "1"})
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertNotIn("MVN_CALLS=0", res.stdout)

                # 3) Next update with unchanged v2 pom.xml -> skips reinstall again!
                res = self.run_ps(harness, fixture, {"SETUP_LOCAL_UPDATE": "1"})
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertIn("MVN_CALLS=0", res.stdout)

                # 4) Explicit install (no SETUP_LOCAL_UPDATE) -> always runs Maven!
                res = self.run_ps(harness, fixture)
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertNotIn("MVN_CALLS=0", res.stdout)

    @unittest.skipUnless(os.name == "nt", "Windows PowerShell adapter test")
    def test_react_windows_skip_reinstall_and_invalidate_on_lock_change(self):
        fixture = self.base / "win-react"
        (fixture / "scripts/windows").mkdir(parents=True)
        for fn in ("common.ps1", "project.ps1"):
            shutil.copyfile(ROOT / "react-frontend-template/scripts/windows" / fn, fixture / "scripts/windows" / fn)
        (fixture / "package.json").write_text("{}", encoding="utf-8")
        (fixture / "package-lock.json").write_text("lock-v1", encoding="utf-8")
        (fixture / ".npmrc").write_text("registry=https://registry.example.invalid/\n", encoding="utf-8")
        (fixture / "node_modules/vite/bin").mkdir(parents=True)
        (fixture / "node_modules/vite/bin/vite.js").write_text("// stub", encoding="utf-8")
        digest = win_digest(fixture, ("package.json", "package-lock.json", ".npmrc"))
        (fixture / "node_modules/.windows-dependencies.json").write_text(
            json.dumps({"digest": digest, "arch": "x64"}), encoding="utf-8"
        )

        harness = (
            ". ./scripts/windows/common.ps1\n"
            ". ./scripts/windows/project.ps1\n"
            "$script:npmCalls = 0\n"
            "function Get-NodeTools { $script:Node = 'stub'; $script:NpmCli = 'stub'; $env:NPM_CONFIG_REGISTRY = 'https://registry.example.invalid/' }\n"
            "function Invoke-Tool([string]$File, [string[]]$Arguments, [switch]$Capture) { if ($Capture) { return 'x64' } }\n"
            "function Remove-Outputs([string[]]$Names) { }\n"
            "function Invoke-Npm([string[]]$Arguments) { $script:npmCalls++ }\n"
            "Invoke-ProjectAction 'install' 'local' 'http'\n"
            "Write-Output \"NPM_CALLS=$script:npmCalls\"\n"
        )
        res = self.run_ps(harness, fixture, {"SETUP_LOCAL_UPDATE": "1"})
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertIn("NPM_CALLS=0", res.stdout)

        (fixture / "package-lock.json").write_text("lock-v2", encoding="utf-8")
        res = self.run_ps(harness, fixture, {"SETUP_LOCAL_UPDATE": "1"})
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertIn("NPM_CALLS=1", res.stdout)

    @unittest.skipUnless(os.name == "nt", "Windows PowerShell adapter test")
    def test_python_templates_windows_skip_reinstall_and_keep_cli_mode(self):
        for name, files in (
            ("python-backend-template", ("pyproject.toml", "uv.lock")),
            ("python-service-template", ("pyproject.toml", "uv.lock", "uv.toml")),
        ):
            with self.subTest(template=name):
                fixture = self.base / f"win-{name}"
                (fixture / "scripts/windows").mkdir(parents=True)
                for fn in ("common.ps1", "project.ps1"):
                    shutil.copyfile(ROOT / name / "scripts/windows" / fn, fixture / "scripts/windows" / fn)
                (fixture / ".venv-windows/Scripts").mkdir(parents=True)
                (fixture / ".venv-windows/Scripts/python.exe").write_text("stub", encoding="utf-8")
                (fixture / ".runtime/windows").mkdir(parents=True)
                for fn in files:
                    (fixture / fn).write_text(f"{fn}-v1", encoding="utf-8")
                    (fixture / ".venv-windows" / f".installed-{fn}").write_text(f"{fn}-v1", encoding="utf-8")
                if name == "python-service-template":
                    (fixture / ".venv-windows/.service-mode").write_text("cli", encoding="utf-8")

                harness = (
                    ". ./scripts/windows/common.ps1\n"
                    ". ./scripts/windows/project.ps1\n"
                    "$script:uvCalls = 0\n"
                    "function Require-Tool([string]$Name) { return 'stub-uv' }\n"
                    "function Invoke-Tool([string]$File, [string[]]$Arguments, [switch]$Capture) {\n"
                    "  if ($File -eq 'stub-uv') {\n"
                    "    $script:uvCalls++\n"
                    "    if ($Arguments[0] -eq 'export') { [IO.File]::WriteAllText($Arguments[-1], '', $script:Utf8) }\n"
                    "    Write-Output ('UV=' + ($Arguments -join ' '))\n"
                    "  }\n"
                    "}\n"
                    "Invoke-ProjectAction 'install' 'local' 'http'\n"
                    "Write-Output \"UV_CALLS=$script:uvCalls\"\n"
                )
                # 1) Receipts match -> 0 uv calls!
                res = self.run_ps(harness, fixture, {"SETUP_LOCAL_UPDATE": "1"})
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertIn("UV_CALLS=0", res.stdout)

                # 2) Lock changes -> runs uv; python-service preserves cli mode (no --extra http)!
                (fixture / "uv.lock").write_text("uv.lock-v2", encoding="utf-8")
                res = self.run_ps(harness, fixture, {"SETUP_LOCAL_UPDATE": "1"})
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertNotIn("UV_CALLS=0", res.stdout)
                if name == "python-service-template":
                    self.assertNotIn("--extra http", res.stdout)
                    self.assertEqual("cli", (fixture / ".venv-windows/.service-mode").read_text(encoding="utf-8").strip())

    def test_linux_project_scripts_skip_reinstall_under_update_flag(self):
        # 1) Java service + Java backend Linux project_install skip when maven-inputs matches.
        for name, modules in (
            ("java-backend-template", ["app-common", "app-core", "app-system", "app-business", "app-server"]),
            ("java-service-template", []),
        ):
            with self.subTest(linux_template=name):
                fixture = self.base / f"lnx-{name}"
                (fixture / "scripts/linux").mkdir(parents=True)
                for fn in ("service.sh", "project.sh", "toolchain.sh", "runtime.sh"):
                    shutil.copyfile(ROOT / name / "scripts/linux" / fn, fixture / "scripts/linux" / fn)
                (fixture / ".mvn").mkdir()
                (fixture / ".mvn/maven-settings.xml").write_text("<settings/>", encoding="utf-8")
                (fixture / "pom.xml").write_text("<project/>", encoding="utf-8")
                for mod in modules:
                    (fixture / mod).mkdir()
                    (fixture / mod / "pom.xml").write_text(f"<project>{mod}</project>", encoding="utf-8")
                (fixture / ".runtime").mkdir()
                script = (
                    "ROOT=$PWD; ENVIRONMENT=local; source scripts/linux/service.sh; source scripts/linux/project.sh\n"
                    "check_toolchain() { MAVEN=(stub_mvn); }\n"
                    "stub_mvn() { echo MVN_CALLED; }\n"
                    "resolve_dependencies() { echo MVN_CALLED; maven_inputs > \"$RUNTIME/maven-inputs\"; }\n"
                    "compile_jar() { echo COMPILE_CALLED; }\n"
                    "maven_inputs > \"$RUNTIME/maven-inputs\"\n"
                    "SETUP_LOCAL_UPDATE=1 project_install\n"
                    "echo CHANGED > pom.xml\n"
                    "SETUP_LOCAL_UPDATE=1 project_install\n"
                )
                res = self.run_bash(script, fixture)
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertIn("skipping reinstall", res.stdout)
                self.assertIn("MVN_CALLED", res.stdout)

        # 2) React & Python Linux project_install safely trap fail() in subshell and skip when ready.
        for name, ready_fn in (
            ("react-frontend-template", "frontend_ready"),
            ("python-backend-template", "python_ready"),
            ("python-service-template", "python_ready"),
        ):
            with self.subTest(linux_template=name):
                fixture = self.base / f"lnx-{name}"
                (fixture / "scripts/linux").mkdir(parents=True)
                for fn in ("service.sh", "project.sh"):
                    shutil.copyfile(ROOT / name / "scripts/linux" / fn, fixture / "scripts/linux" / fn)
                script = (
                    f"ROOT=$PWD; ENVIRONMENT=local; source scripts/linux/service.sh; source scripts/linux/project.sh\n"
                    f"{ready_fn}() {{ return 0; }}\n"
                    "SETUP_LOCAL_UPDATE=1 project_install\n"
                    f"{ready_fn}() {{ fail 'stale deps'; }}\n"
                    "frontend_tools() { echo REACHED_INSTALL; exit 0; }\n"
                    "uv() { echo REACHED_INSTALL >&2; return 99; }\n"
                    "(SETUP_LOCAL_UPDATE=1 project_install) || rc=$?\n"
                    "if [[ ${rc:-0} -eq 0 ]]; then :; fi\n"
                )
                res = self.run_bash(script, fixture)
                self.assertEqual(0, res.returncode, res.stderr + res.stdout)
                self.assertIn("skipping reinstall", res.stdout)
                self.assertIn("REACHED_INSTALL", res.stdout + res.stderr)


if __name__ == "__main__":
    unittest.main()
