"""Catalog and dependency preflight with no PostgreSQL writes or running service."""
import json
from types import SimpleNamespace

import pytest

from app.db.startup.streams import check_dependents
from app.db.startup.target import Blocked, check_schemas


class Reader:
    def __init__(self, *rows):
        self.rows = rows

    def scalars(self, query):
        assert str(query).lstrip().startswith("SELECT")
        return self.rows


def test_history_schema_must_be_registered():
    objects = [{"schema_name": name} for name in ("app", "project_meta", "java_framework_history")]
    check_schemas(Reader("java_framework_history"), {"app"}, objects)
    with pytest.raises(Blocked):
        check_schemas(Reader("java_business_history"), {"app"}, objects)


def test_unchanged_dependent_must_support_both_versions():
    def check(versions):
        dep = dict(schema_name="app", stream_id="framework", revisions=versions)
        check_dependents(Reader(json.dumps([dep])), SimpleNamespace(domain={"engine": "alembic"}),
                         {"framework": "003"}, [SimpleNamespace(name="framework", head="004")])
    check(["003", "004"])
    for revisions in (["003"], ["004"], ["003", "003"], ["3", "4"], []):
        with pytest.raises(Blocked):
            check(revisions)
