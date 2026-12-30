"""PostgreSQL target and catalog checks. No revision tool or DDL on this path."""
from dataclasses import dataclass
import json
from ipaddress import ip_address
import re
from pathlib import Path
from uuid import UUID

from sqlalchemy import Connection, text

from app.core.config import get_settings
from app.core.environment import ROOT

HERE = Path(__file__).parent
FIELDS = {"format", "project_id", "environment", "instance_id", "database_name",
          "database_id", "dedicated", "approved_routes", "domains"}


class Blocked(Exception):
    """Only public diagnostic codes may be used here."""


def require(ok, code="target"):
    if not ok:
        raise Blocked(code)


def unique(items):
    result = dict(items)
    require(len(result) == len(items), "config")
    return result


def read_json(path: Path) -> dict:
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= 65536, "config")
    result = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique)
    require(type(result) is dict, "config")
    return result


def check_columns(conn, namespace, objects, revision=None):
    shape = json.loads((HERE / "shape.json").read_text(encoding="utf-8"))
    metadata = namespace == "project_meta"
    if metadata:
        actual = [o for o in objects if o["schema_name"] == namespace]
        require(sorted(tuple(sorted(o.items())) for o in actual)
                == sorted(tuple(sorted(o.items())) for o in shape["metadataObjects"]))
    sql = (HERE / "columns.sql").read_text().replace("?", ":schema")
    rows = dict(conn.execute(text(sql), dict(schema=namespace)).tuples().all())
    expected = shape["metadata"] if metadata else shape.get("frameworkRevisions", {}).get(revision, shape["framework"])
    for name, definition in expected.items():
        if metadata or name in rows:
            require(rows.get(name) == definition, "history")


AGENT_DOMAINS = {"agentscope", "agent_app"}


def business_peers():
    # Bundled, independently reviewed data. Neither registration nor a target can add a peer.
    peers = json.loads((HERE / "agent-business.json").read_bytes(), object_pairs_hook=unique)
    for name, revisions in peers.items():
        require(re.fullmatch("[a-z][a-z0-9_]{0,62}", name) and not name.startswith("pg_")
                and name not in AGENT_DOMAINS | {"application", "app", "public", "project_meta", "light_app",
                                                 "information_schema", "java_framework_history", "java_business_history"}
                and isinstance(revisions, dict) and revisions, "config")
        for spec in revisions.values():
            require(spec.get("baseline") and isinstance(spec.get("objects"), list) and spec["objects"]
                    and isinstance(spec.get("requires_framework"), list), "config")
    return peers


def valid_route(route):
    return (type(route) is dict and set(route) == {"host", "port", "server_addr", "server_port", "database_oid"}
            and isinstance(route["host"], str) and route["host"] and route["host"].strip() == route["host"]
            and str(ip_address(route["server_addr"])) == route["server_addr"]
            and all(type(route[k]) is int and 0 < route[k] <= limit
                    for k, limit in (("port", 65535), ("server_port", 65535), ("database_oid", 4294967295))))


def check_namespaces(conn, binding, objects, domains):
    reserved = binding.get("approved_empty_schemas", []) if binding else []
    require(isinstance(reserved, list) and len(set(reserved)) == len(reserved)
            and set(reserved) <= AGENT_DOMAINS | business_peers().keys(), "target")
    require(not conn.scalar(text((HERE / "ownership.sql").read_text())), "permission")
    schemas = {s.nspname: s for s in conn.execute(text((HERE / "schema-owners.sql").read_text()))}
    require(set(schemas) <= {"app", "public", "project_meta", *domains, *reserved})
    for name, schema in schemas.items():
        if name == "public":
            continue
        if name == "project_meta":
            require(schema.own, "permission")
        else:
            require(schema.approved and schema.writable, "permission")
    require(set(domains) <= schemas.keys() and not any(
        o["schema_name"] not in {"project_meta", *domains} for o in objects))


