"""Catalog and dependency preflight with no PostgreSQL writes or running service."""
import json
from types import SimpleNamespace

import pytest

from app.db.startup.streams import check_dependents, plans
from app.db.startup.target import Blocked, check_namespaces


class Reader:
    def __init__(self, *rows):
        self.rows = rows

    def execute(self, query):
        assert "FROM project_meta.revision_stream" in str(query)
        return [("app", "framework", "003")]

    def scalars(self, query):
        assert str(query).lstrip().startswith("SELECT")
        return self.rows


def test_upgrade_checks_only_the_installed_framework_permissions():
    framework = plans()[0]
    assert framework.head == "005"
    framework.config(None)  # Compare the declared stream with Alembic's actual revision chain.
    old = framework.permissions("004")
    assert "sys_xinjing_ticket_jti" not in old
    assert "DELETE" not in old["sys_login_session"][1]
    current = framework.permissions("005")
    assert current["sys_xinjing_ticket_jti"] == ("table", {"SELECT", "INSERT", "DELETE"})
    assert current["sys_login_session"] == ("table", {"SELECT", "INSERT", "UPDATE", "DELETE"})


def test_reserved_schema_must_be_approved_and_empty():
    def catalog(names):
        return SimpleNamespace(scalar=lambda _: None, execute=lambda _: [
            SimpleNamespace(nspname=n, own=True, approved=True, writable=True) for n in names])
    schemas = catalog(["app", "public", "agentscope"])
    reserved = {"approved_empty_schemas": ["agentscope"]}
    check_namespaces(schemas, reserved, [], {})
    with pytest.raises(Blocked):
        check_namespaces(schemas, {}, [], {})
    with pytest.raises(Blocked):
        check_namespaces(schemas, reserved, [{"schema_name": "agentscope"}], {})
    with pytest.raises(Blocked):
        check_namespaces(catalog(["java_framework_history"]), {}, [], {})


def test_unchanged_dependent_must_support_both_versions():
    def check(versions):
        dep = dict(schema_name="app", stream_id="framework", revisions=versions)
        check_dependents(Reader(json.dumps([dep])), SimpleNamespace(owner=True, domain={"engine": "alembic"}),
                         {"framework": "003"}, [SimpleNamespace(name="framework", head="004")])
    check(["003", "004"])
    for revisions in (["003"], ["004"], ["003", "003"], ["3", "4"], []):
        with pytest.raises(Blocked):
            check(revisions)
