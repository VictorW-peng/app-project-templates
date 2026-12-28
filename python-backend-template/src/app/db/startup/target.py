"""PostgreSQL target and catalog checks. No revision tool or DDL on this path."""
from dataclasses import dataclass
import json
from pathlib import Path
from uuid import UUID

from sqlalchemy import Connection, text

from app.core.config import get_settings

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


def check_schemas(conn, domains, objects):
    histories = set(conn.scalars(text("SELECT history_schema FROM project_meta.revision_stream")))
    approved = set(domains) | histories | {"project_meta"}
    require(all(o["schema_name"] in approved for o in objects))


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

    def validate(self, conn: Connection):
        require(self.owner and self.domain and self.binding and
                self.binding.get("database_id") == str(self.owner["database_id"]))
        from app.db.startup.streams import validate
        validate(conn, self)


def inspect(conn: Connection, environment: str) -> Target:
    settings = get_settings()
    require(environment == settings.app.env, "config")
    project = settings.project_id
    path = Path(settings.database_target_file).absolute()
    require(not any(p.is_symlink() or p.is_junction() for p in (path, *path.parents)))
    binding = read_json(path) if path.exists() else None
    url = conn.engine.url
    require(url.drivername == "postgresql+psycopg" and set(url.query) <= {"sslmode"})
    db, addr, port, oid, standby = conn.execute(text("""
        SELECT current_database(),host(inet_server_addr()),inet_server_port(),oid,pg_is_in_recovery()
        FROM pg_catalog.pg_database WHERE datname=current_database()
    """)).one()
    require(db == url.database and not standby and addr and url.host)
    route = dict(host=url.host, port=url.port or 5432, server_addr=addr, server_port=port, database_oid=oid)
    if binding is not None:
        require(set(binding) | {"database_id"} == FIELDS and type(binding["format"]) is int
                and binding["format"] == 1 and binding["project_id"] == project
                and binding["environment"] == environment and binding["database_name"] == db
                and isinstance(binding["instance_id"], str) and binding["instance_id"].strip()
                and type(binding["dedicated"]) is bool and binding["domains"] == ["application"]
                and isinstance(binding["approved_routes"], list) and route in binding["approved_routes"])
        if "database_id" in binding:
            require(str(UUID(binding["database_id"])) == binding["database_id"])
    objects = [dict(row) for row in conn.execute(text((HERE / "inventory.sql").read_text())).mappings()]
    owner = domain = None
    streams = {}
    if not conn.scalar(text("SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname='project_meta'")):
        require(not objects and not (binding and "database_id" in binding))
    else:
        check_columns(conn, "project_meta", objects)
        require(conn.scalar(text("""
            SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='project_meta' AND c.relname IN
            ('database_owner','managed_domain','revision_stream','managed_object')
            AND c.relkind='r' AND c.relowner=n.nspowner
        """)) == 4)
        owner = dict(conn.execute(text("SELECT * FROM project_meta.database_owner")).mappings().one())
        require(owner["format_version"] == 1 and owner["project_id"] == project
                and owner["environment"] == environment and owner["database_name"] == db)
        if binding:
            require(binding["instance_id"] == owner["instance_id"] and
                    binding.get("database_id", str(owner["database_id"])) == str(owner["database_id"]))
        domains = {d["schema_name"]: dict(d) for d in conn.execute(
            text("SELECT * FROM project_meta.managed_domain")).mappings()}
        domain = domains.get("app")
        for name, d in domains.items():
            require(d["database_id"] == owner["database_id"] and d["domain_id"] != "light_app")
            if name == "app" or d["domain_id"] == "application":
                require(name == "app" and d["service_id"] == "python-backend"
                        and d["domain_id"] == "application" and d["engine"] == "alembic")
        streams = {s["stream_id"]: dict(s) for s in conn.execute(
            text("SELECT * FROM project_meta.revision_stream WHERE schema_name='app'")).mappings()}
        require(set(streams) <= {"framework", "business"}, "history")
        check_schemas(conn, domains, objects)
        if not streams:
            require(not any(o["schema_name"] == "app" for o in objects), "history")
    return Target(path, project, environment, db, route, binding, owner, domain, streams, objects)
