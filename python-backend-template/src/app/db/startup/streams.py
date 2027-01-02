"""The framework and the project's optional business releases have separate heads."""
from dataclasses import dataclass
import json
import re

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text

from app.db.startup.permissions import FRAMEWORK, access, tables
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
        result = {}
        for item in self.objects(revision):
            kind, name = item["kind"], item["object_name"]
            if kind in {"table", "view", "materialized_view", "sequence"}:
                result[name] = access(kind, grants.get(name))
        if self.name == "business":
            require(grants.keys() <= result.keys(), "permission")
        return {**result, self.history: access("table", "SELECT")}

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
    # The pre-migration check must only require the DML used by the installed revision.
    legacy = {**FRAMEWORK, "sys_login_session": "SELECT,INSERT,UPDATE"}
    streams = [Stream("framework", "alembic_version", {
        "001": dict(objects=first, grants=legacy),
        "002": dict(objects=second, grants=legacy),
        "003": dict(objects=second, grants=legacy),
        "004": dict(objects=json.loads((HERE / "objects-004.json").read_text()), grants=legacy),
        "005": dict(objects=json.loads((HERE / "objects-005.json").read_text()), grants=FRAMEWORK),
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
    for stream in streams:
        for revision in stream.releases:
            stream.permissions(revision)
    return streams


def heads():
    return ",".join(f"{plan.name}={plan.head}" for plan in plans())


def check_dependents(conn, target, versions, streams):
    if not target.owner:
        return
    # Other domains are not upgraded by this job. Their registered requirements remain binding.
    planned = {s.name: s.head for s in streams}
    live = {(s, i): v for s, i, v in conn.execute(text(
        "SELECT schema_name, stream_id, revision FROM project_meta.revision_stream"
    ))}
    for raw in conn.scalars(text("""
        SELECT requires_framework FROM project_meta.revision_stream
        WHERE schema_name <> 'app' AND requires_framework IS NOT NULL
    """)):
        deps = json.loads(raw, object_pairs_hook=unique)
        require(isinstance(deps, list) and deps, "history")
        seen = set()
        for dep in deps:
            require(set(dep) == {"schema_name", "stream_id", "revisions"}, "history")
            key = (dep["schema_name"], dep["stream_id"])
            values = dep["revisions"]
            require(key not in seen and isinstance(values, list) and values
                    and all(isinstance(v, str) and v.strip() for v in values)
                    and len(values) == len(set(values)), "history")
            seen.add(key)
            require(live.get(key) in values, "history")
            if key[0] == "app":
                require(versions.get(key[1]) in values and planned.get(key[1]) in values, "history")


def identities(objects):
    return {(o["kind"], o["object_name"], o["parent_name"]) for o in objects}


def current(conn, target, streams, runtime):
    versions = {}
    expected = set()
    require(set(target.streams) <= {s.name for s in streams}, "history")
    if target.domain:
        require(target.domain["application_role"] == runtime and "framework" in target.streams, "permission")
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
        tables(conn, runtime, plan.permissions(revision))
    require(expected == identities(o for o in target.objects if o["schema_name"] == "app"), "history")
    if versions["framework"]:
        check_columns(conn, "app", target.objects, versions["framework"])
    check_dependents(conn, target, versions, streams)
    return versions


def validate(conn, target):
    streams = plans()
    versions = current(conn, target, streams, conn.scalar(text("SELECT session_user")))
    require(all(versions[s.name] == s.head for s in streams), "history")
