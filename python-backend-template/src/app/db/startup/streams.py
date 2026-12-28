"""The framework and the project's optional business releases have separate heads."""
from dataclasses import dataclass
import json
import re

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text

from app.db.startup.permissions import FRAMEWORK, check_metadata, check_role, tables
from app.db.startup.target import HERE, check_columns, require, unique


@dataclass(frozen=True)
class Stream:
    name: str
    history: str
    releases: dict

    @property
    def head(self):
        return next(reversed(self.releases))

    def objects(self, revision):
        return self.releases[revision]["objects"] if revision else []

    def permissions(self, revision):
        if not revision:
            return {}
        grants = self.releases[revision]["grants"]
        result = {item["object_name"]: grants[item["object_name"]] for item in self.objects(revision)
                  if item["kind"] == "table"}
        return {**result, self.history: "SELECT"}

    def dependencies(self, revision):
        if self.name == "business":
            return [dict(schema_name="app", stream_id="framework", revisions=self.releases[revision]["framework"])]
        return None

    def config(self, conn):
        config = Config()
        config.set_main_option("script_location", str(HERE / self.name).replace("%", "%%"))
        config.attributes["connection"] = conn
        script = ScriptDirectory.from_config(config)
        require(script.get_heads() == [self.head]
                and [r.revision for r in script.walk_revisions()] == list(reversed(self.releases)), "history")
        return config


def plans():
    first, second = (json.loads((HERE / f"objects-{n}.json").read_text()) for n in ("001", "002"))
    streams = [Stream("framework", "alembic_version", {
        "001": dict(objects=first, grants=FRAMEWORK),
        "002": dict(objects=second, grants=FRAMEWORK),
        "003": dict(objects=second, grants=FRAMEWORK),
    })]
    business = json.loads((HERE / "business/plan.json").read_text(), object_pairs_hook=unique)
    require(isinstance(business, list), "history")
    if business:
        releases = {}
        for item in business:
            version = item["revision"]
            require(set(item) == {"revision", "objects", "grants", "framework"} and version not in releases
                    and re.fullmatch("[a-z0-9_]{1,32}", version), "history")
            deps = item["framework"]
            require(isinstance(deps, list) and deps and len(deps) == len(set(deps))
                    and all(type(v) is str and v.strip() for v in deps), "history")
            releases[version] = item
        streams.append(Stream("business", "alembic_business_version", releases))
    return streams


def identities(objects):
    return {(o["kind"], o["object_name"], o["parent_name"]) for o in objects}


def current(conn, target, streams, runtime):
    versions = {}
    expected = set()
    require(set(target.streams) <= {s.name for s in streams}, "history")
    if target.domain:
        owner = target.domain["migration_role"]
        require(target.domain["runtime_role"] == runtime, "permission")
        check_role(conn, owner, runtime, target.environment)
        if runtime != owner:
            check_metadata(conn, runtime)
    for plan in streams:
        stream = target.streams.get(plan.name)
        if not stream:
            versions[plan.name] = None
            continue
        require(stream["history_schema"] == "app" and stream["history_table"] == plan.history
                and stream["state"] == "ready" and stream["baseline"] == next(iter(plan.releases)), "history")
        revision = conn.execute(text(f"SELECT version_num FROM app.{plan.history}")).scalar_one()
        require(revision in plan.releases and revision == stream["revision"] == stream["target"], "history")
        deps = stream["requires_framework"]
        require((json.loads(deps, object_pairs_hook=unique) if deps is not None else None)
                == plan.dependencies(revision), "history")
        if plan.name == "business":
            require(versions["framework"] in plan.releases[revision]["framework"], "history")
        versions[plan.name] = revision
        manifest = identities(plan.objects(revision))
        records = set(conn.execute(text("""
            SELECT kind,object_name,parent_name FROM project_meta.managed_object
            WHERE schema_name='app' AND stream_id=:name
        """), dict(name=plan.name)))
        require(manifest == records and not expected.intersection(manifest), "history")
        expected.update(manifest)
        key = plan.history + "_pkc"
        expected.update({("table", plan.history, ""), ("index", key, ""), ("constraint", key, plan.history)})
        if target.domain["migration_role"] != runtime:
            tables(conn, runtime, plan.permissions(revision), set())
    require(expected == identities(o for o in target.objects if o["schema_name"] == "app"), "history")
    if versions["framework"]:
        check_columns(conn, "app", target.objects)
    return versions


def validate(conn, target):
    streams = plans()
    versions = current(conn, target, streams, conn.scalar(text("SELECT session_user")))
    require(all(versions[s.name] == s.head for s in streams), "history")