def reviewed(conn, schema, revision, expected=None):
    if expected is None:
        shapes = json.loads((HERE / "reviewed.json").read_bytes())
        expected = shapes.get(schema, {}).get(revision)
    require(expected, "history")
    sql = (HERE / "reviewed.sql").read_text().replace("?", ":schema", 1).replace("?", ":expected", 1)
    require(not conn.execute(text(sql), dict(schema=schema, expected=json.dumps(expected))).first(), "history")


def check_agent(conn, domains, objects):
    peers = set(domains) - {"app"}
    business = business_peers()
    require(not peers or AGENT_DOMAINS <= peers <= AGENT_DOMAINS | business.keys())
    rows = conn.execute(text((HERE / "agent-streams.sql").read_text())).all()
    require({row[0] for row in rows} == peers, "history")
    require(conn.scalar(text("""
        SELECT count(*) FROM project_meta.revision_stream WHERE schema_name <> 'app'
    """)) == len(peers), "history")
    live = {row[0]: row[1] for row in rows}
    for schema, revision, baseline, raw in rows:
        if schema in AGENT_DOMAINS:
            require(raw is None, "history")
            reviewed(conn, schema, revision)
        else:
            spec = business[schema].get(revision)
            require(spec and spec["baseline"] == baseline, "history")
            deps = spec["requires_framework"]
            if deps:
                require(live["agent_app"] in deps and len(deps) == len(set(deps)) and raw
                        and json.loads(raw, object_pairs_hook=unique) == [
                            dict(schema_name="agent_app", stream_id="agent_app", revisions=deps)], "history")
            else:
                require(raw is None, "history")
            reviewed(conn, schema, revision, spec["objects"])
        versions = conn.scalars(text(f'SELECT version_num FROM "{schema}".alembic_version')).all()
        require(versions == [revision], "history")
        expected = set(conn.execute(text("""
            SELECT kind,object_name,parent_name FROM project_meta.managed_object
            WHERE schema_name=:name AND stream_id=:name
        """), {"name": schema}))
        expected.update({("table", "alembic_version", ""), ("index", "alembic_version_pkc", ""),
                         ("constraint", "alembic_version_pkc", "alembic_version")})
        actual = [(o["kind"], o["object_name"], o["parent_name"])
                  for o in objects if o["schema_name"] == schema]
        require(len(actual) == len(expected) and set(actual) == expected, "history")


def check_functions(conn):
    ddl = (HERE / "project-meta.sql").read_bytes().decode("utf-8")
    expected = dict(re.findall(r"CREATE FUNCTION project_meta\.(\w+)\(.*? AS \$body\$(.*?)\$body\$;", ddl, re.S))
    rows = conn.execute(text((HERE / "functions.sql").read_text())).tuples().all()
    require(len(rows) == 3 and dict(rows) == expected, "history")


@dataclass(frozen=True)
class Target:
    file: Path
    project: str
    environment: str
    database: str
    route: dict
    binding: dict | None
    owner: dict | None
    domain: dict | None
    streams: dict
    objects: list

    def display_route(self) -> str:
        def address(host: str, port: int) -> str:
            return f"[{host}]:{port}" if ":" in host else f"{host}:{port}"

        entry = address(self.route["host"], self.route["port"])
        server = address(self.route["server_addr"], self.route["server_port"])
        return f"连接入口 {entry}" + (f"，PostgreSQL 服务端 {server}" if entry != server else "")

    def external(self, conn: Connection):
        from app.db.startup.permissions import FRAMEWORK, access, tables
        require(self.binding and self.owner and self.domain and
                self.binding.get("database_id") == str(self.owner["database_id"]))
        tables(conn, conn.scalar(text("SELECT session_user")), {k: access("table", v) for k, v in FRAMEWORK.items()})

    def validate(self, conn: Connection):
        require(self.owner and self.domain and self.binding and
                self.binding.get("database_id") == str(self.owner["database_id"]))
        from app.db.startup.streams import validate
        validate(conn, self)


