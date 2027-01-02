"""Exercise public service commands with only the tracked configuration."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


class StartupTests(unittest.TestCase):
    def test_local_default_and_explicit_redis(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name in ("service.ps1", "service.sh", "startup.json", "pom.xml"):
                shutil.copy(ROOT / name, root / name)
            shutil.copytree(ROOT / "scripts", root / "scripts")
            for folder in (".mvn","app-common","app-core","app-business","app-server","app-system"):
                (root / folder).mkdir()
                name = "maven-settings.xml" if folder == ".mvn" else "pom.xml"
                shutil.copy(ROOT / folder / name, root / folder / name)
            jar = Path("app-server/target/java-backend-template.jar")
            (root / jar.parent).mkdir()
            shutil.copy(ROOT / jar, root / jar)
            private = "TOKEN_SECRET=fixture\nDATABASE_PASSWORD=fixture\nDATABASE_USERNAME=app\n"
            (root / ".env.local").write_text(private)
            command = (["pwsh", "-NoProfile", "-File", "service.ps1"] if os.name == "nt"
                       else ["bash", "service.sh"])
            env = {k: v for k, v in os.environ.items()
                   if k.upper() in {"OS", "JAVA_HOME", "PATH", "SYSTEMROOT", "TEMP", "TMP", "HOME",
                                    "USERPROFILE", "PATHEXT", "PROGRAMFILES", "LOCALAPPDATA"}}

            def check(expected, **values):
                result = subprocess.run([*command, "check", "local"], cwd=root, env=env | values,
                                        capture_output=True, text=True, errors="replace", timeout=45)
                self.assertEqual(result.returncode, expected, result.stderr)
                self.assertNotIn("fixture", result.stdout + result.stderr)
                self.assertEqual(snapshot(), installed)
                return result.stdout + result.stderr

            def snapshot():
                return {p.relative_to(root): (p.stat().st_mtime_ns, p.read_bytes()) for p in
                        (root / ".runtime").rglob("*") if p.is_file()}

            installed = {}
            check(1)
            if os.name == "nt":
                subprocess.run(["pwsh", "-NoProfile", "-Command",
                    ". ./scripts/windows/common.ps1; . ./scripts/windows/project.ps1; "
                    "$ErrorActionPreference='Stop'; $null = [IO.Directory]::CreateDirectory($script:Runtime); "
                    "Save-MavenInputs (Get-MavenInputs); Save-MavenInputs (Get-MavenInputs)"],
                    env=env, cwd=root, check=True)
            else:
                subprocess.run(["bash","-ec",
                    "ROOT=$PWD; source scripts/linux/toolchain.sh; mkdir .runtime; maven_inputs > .runtime/maven-inputs"],
                    cwd=root, env=env, check=True)
            installed = snapshot()
            check(0)
            check(0, SERVER_HOST="192.168.10.25")
            declaration = json.loads((root / "startup.json").read_bytes())
            declaration["business_inputs"] = [dict(declaration["inputs"][0], key="BIZ_TOKEN", defaults={})]
            (root / "startup.json").write_text(json.dumps(declaration))
            self.assertIn("BIZ_TOKEN", check(1))
            check(0, BIZ_TOKEN="fixture")
            shutil.copy(ROOT / "startup.json", root)
            pom = root / "app-core/pom.xml"
            original = pom.read_bytes()
            pom.write_bytes(original + b" ")
            check(1)
            if os.name == "nt":
                # Stop before Maven or any runtime action, including when check was skipped.
                script = """
                    $ErrorActionPreference='Stop'
                    . ./scripts/windows/common.ps1
                    . ./scripts/windows/project.ps1
                    function Get-MavenTools { throw 'unexpected tool invocation' }
                    foreach ($action in 'prepare','build','start') {
                        try { Invoke-ProjectAction $action local http; exit 1 }
                        catch { if ($_.Exception.Message -notlike 'Missing or outdated Maven inputs*') { throw } }
                    }
                    exit 0
                """
                subprocess.run(["powershell.exe","-NoProfile","-Command",script],env=env,cwd=root,check=True)
            pom.write_bytes(original)
            self.assertIn("REDIS_PASSWORD", check(1, CACHE_TYPE="redis"))
            check(0, CACHE_TYPE="redis", REDIS_PASSWORD="fixture")
            check(1, DATABASE_MIGRATION_MODE="unknown")
            check(1, AGENT_BRIDGE_ENABLED="true")
            check(1, XJ_ENTRY_ENABLED="true")
            xj = dict(XJ_ENTRY_ENABLED="true", AUTH_LOGIN_MODE="xinjing", XJ_KID="key",
                      XJ_RESOURCE_CODE="sample", XJ_AUDIENCE="sample", XJ_PUBLIC_KEY_FILE=str(root/"pom.xml"))
            (root/".env.local").write_text(private + "XJ_FIRST_VISIT=base_role\n")
            check(1, **xj)
            check(0, **xj, XJ_BASE_ROLE_KEY="reader")
            check(0, **xj, XJ_FIRST_VISIT="pending")
            check(1, **xj, XJ_FIRST_VISIT="other")
            (root / ".env.local").write_text(private)
            check(1, DATABASE_HOST="")
            check(1, DATABASE_SSL_MODE="verify-full")
            check(1, APP_ENV_FILE="missing.env")
            check(1, DATABASE_PORT="5432?user=fixture")
            check(0)
            if os.name == "nt":
                receipt = root / ".runtime/windows/maven-inputs"
                os.link(receipt, root / "linked-input")
                check(1)

    def test_declaration(self):
        spec = json.loads((ROOT / "startup.json").read_text(encoding="utf-8"))
        self.assertEqual(spec["template"], "java-backend")
        self.assertIn("prepare", spec["actions"])
        self.assertEqual(spec["database"]["dba"], "docs/startup.md")
        self.assertEqual(spec["database"]["revisions"][0]["to"], "5")
        self.assertIn({"domain": "application", "from": "4", "to": "5"}, spec["database"]["revisions"])
        inputs = {item["key"]: item for item in spec["inputs"]}
        self.assertEqual(inputs["XJ_FIRST_VISIT"]["choices"], ["pending","prelinked","base_role"])
        self.assertEqual(inputs["REDIS_PASSWORD"]["when"]["cache"], ["redis"])
        self.assertNotIn("public", inputs["TOKEN_SECRET"]["sources"]["native"])
        self.assertEqual(inputs["TOKEN_SECRET"]["generate"], "token")
        self.assertEqual(inputs["CACHE_TYPE"]["defaults"]["local"], "database")
        for environment in ("test", "production"):
            self.assertEqual(inputs["CACHE_TYPE"]["defaults"][environment], "redis")
            self.assertEqual(inputs["DATABASE_MIGRATION_MODE"]["defaults"][environment], "validate")
