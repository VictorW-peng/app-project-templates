from contextlib import nullcontext
import json
from types import SimpleNamespace
from unittest.mock import Mock
import warnings

import pytest

from app.bootstrap import database
from app.db.startup.migration import approve
from app.db.startup.target import Blocked, Target
from app.system import first_admin


@pytest.fixture
def terminal(monkeypatch):
    monkeypatch.delenv("FIRST_ADMIN_FILE", raising=False)
    monkeypatch.delenv("STARTUP_MACHINE_RESULT", raising=False)
    monkeypatch.setattr("sys.stdin.isatty", lambda: True)
    answers = Mock(side_effect=["tester", "Test", "subject"])
    monkeypatch.setattr("builtins.input", answers)
    return answers


def test_only_retry_hidden_password(terminal, monkeypatch, capsys):
    secrets = ["        ", "short", "密" * 25, "abcdefg\ud800", "密" * 24]
    hidden = Mock(side_effect=secrets)
    monkeypatch.setattr(first_admin.getpass, "getpass", hidden)
    assert first_admin._enrollment(True) == dict(
        username="tester", display_name="Test", xinjing_subject="subject", password=secrets[-1]
    )
    assert terminal.call_count == 3
    prompts = [call.args[0] for call in hidden.call_args_list]
    assert "8 个字符" in prompts[0] and "72 字节" in prompts[0] and "不回显" in prompts[0]
    assert "空白" in prompts[1]
    assert "太短" in prompts[2]
    assert "太长" in prompts[3]
    assert "编码" in prompts[4]
    out, err = capsys.readouterr()
    assert not any(secret in "".join(prompts) + out + err for secret in secrets)


@pytest.mark.parametrize("stop", [EOFError, KeyboardInterrupt])
def test_cancel_password_does_not_loop(terminal, monkeypatch, stop):
    hidden = Mock(side_effect=["short", stop])
    monkeypatch.setattr(first_admin.getpass, "getpass", hidden)
    with pytest.raises(first_admin.EnrollmentError, match="取消"):
        first_admin._enrollment(False)
    assert hidden.call_count == 2


def test_never_fall_back_to_visible_password_input(terminal, monkeypatch):
    def no_hidden_input(prompt):
        warnings.warn("no echo control", first_admin.getpass.GetPassWarning)
        pytest.fail("continued after losing terminal echo control")

    monkeypatch.setattr(first_admin.getpass, "getpass", no_hidden_input)
    with pytest.raises(first_admin.EnrollmentError, match="隐藏"):
        first_admin._enrollment(False)


def test_machine_mode_never_prompts(terminal, monkeypatch):
    monkeypatch.setenv("STARTUP_MACHINE_RESULT", "1")
    with pytest.raises(Blocked, match="admin"):
        first_admin._enrollment(False)
    terminal.assert_not_called()


def test_file_does_not_prompt_or_expose_invalid_password(tmp_path, terminal, monkeypatch):
    path = tmp_path / "admin.json"
    monkeypatch.setenv("FIRST_ADMIN_FILE", str(path))
    monkeypatch.setenv("STARTUP_MACHINE_RESULT", "1")
    monkeypatch.setattr(first_admin.getpass, "getpass", Mock(side_effect=AssertionError))
    data = dict(username="tester", display_name="Test", password="short")
    path.write_text(json.dumps(data), encoding="utf-8")
    path.chmod(0o600)
    with pytest.raises(first_admin.EnrollmentError, match="太短") as exc:
        first_admin._enrollment(False)
    assert "short" not in str(exc.value)
    data["password"] = " abcdef "
    path.write_text(json.dumps(data), encoding="utf-8")
    assert first_admin._enrollment(False) == data
    terminal.assert_not_called()


@pytest.mark.parametrize(("host", "port", "server", "expected"), [
    ("db.example.org", 5442, "172.18.0.2", "连接入口 db.example.org:5442，PostgreSQL 服务端 172.18.0.2:5432"),
    ("127.0.0.1", 5442, "127.0.0.1", "连接入口 127.0.0.1:5442，PostgreSQL 服务端 127.0.0.1:5432"),
    ("::1", 5432, "::1", "连接入口 [::1]:5432"),
])
def test_confirm_and_inspect_keep_route_and_show_both_addresses(
    tmp_path, terminal, monkeypatch, capsys, host, port, server, expected
):
    route = dict(host=host, port=port, server_addr=server, server_port=5432, database_oid=42)
    target = Target(tmp_path / "local.json", "sample", "local", "demo", route.copy(), None, None, None, {}, [])
    terminal.side_effect = ["no", "yes"]
    with pytest.raises(Blocked):
        approve(target)
    binding = approve(target)
    assert binding["approved_routes"] == [route]
    assert binding["instance_id"] == f"{server}:5432"
    prompt = terminal.call_args.args[0]
    assert prompt.splitlines()[0] == expected
    assert all(word in prompt for word in ["demo", "app", "OID 42", "sample", "local", "yes"])

    settings = SimpleNamespace(database=SimpleNamespace(dialect="postgresql"),
                               app=SimpleNamespace(env="local"), database_migration_mode="auto")
    engine = Mock()
    conn = Mock()
    engine.connect.return_value = nullcontext(conn)
    monkeypatch.setattr(database, "get_settings", lambda: settings)
    monkeypatch.setattr(database, "build_engine", lambda _: engine)
    monkeypatch.setattr(database, "inspect", lambda *_: target)
    database.run("db-inspect")
    conn.exec_driver_sql.assert_called_once_with("SET TRANSACTION READ ONLY")
    output = capsys.readouterr().out
    assert output.splitlines()[0] == expected
    assert "OID 42" in output and "unregistered" in output
