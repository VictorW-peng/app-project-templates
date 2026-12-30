"""Targeted offline engine tests for scripts/setup_local.py sync and update.

Uses disposable isolated Git repositories under .codex-temp or system temp,
with zero database connections, zero network calls, and zero real secrets.
"""
from contextlib import redirect_stderr, redirect_stdout
from importlib.util import module_from_spec, spec_from_file_location
from io import StringIO
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = sorted(ROOT.glob("*-template"))


def git(directory, *args):
    return subprocess.run(["git", *args], cwd=directory, check=True, capture_output=True)


def load_module(path):
    spec = spec_from_file_location("setup_local_test", path)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class EnvSyncTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.clean_env = {
            k: os.environ[k]
            for k in ("PATH", "PATHEXT", "SystemRoot", "SYSTEMROOT", "HOME", "TEMP", "TMP", "OS")
            if k in os.environ
        }
        self.clean_env.update(
            DATABASE_USERNAME="proc-user-secret",
            DATABASE_PASSWORD="proc-pass-secret",
        )
        guard = patch.dict(os.environ, self.clean_env, clear=True)
        guard.start()
        self.addCleanup(guard.stop)

    def make_repo(self, template_dir, *, copy_script=True, mutate_declaration=None):
        repo = self.base / f"repo-{template_dir.name}-{len(list(self.base.iterdir()))}"
        repo.mkdir()
        git(repo, "init", "-q")
        for name in (".gitignore", ".env.example"):
            shutil.copyfile(template_dir / name, repo / name)
        declaration = json.loads((template_dir / "startup.json").read_text(encoding="utf-8-sig"))
        if mutate_declaration:
            mutate_declaration(declaration)
        (repo / "startup.json").write_text(json.dumps(declaration, ensure_ascii=False, indent=2), encoding="utf-8")
        if copy_script:
            (repo / "scripts").mkdir()
            shutil.copyfile(template_dir / "scripts/setup_local.py", repo / "scripts/setup_local.py")
        return repo, load_module(template_dir / "scripts/setup_local.py")

    def install_stub_controller(self, repo):
        log_file = repo / "calls.log"
        if os.name == "nt":
            (repo / "service.ps1").write_text(
                "param([string]$Action, [string]$Option)\n"
                "$upd = if ($env:SETUP_LOCAL_UPDATE) { $env:SETUP_LOCAL_UPDATE } else { '0' }\n"
                "$cfg = if ($env:DATABASE_PASSWORD -or $env:OLD_LEAK_KEY) { 'PRESENT' } else { 'STRIPPED' }\n"
                "Add-Content -LiteralPath (Join-Path $PSScriptRoot 'calls.log') "
                "-Value \"$Action $Option update=$upd cfg=$cfg\" -Encoding UTF8\n"
                "exit 0\n",
                encoding="utf-8",
            )
        else:
            stub = repo / "service.sh"
            stub.write_text(
                "#!/usr/bin/env bash\n"
                "cfg=STRIPPED\n"
                "if [[ -n \"${DATABASE_PASSWORD:-}\" || -n \"${OLD_LEAK_KEY:-}\" ]]; then cfg=PRESENT; fi\n"
                "echo \"$1 ${2:-} update=${SETUP_LOCAL_UPDATE:-0} cfg=$cfg\" >> calls.log\n",
                encoding="utf-8",
                newline="\n",
            )
            stub.chmod(0o700)
        return log_file

    def run_cli(self, repo, phase, extra_env=None):
        env = dict(self.clean_env)
        if extra_env:
            env.update(extra_env)
        return subprocess.run(
            [sys.executable, "-I", "-B", "-X", "utf8", str(repo / "scripts/setup_local.py"), phase],
            cwd=repo,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=25,
        )

    def test_five_templates_identical_script(self):
        self.assertEqual(5, len(TEMPLATES))
        hashes = {(t / "scripts/setup_local.py").read_bytes() for t in TEMPLATES}
        self.assertEqual(1, len(hashes))

    def test_backfill_three_envs_preserves_existing_and_is_idempotent(self):
        def add_items(decl):
            decl["business_inputs"] = [
                {
                    "key": "BIZ_FEATURE_FLAG",
                    "kind": "boolean",
                    "scope": "runtime",
                    "sensitive": False,
                    "when": {},
                    "required": "optional",
                    "sources": {"native": ["process", "environment_private"]},
                    "purpose": "新增三环境默认值测试",
                    "remedy": "核对 BIZ_FEATURE_FLAG",
                    "empty_allowed": False,
                    "group": "业务测试",
                    "defaults": {"local": "local-on", "test": "test-on", "production": "prod-on"},
                },
                {
                    "key": "BIZ_NONPROD_ONLY",
                    "kind": "string",
                    "scope": "runtime",
                    "sensitive": False,
                    "when": {"environment": ["local", "test"]},
                    "required": "optional",
                    "sources": {"native": ["process", "environment_private"]},
                    "purpose": "仅非生产环境的注释槽位",
                    "remedy": "核对 BIZ_NONPROD_ONLY",
                    "empty_allowed": True,
                    "group": "业务测试",
                    "defaults": {"local": "dev-only"},
                },
                {
                    "key": "BIZ_API_SECRET",
                    "kind": "secret",
                    "scope": "runtime",
                    "sensitive": True,
                    "when": {},
                    "required": "optional",
                    "sources": {"native": ["process", "environment_private"]},
                    "purpose": "敏感槽位。敏感项，由运行环境注入。",
                    "remedy": "核对 BIZ_API_SECRET",
                    "empty_allowed": False,
                    "group": "业务测试",
                    "defaults": {},
                },
            ]

        repo, mod = self.make_repo(ROOT / "react-frontend-template", mutate_declaration=add_items)
        # Pre-seed existing 3 env files with CRLF, custom comments, explicit values, empty values, custom & expired keys.
        local_seed = (
            b"# user comment keep\r\n"
            b"PROJECT_ID=custom-proj\r\n"
            b"SERVER_PORT=15999\r\n"
            b"AGENT_PROXY_TARGET=\r\n"
            b"CUSTOM_PASSWORD=\"my $ # secret\"\r\n"
            b"EXPIRED_OLD_ITEM=keep-me\r\n"
        )
        test_seed = b"# test header\nPROJECT_ID=custom-proj\nCUSTOM_TEST_BLANK=\n"
        prod_seed = b"# prod header\nPROJECT_ID=custom-proj\n"
        (repo / ".env.local").write_bytes(local_seed)
        (repo / ".env.test").write_bytes(test_seed)
        (repo / ".env.production").write_bytes(prod_seed)

        out = StringIO()
        with patch.dict(os.environ, {"BIZ_API_SECRET": "process-secret-never-write", "APP_NAME": "proc-app-never-write"}):
            with redirect_stdout(out), redirect_stderr(out), patch("sys.stdin.isatty", return_value=False):
                _, ready = mod.sync_environment(repo, "launch")
        self.assertTrue(ready)
        self.assertFalse((repo / mod.PENDING).exists())

        local_raw = (repo / ".env.local").read_bytes()
        test_raw = (repo / ".env.test").read_bytes()
        prod_raw = (repo / ".env.production").read_bytes()

        # Preserves original prefix, CRLF, comments, explicit overrides, empty values, passwords, expired keys.
        self.assertTrue(local_raw.startswith(local_seed))
        self.assertTrue(test_raw.startswith(test_seed))
        self.assertTrue(prod_raw.startswith(prod_seed))
        self.assertIn(b"\r\nBIZ_FEATURE_FLAG=local-on\r\n", local_raw)

        # Process env never written to disk; declared default written for APP_NAME, commented slot for BIZ_API_SECRET.
        for raw in (local_raw, test_raw, prod_raw):
            self.assertNotIn(b"process-secret-never-write", raw)
            self.assertNotIn(b"proc-app-never-write", raw)
            self.assertNotIn(b"proc-pass-secret", raw)

        local_vals, local_slots = mod.inspect_env(local_raw, ".env.local")
        test_vals, test_slots = mod.inspect_env(test_raw, ".env.test")
        prod_vals, prod_slots = mod.inspect_env(prod_raw, ".env.production")

        self.assertEqual("custom-proj", local_vals["PROJECT_ID"])
        self.assertEqual("15999", local_vals["SERVER_PORT"])
        self.assertEqual("", local_vals["AGENT_PROXY_TARGET"])
        self.assertEqual("my $ # secret", local_vals["CUSTOM_PASSWORD"])
        self.assertEqual("keep-me", local_vals["EXPIRED_OLD_ITEM"])
        self.assertEqual("react-frontend-template", local_vals["APP_NAME"])
        self.assertEqual("local-on", local_vals["BIZ_FEATURE_FLAG"])
        self.assertEqual("dev-only", local_vals["BIZ_NONPROD_ONLY"])
        self.assertIn("BIZ_API_SECRET", local_slots)
        self.assertNotIn("BIZ_API_SECRET", local_vals)

        # Per-env defaults and commented slots in test and production.
        self.assertEqual("test-on", test_vals["BIZ_FEATURE_FLAG"])
        self.assertEqual("", test_vals["CUSTOM_TEST_BLANK"])
        self.assertIn("BIZ_NONPROD_ONLY", test_slots)
        self.assertNotIn("BIZ_NONPROD_ONLY", test_vals)
        self.assertIn("API_PROXY_TARGET", test_slots)
        self.assertIn("BIZ_API_SECRET", test_slots)

        self.assertEqual("prod-on", prod_vals["BIZ_FEATURE_FLAG"])
        self.assertNotIn("BIZ_NONPROD_ONLY", prod_vals)
        self.assertNotIn("BIZ_NONPROD_ONLY", prod_slots)
        self.assertNotIn("API_PROXY_TARGET", prod_vals)
        self.assertNotIn("API_PROXY_TARGET", prod_slots)
        self.assertIn("BIZ_API_SECRET", prod_slots)

        # Unknown/expired keys reported by name only, never printing secret values.
        text_out = out.getvalue()
        self.assertIn("CUSTOM_PASSWORD", text_out)
        self.assertIn("EXPIRED_OLD_ITEM", text_out)
        self.assertNotIn("my $ # secret", text_out)
        self.assertNotIn("keep-me", text_out)

        # Idempotent second run writes zero bytes.
        before = [local_raw, test_raw, prod_raw]
        with redirect_stdout(StringIO()), patch("sys.stdin.isatty", return_value=False):
            _, ready2 = mod.sync_environment(repo, "launch")
        self.assertTrue(ready2)
        self.assertEqual(before, [(repo / f".env.{e}").read_bytes() for e in mod.ENVIRONMENTS])

    def test_test_and_prod_never_receive_local_edits(self):
        repo, mod = self.make_repo(ROOT / "java-backend-template")
        del os.environ["DATABASE_USERNAME"]
        del os.environ["DATABASE_PASSWORD"]
        (repo / ".env.local").write_bytes(b"PROJECT_ID=java-backend-template\n")
        (repo / ".env.test").write_bytes(b"PROJECT_ID=java-backend-template\n")
        (repo / ".env.production").write_bytes(b"PROJECT_ID=java-backend-template\n")

        def answer(prompt):
            return "local_dev_user" if "DATABASE_USERNAME" in prompt else ""

        with redirect_stdout(StringIO()), patch("sys.stdin.isatty", return_value=True), \
                patch("builtins.input", side_effect=answer), \
                patch("getpass.getpass", return_value="SuperSecret#123"):
            mod.sync_environment(repo, "update")

        local_vals = mod.parse((repo / ".env.local").read_bytes(), ".env.local")
        self.assertEqual("local_dev_user", local_vals["DATABASE_USERNAME"])
        self.assertEqual("SuperSecret#123", local_vals["DATABASE_PASSWORD"])
        self.assertGreaterEqual(len(local_vals["TOKEN_SECRET"]), 48)

        for env in ("test", "production"):
            raw = (repo / f".env.{env}").read_bytes()
            vals, slots = mod.inspect_env(raw, f".env.{env}")
            self.assertNotIn(b"SuperSecret#123", raw)
            self.assertNotIn(b"local_dev_user", raw)
            self.assertNotIn(local_vals["TOKEN_SECRET"].encode(), raw)
            self.assertNotIn("TOKEN_SECRET", vals)
            self.assertNotIn("DATABASE_PASSWORD", vals)
            self.assertNotIn("DATABASE_USERNAME", vals)
            self.assertNotIn("DATABASE_HOST", vals)
            self.assertIn("TOKEN_SECRET", slots)
            self.assertIn("DATABASE_PASSWORD", slots)
            self.assertIn("DATABASE_HOST", slots)
            self.assertEqual("validate", vals["DATABASE_MIGRATION_MODE"])

    def test_renamed_from_notice_conflict_and_blocking_migration(self):
        def add_renamed(decl):
            decl["business_inputs"] = [
                {
                    "key": "NEW_OPT_KEY",
                    "renamed_from": "OLD_OPT_KEY",
                    "kind": "string",
                    "scope": "runtime",
                    "sensitive": False,
                    "when": {},
                    "required": "optional",
                    "sources": {"native": ["process", "environment_private"]},
                    "purpose": "改名后的可选配置",
                    "remedy": "核对 NEW_OPT_KEY",
                    "empty_allowed": False,
                    "group": "业务测试",
                    "defaults": {"local": "default-new", "test": "default-new", "production": "default-new"},
                },
                {
                    "key": "NEW_REQ_SECRET",
                    "renamed_from": "OLD_REQ_SECRET",
                    "kind": "secret",
                    "scope": "runtime",
                    "sensitive": True,
                    "when": {},
                    "required": "blocking",
                    "sources": {"native": ["process", "environment_private"]},
                    "purpose": "改名后的必填密钥",
                    "remedy": "核对 NEW_REQ_SECRET",
                    "empty_allowed": False,
                    "group": "业务测试",
                    "defaults": {},
                },
            ]

        repo, mod = self.make_repo(ROOT / "java-service-template", mutate_declaration=add_renamed)
        # Seed all 3 files: OLD_OPT_KEY only in local & test; NEW_REQ_SECRET provided via process env first.
        (repo / ".env.local").write_bytes(b"OLD_OPT_KEY=secret-old-value\n")
        (repo / ".env.test").write_bytes(b"OLD_OPT_KEY=test-old-value\n")
        (repo / ".env.production").write_bytes(b"PROJECT_ID=java-service-template\n")

        out = StringIO()
        with patch.dict(os.environ, {"NEW_REQ_SECRET": "proc-req-secret"}), \
                redirect_stdout(out), patch("sys.stdin.isatty", return_value=False):
            mod.sync_environment(repo, "launch")

        # Notice prints old->new key names ONLY, never values; OLD_OPT_KEY preserved; NEW_OPT_KEY is commented slot only.
        msg = out.getvalue()
        self.assertIn("OLD_OPT_KEY", msg)
        self.assertIn("NEW_OPT_KEY", msg)
        self.assertNotIn("secret-old-value", msg)
        self.assertNotIn("test-old-value", msg)
        local_vals, local_slots = mod.inspect_env((repo / ".env.local").read_bytes(), ".env.local")
        self.assertEqual("secret-old-value", local_vals["OLD_OPT_KEY"])
        self.assertNotIn("NEW_OPT_KEY", local_vals)
        self.assertIn("NEW_OPT_KEY", local_slots)

        # Idempotent re-run must NOT conflict or rewrite!
        snap = [(repo / f".env.{e}").read_bytes() for e in mod.ENVIRONMENTS]
        with patch.dict(os.environ, {"NEW_REQ_SECRET": "proc-req-secret"}), \
                redirect_stdout(StringIO()), patch("sys.stdin.isatty", return_value=False):
            mod.sync_environment(repo, "launch")
        self.assertEqual(snap, [(repo / f".env.{e}").read_bytes() for e in mod.ENVIRONMENTS])

        # Blocking renamed key with old key present and no process override -> reject with migration hint, never leak value.
        (repo / ".env.local").write_bytes(snap[0] + b"OLD_REQ_SECRET=ultra-secret-old\n")
        with redirect_stdout(StringIO()), patch("sys.stdin.isatty", return_value=True):
            with self.assertRaises(ValueError) as ctx:
                mod.sync_environment(repo, "launch")
        self.assertIn("NEW_REQ_SECRET", str(ctx.exception))
        self.assertIn("OLD_REQ_SECRET", str(ctx.exception))
        self.assertNotIn("ultra-secret-old", str(ctx.exception))

        # Conflict when both old and new key exist in .env.test -> reject before modifying anything.
        before_test = (repo / ".env.test").read_bytes() + b"NEW_OPT_KEY=conflict-val\n"
        (repo / ".env.test").write_bytes(before_test)
        with patch.dict(os.environ, {"NEW_REQ_SECRET": "proc-req-secret"}), \
                redirect_stdout(StringIO()), patch("sys.stdin.isatty", return_value=False):
            with self.assertRaises(ValueError) as ctx:
                mod.sync_environment(repo, "launch")
        self.assertIn("OLD_OPT_KEY", str(ctx.exception))
        self.assertIn("NEW_OPT_KEY", str(ctx.exception))
        self.assertNotIn("conflict-val", str(ctx.exception))
        self.assertEqual(before_test, (repo / ".env.test").read_bytes())

    def test_forbidden_duplicate_syntax_and_git_unsafe_reject_without_writes(self):
        repo, mod = self.make_repo(ROOT / "python-service-template")
        (repo / ".env.local").write_bytes(b"PROJECT_ID=python-service-template\n")
        (repo / ".env.test").write_bytes(b"PROJECT_ID=python-service-template\n")

        cases = [
            (b"DATABASE_URL=postgres://user:secretpw@db:5432/app\n", ("DATABASE_URL", "不会自动解析", "secretpw")),
            (b"DATABASE__URL=postgresql+psycopg://u:secretpw@db/app\n", ("DATABASE__URL", "分字段", "secretpw")),
            (b"POSTGRESQL_DATABASE_URL=jdbc:postgresql://u:secretpw@db/app\n", ("POSTGRESQL_DATABASE_URL", "不会自动解析", "secretpw")),
            (b"APP_ENV=production\n", ("APP_ENV", "启动命令", None)),
            (b"APP_ENV_FILE=/tmp/secret-path\n", ("APP_ENV_FILE", "进程环境变量", "secret-path")),
            (b"FIRST_ADMIN_PASSWORD=secretpw\n", ("FIRST_ADMIN_PASSWORD", "一次性凭据", "secretpw")),
            (b"SERVER_PORT=15014\nSERVER_PORT=15015\n", ("重复键", "SERVER_PORT", "15015")),
            (b"export SERVER_PORT=secretpw\n", ("语法无效", ".env.production", "secretpw")),
            (b"SERVER_PORT='unclosed-secretpw\n", ("引号未闭合", "SERVER_PORT", "unclosed-secretpw")),
            (b"\xef\xbb\xbfSERVER_PORT=15014\n", ("BOM", ".env.production", None)),
        ]
        for bad_bytes, (must1, must2, forbidden_leak) in cases:
            with self.subTest(bad=bad_bytes):
                (repo / ".env.production").write_bytes(bad_bytes)
                before_local = (repo / ".env.local").read_bytes()
                with self.assertRaises(ValueError) as ctx:
                    mod.sync_environment(repo, "update")
                err = str(ctx.exception)
                self.assertIn(must1, err)
                self.assertIn(must2, err)
                if forbidden_leak:
                    self.assertNotIn(forbidden_leak, err)
                # No partial write to .env.local or .env.production!
                self.assertEqual(before_local, (repo / ".env.local").read_bytes())
                self.assertEqual(bad_bytes, (repo / ".env.production").read_bytes())

    def test_update_and_launch_phase_state_machine(self):
        # 1) Fresh backend checkout: update creates 3 files + pending=installed, calls install (update=1), NO prepare.
        repo, _ = self.make_repo(
            ROOT / "java-backend-template",
            mutate_declaration=lambda d: d["business_inputs"].append({
                "key": "NEW_BIZ_KEY",
                "renamed_from": "OLD_LEAK_KEY",
                "kind": "string",
                "scope": "runtime",
                "sensitive": False,
                "when": {},
                "required": "optional",
                "sources": {"native": ["process", "environment_private"]},
                "purpose": "业务键",
                "remedy": "核对",
                "empty_allowed": False,
                "group": "业务",
                "defaults": {"local": "v1", "test": "v1", "production": "v1"},
            }),
        )
        log_file = self.install_stub_controller(repo)
        res = self.run_cli(repo, "update", {"OLD_LEAK_KEY": "should-be-stripped"})
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertEqual(b"installed\n", (repo / ".startup/setup-local.pending").read_bytes())
        calls = log_file.read_text(encoding="utf-8-sig").splitlines()
        self.assertEqual(["install  update=1 cfg=STRIPPED"], calls)

        # 2) First launch after fresh update: skips install, runs prepare local, removes pending!
        res = self.run_cli(repo, "launch")
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertFalse((repo / ".startup/setup-local.pending").exists())
        calls = log_file.read_text(encoding="utf-8-sig").splitlines()
        self.assertEqual(
            ["install  update=1 cfg=STRIPPED", "prepare local update=0 cfg=PRESENT"],
            calls,
        )

        # 3) Already initialized + startup.json adds a new key: update backfills, calls install(update=1), NO pending!
        decl = json.loads((repo / "startup.json").read_text(encoding="utf-8"))
        decl["business_inputs"].append({
            "key": "ADDED_LATER",
            "kind": "string",
            "scope": "runtime",
            "sensitive": False,
            "when": {},
            "required": "optional",
            "sources": {"native": ["process", "environment_private"]},
            "purpose": "后续新增默认项",
            "remedy": "核对",
            "empty_allowed": False,
            "group": "业务",
            "defaults": {"local": "yes", "test": "yes", "production": "yes"},
        })
        (repo / "startup.json").write_text(json.dumps(decl, ensure_ascii=False), encoding="utf-8")

        res = self.run_cli(repo, "update")
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertFalse((repo / ".startup/setup-local.pending").exists())
        for env in ("local", "test", "production"):
            self.assertIn(b"ADDED_LATER=yes", (repo / f".env.{env}").read_bytes())
        calls = log_file.read_text(encoding="utf-8-sig").splitlines()
        self.assertEqual(3, len(calls))
        self.assertEqual("install  update=1 cfg=STRIPPED", calls[-1])

        # 4) Subsequent launch after update: fast path -> NO install, NO prepare!
        res = self.run_cli(repo, "launch")
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertFalse((repo / ".startup/setup-local.pending").exists())
        self.assertEqual(3, len(log_file.read_text(encoding="utf-8-sig").splitlines()))

        # 5) Direct launch when all 3 files already exist & another new key added: backfills safely, NO install/prepare!
        decl["business_inputs"].append({
            "key": "LAUNCH_BACKFILL_KEY",
            "kind": "string",
            "scope": "runtime",
            "sensitive": False,
            "when": {},
            "required": "optional",
            "sources": {"native": ["process", "environment_private"]},
            "purpose": "启动时自动补齐项",
            "remedy": "核对",
            "empty_allowed": False,
            "group": "业务",
            "defaults": {"local": "auto-filled"},
        })
        (repo / "startup.json").write_text(json.dumps(decl, ensure_ascii=False), encoding="utf-8")
        res = self.run_cli(repo, "launch")
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertFalse((repo / ".startup/setup-local.pending").exists())
        self.assertIn(b"LAUNCH_BACKFILL_KEY=auto-filled", (repo / ".env.local").read_bytes())
        self.assertIn(b"# LAUNCH_BACKFILL_KEY=", (repo / ".env.test").read_bytes())
        self.assertIn(b"# LAUNCH_BACKFILL_KEY=", (repo / ".env.production").read_bytes())
        self.assertEqual(3, len(log_file.read_text(encoding="utf-8-sig").splitlines()))

        # 6) Interrupted setup (pending=configure) resumed by update -> advances to installed, keeps prepare pending.
        (repo / ".startup").mkdir(exist_ok=True)
        (repo / ".startup/setup-local.pending").write_bytes(b"configure\n")
        res = self.run_cli(repo, "update")
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertEqual(b"installed\n", (repo / ".startup/setup-local.pending").read_bytes())
        res = self.run_cli(repo, "launch")
        self.assertEqual(0, res.returncode, res.stderr + res.stdout)
        self.assertFalse((repo / ".startup/setup-local.pending").exists())
        calls = log_file.read_text(encoding="utf-8-sig").splitlines()
        self.assertEqual(
            ["install  update=1 cfg=STRIPPED", "prepare local update=0 cfg=PRESENT"],
            calls[-2:],
        )

    def test_schema_and_process_conflicts_and_links_rejected(self):
        repo, mod = self.make_repo(
            ROOT / "java-service-template",
            mutate_declaration=lambda d: d["business_inputs"].append({
                "key": "NEW_X",
                "renamed_from": "OLD_X",
                "kind": "string",
                "scope": "runtime",
                "sensitive": False,
                "when": {},
                "required": "optional",
                "sources": {"native": ["process", "environment_private"]},
                "purpose": "改名测试",
                "remedy": "核对",
                "empty_allowed": False,
                "group": "测试",
                "defaults": {"local": "1"},
            }),
        )
        with patch.dict(os.environ, {"OLD_X": "a", "NEW_X": "b"}):
            with self.assertRaisesRegex(ValueError, "新旧键冲突"):
                mod.sync_environment(repo, "update")
        self.assertFalse((repo / ".env.local").exists())

        # Hardlink on .env.test rejected before writing .env.local.
        os.link(repo / ".env.example", repo / ".env.test")
        with self.assertRaisesRegex(ValueError, "普通文件"):
            mod.sync_environment(repo, "update")
        self.assertFalse((repo / ".env.local").exists())
        (repo / ".env.test").unlink()

        # File at .startup rejected.
        (repo / ".startup").write_bytes(b"not-a-dir")
        with self.assertRaisesRegex(ValueError, "普通目录"):
            mod.sync_environment(repo, "update")
        (repo / ".startup").unlink()

        # Schema conflict: duplicate key in startup.json.
        decl = json.loads((repo / "startup.json").read_text(encoding="utf-8"))
        decl["business_inputs"].append(dict(decl["inputs"][0]))
        (repo / "startup.json").write_text(json.dumps(decl), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "重复"):
            mod.sync_environment(repo, "update")
        self.assertFalse((repo / ".env.local").exists())

    def test_cli_guards_reject_external_assembled_and_credentials(self):
        repo, _ = self.make_repo(ROOT / "react-frontend-template")
        for bad_env in (
            {"APP_ENV": "test"},
            {"APP_ENV_FILE": "external.env"},
            {"FIRST_ADMIN_FILE": "admin.json"},
            {"FIRST_ADMIN_PASSWORD": "secret"},
            {"DATABASE_MIGRATION_CREDENTIAL_FILE": "mig.json"},
        ):
            res = self.run_cli(repo, "update", bad_env)
            self.assertNotEqual(0, res.returncode, bad_env)
            self.assertNotIn("secret", res.stdout + res.stderr)
        (repo / "project-manifest.json").write_text("{}", encoding="utf-8")
        res = self.run_cli(repo, "update")
        self.assertNotEqual(0, res.returncode)
        self.assertIn("已装配", res.stderr)


if __name__ == "__main__":
    unittest.main()
