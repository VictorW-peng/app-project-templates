"""No network. Run after packaging both JARs using JDK 17."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SCRATCH = ROOT / ".codex-temp"


class Declarations(unittest.TestCase):
    def test_dev_probe_resolves_selected_file(self):
        root = ROOT / "react-frontend-template"
        with tempfile.TemporaryDirectory(dir=SCRATCH) as tmp:
            private = Path(tmp) / "local.env"
            private.write_text("PUBLIC_PATH=/tools/\nAGENT_PROXY_TARGET=bad-marker\nOLD_ITEM=ignored\n")
            env = dict(os.environ, APP_ENV="local", APP_CONTAINER="1", AGENT_PROXY_TARGET="",
                       APP_ENV_FILE=str(private), SERVER_HOST="127.0.0.1", PROJECT_ID="quality-hub")
            env.pop("PUBLIC_PATH", None)
            # Ephemeral test listener. The production service controller and installed ports are untouched.
            script = """
                import { createServer } from 'vite';
                import { execFileSync } from 'node:child_process';
                import { strict as assert } from 'node:assert';
                const server = await createServer({ server: { host: '127.0.0.1', port: 0 } });
                try {
                    await server.listen(0);
                    process.env.SERVER_PORT = String(server.httpServer.address().port);
                    const listener = execFileSync(process.execPath, ['scripts/check-dev.mjs']).toString();
                    assert.equal(listener, '127.0.0.1 ' + process.env.SERVER_PORT + ' /tools/runtime-config.json');
                    const { promisify } = await import('node:util');
                    const { execFile } = await import('node:child_process');
                    await promisify(execFile)(process.execPath, ['scripts/check-dev.mjs','--health']);
                } finally {
                    await server.close();
                }
            """
            subprocess.run(["node", "--input-type=module", "-e", script], env=env, cwd=root, check=True, timeout=45)

    def test_business_conditions(self):
        for base in sorted(ROOT.glob("*-template")):
            if base.name.startswith("react"):
                continue  # loadConfigFromFile exercises Vite in the template's own test suite.
            with self.subTest(component=base.name), tempfile.TemporaryDirectory(dir=SCRATCH) as tmp:
                root = Path(tmp)
                data = json.loads((base / "startup.json").read_bytes())
                data["business_inputs"] = [
                    dict(data["inputs"][0], key="BIZ_TOKEN", defaults={}, required="blocking",
                         when={"environment": ["local", "test"]}, empty_allowed=False),
                    dict(data["inputs"][0], key="BIZ_LATER", defaults={}, required="deferred", when={})]
                for item in data["inputs"]:
                    if item["key"] == "SERVER_PORT":
                        item["defaults"]["local"] = "15577"
                (root / "startup.json").write_text(json.dumps(data))
                (root / ".env.local").write_text("OLD_ITEM=ignored\nDATABASE_HOST=localhost\n")
                backend = "backend" in base.name
                java = "java" in base.name
                if java:
                    jar = base / ("app-server/target/java-backend-template.jar" if backend else
                                  "target/java-service-template.jar")
                    cmd = [str(Path(os.environ["JAVA_HOME"]) / "bin/java.exe"), "-jar", str(jar), "--listener"]
                else:
                    shutil.copytree(base / "src", root / "src", ignore=shutil.ignore_patterns("__pycache__"))
                    module = "app.core.environment" if backend else "service_app.environment"
                    cmd = [sys.executable, "-B", "-c", f"from {module} import load_environment; "
                           "v=load_environment(); assert 'OLD_ITEM' not in v; print(v['SERVER_HOST'],v['SERVER_PORT'])"]
                env = dict(os.environ, APP_ENV="local", PYTHONPATH=str(root / "src"),
                           DATABASE_USERNAME="fixture", DATABASE_PASSWORD="fixture", TOKEN_SECRET="fixture",
                           AUTH_WEB_ORIGINS="https://example.invalid", APP_UPLOAD_DIR=str(root),
                           SERVER_HOST="192.168.10.25", CACHE_TYPE="database")
                for key in ("SERVER_PORT", "DATABASE_HOST", "APP_ENV_FILE", "BIZ_TOKEN", "BIZ_LATER", "REDIS_HOST"):
                    env.pop(key, None)

                def check(missing=None, **extra):
                    run = subprocess.run(cmd, env=env | extra, cwd=root, capture_output=True, timeout=50)
                    self.assertNotIn(b"private-marker", run.stdout + run.stderr)
                    if missing:
                        self.assertNotEqual(run.returncode, 0)
                        self.assertIn(missing.encode(), run.stderr)
                    else:
                        self.assertEqual(run.returncode, 0, run.stderr[-250:])
                        if extra.get("APP_ENV", "local") == "local":
                            self.assertIn(b"192.168.10.25 15577", run.stdout)

                check("BIZ_TOKEN")
                check("BIZ_TOKEN", BIZ_TOKEN="")
                check(BIZ_TOKEN="private-marker")
                prod = dict(APP_ENV="production", DATABASE_HOST="example.invalid")
                check("BIZ_LATER", **prod)
                check(**prod, BIZ_LATER="private-marker")
                if java and backend:
                    check("REDIS_HOST", **prod, BIZ_LATER="private-marker", CACHE_TYPE="redis", REDIS_PASSWORD="fixture")


if __name__ == "__main__":
    SCRATCH.mkdir(exist_ok=True)
    unittest.main()