def inspect(conn: Connection, environment: str) -> Target:
    settings = get_settings()
    require(environment == settings.app.env, "config")
    project = settings.project_id
    path = (ROOT / settings.database_target_file).absolute()
    require(not any(p.is_symlink() or p.is_junction() for p in (path, *path.parents)))
    binding = read_json(path) if path.exists() else None
    url = conn.engine.url
    require(url.drivername == "postgresql+psycopg" and set(url.query) <= {"sslmode", "sslrootcert"})
    db, addr, port, oid, standby = conn.execute(text("""
        SELECT current_database(),host(inet_server_addr()),inet_server_port(),oid,pg_is_in_recovery()
        FROM pg_catalog.pg_database WHERE datname=current_database()
    """)).one()
    require(db == url.database and not standby and addr and url.host)
    route = dict(host=url.host, port=url.port or 5432, server_addr=addr, server_port=port, database_oid=oid)
    require(valid_route(route) and conn.scalar(text("SELECT session_user")) == url.username)
    if binding is not None:
        require((set(binding) - {"approved_empty_schemas"}) | {"database_id"} == FIELDS and type(binding["format"]) is int
                and binding["format"] == 1 and binding["project_id"] == project
                and binding["environment"] == environment and binding["database_name"] == db
                and isinstance(binding["instance_id"], str) and binding["instance_id"].strip() == binding["instance_id"] and binding["instance_id"].isprintable() and binding["instance_id"]
                and type(binding["dedicated"]) is bool and binding["domains"] == ["application"]
                and isinstance(binding["approved_routes"], list) and route in binding["approved_routes"]
                and all(valid_route(r) for r in binding["approved_routes"])
                and len({tuple(sorted(r.items())) for r in binding["approved_routes"]}) == len(binding["approved_routes"]))
        if "database_id" in binding:
            require(str(UUID(binding["database_id"])) == binding["database_id"])
    objects = [dict(row) for row in conn.execute(text((HERE / "inventory.sql").read_text())).mappings()]
    owner = domain = None
    streams = {}
    domains = {}
    if not conn.scalar(text("SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname='project_meta'")):
        require(not objects and not (binding and "database_id" in binding))
    else:
        check_columns(conn, "project_meta", objects)
        check_functions(conn)
        reviewed(conn, "project_meta", "2")
        require(conn.scalar(text("""
            SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='project_meta' AND c.relname IN
            ('database_owner','managed_domain','revision_stream','managed_object')
            AND c.relkind='r' AND c.relowner=n.nspowner
        """)) == 4)
        owner = dict(conn.execute(text("SELECT * FROM project_meta.database_owner")).mappings().one())
        require(owner["format_version"] == 2 and owner["application_role"] == url.username and owner["project_id"] == project
                and owner["environment"] == environment and owner["database_name"] == db)
        if binding:
            require(binding["instance_id"] == owner["instance_id"] and
                    binding.get("database_id", str(owner["database_id"])) == str(owner["database_id"]))
        domains = {d["schema_name"]: dict(d) for d in conn.execute(
            text("SELECT * FROM project_meta.managed_domain")).mappings()}
        domain = domains.get("app")
        for name, d in domains.items():
            require(d["database_id"] == owner["database_id"] and d["domain_id"] != "light_app" and d["application_role"] == url.username)
            if name == "app" or d["domain_id"] == "application":
                require(name == "app" and d["service_id"] == "python-backend"
                        and d["domain_id"] == "application" and d["engine"] == "alembic")
        streams = {s["stream_id"]: dict(s) for s in conn.execute(
            text("SELECT * FROM project_meta.revision_stream WHERE schema_name='app'")).mappings()}
        require(set(streams) <= {"framework", "business"}, "history")
        check_agent(conn, domains, objects)
        if not streams:
            require(not any(o["schema_name"] == "app" for o in objects), "history")
    check_namespaces(conn, binding, objects, domains)
    return Target(path, project, environment, db, route, binding, owner, domain, streams, objects)
