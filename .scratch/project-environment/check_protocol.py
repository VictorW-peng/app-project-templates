"""Run only in the approved app_proto fixture. Every transaction rolls back."""
from pathlib import Path
import json
import re
import sys

import psycopg
from psycopg.rows import dict_row

HERE = Path(__file__).resolve().parent
DB = HERE.parents[1] / 'python-backend-template/src/app/db/startup'
DDL = (HERE / 'protocol-v2/project-meta.sql').read_bytes().decode()
SHAPE = json.loads((HERE / 'protocol-v2/shape.json').read_bytes())


def refused(conn, sql):
    try:
        with conn.transaction():
            conn.execute(sql)
    except psycopg.Error:
        return
    raise AssertionError("unexpected success")


def check(conn, backend, agent_first):
    with conn.transaction(force_rollback=True):
        conn.execute("SET LOCAL lock_timeout='3s'")
        conn.execute("SELECT pg_advisory_xact_lock(1095782476,1)")
        assert not conn.execute((DB / 'inventory.sql').read_text()).fetchall()
        conn.execute(DDL)
        objects = conn.execute((DB / 'inventory.sql').read_text()).fetchall()
        assert objects == SHAPE['metadataObjects'], [o for o in objects if o not in SHAPE['metadataObjects']]
        snapshot = json.loads((DB / "reviewed.json").read_bytes())["project_meta"]["2"]
        compare = (DB / "reviewed.sql").read_text().replace("?", "%s")
        assert not conn.execute(compare, ("project_meta", json.dumps(snapshot))).fetchall()
        with conn.transaction(force_rollback=True):
            conn.execute("ALTER TABLE project_meta.database_owner DROP CONSTRAINT database_owner_format_version_check")
            conn.execute("ALTER TABLE project_meta.database_owner ADD CONSTRAINT database_owner_format_version_check CHECK (format_version>0)")
            assert conn.execute(compare, ("project_meta", json.dumps(snapshot))).fetchall()
        ownership = (DB / "ownership.sql").read_text()
        functions = (DB / "functions.sql").read_text()
        assert not conn.execute(ownership).fetchall()
        assert len(conn.execute(functions).fetchall()) == 3
        with conn.transaction(force_rollback=True):
            conn.execute("GRANT SELECT (project_id) ON project_meta.database_owner TO PUBLIC")
            assert conn.execute(ownership).fetchall()
        with conn.transaction(force_rollback=True):
            conn.execute("GRANT USAGE ON SCHEMA project_meta TO PUBLIC")
            assert conn.execute(ownership).fetchall()
        with conn.transaction(force_rollback=True):
            conn.execute("ALTER FUNCTION project_meta.finish_stream(text,text,text) STRICT")
            assert len(conn.execute(functions).fetchall()) == 2
        cols = (DB / 'columns.sql').read_text().replace('?', "'project_meta'")
        assert {r['table_name']: r['columns'] for r in conn.execute(cols)} == SHAPE['metadata']
        sources = dict(re.findall(r'CREATE FUNCTION project_meta\.(\w+)\(.*? AS \$body\$(.*?)\$body\$;', DDL, re.S))
        procs = conn.execute("""SELECT proname, prosrc, prosecdef FROM pg_proc
            WHERE pronamespace='project_meta'::regnamespace""").fetchall()
        assert len(procs) == 3 and not any(p['prosecdef'] for p in procs)
        assert {r['proname']: r['prosrc'] for r in procs} == sources
        conn.execute("""INSERT INTO project_meta.database_owner
            (project_id,environment,instance_id,database_name,database_id)
            VALUES ('quality-hub','test','fixture',current_database(),gen_random_uuid())""")
        refused(conn, "UPDATE project_meta.database_owner SET format_version=1")
        app = ("public", "java-backend", "application", "flyway") if backend == "java" else (
            "app", "python-backend", "application", "alembic")
        agent = [(s, "agent", s, "alembic") for s in ("agentscope", "agent_app")]
        for row in (agent + [app] if agent_first else [app] + agent):
            conn.execute("SELECT project_meta.approve_domain(%s,%s,%s,%s)", row)
            schema, service, _, engine = row
            stream = schema if service == "agent" else "framework"
            history = ("java_framework_history", "flyway_schema_history") if engine == "flyway" else (
                schema, "alembic_version")
            args = (schema, stream, *history)
            conn.execute("SELECT project_meta.begin_stream(%s,%s,%s,%s,'1',NULL,'1',NULL,'[]')", args)
            conn.execute("SELECT project_meta.finish_stream(%s,%s,'1')", (schema, stream))
        refused(conn, "SELECT project_meta.approve_domain('light_app','agent','light_app','alembic')")
        refused(conn, "SELECT project_meta.approve_domain('other','unknown','other','alembic')")
        refused(conn, "SELECT project_meta.begin_stream('agent_app','agent_app','agent_app','bad','1','1','2',NULL,'[]')")
        refused(conn, "UPDATE project_meta.revision_stream SET target='2'")
        assert conn.execute("""SELECT count(*) AS n FROM project_meta.managed_domain d
            JOIN project_meta.database_owner o USING(database_id,application_role)
            WHERE o.application_role=session_user AND o.format_version=2""").fetchone()['n'] == 3
        print(backend, "agent first" if agent_first else "backend first", "OK")


if __name__ == "__main__":
    record = json.loads(Path(sys.argv[1]).read_bytes())
    assert record['host'] in {'localhost', '127.0.0.1', '::1'} and record['database'] == 'app_proto'
    try:
        with psycopg.connect(host=record['host'], port=record['port'], dbname=record['database'],
                             user=record['username'], password=record['password'], sslmode=record['ssl_mode'],
                             autocommit=True, row_factory=dict_row) as db:
            route = db.execute("""SELECT host(inet_server_addr()) server_addr, inet_server_port() server_port,
                oid database_oid FROM pg_database WHERE datname=current_database()""").fetchone()
            assert all(record[k] == v for k, v in route.items())
            for language in ('java', 'python'):
                for order in (False, True):
                    check(db, language, order)
            assert not db.execute((DB / 'inventory.sql').read_text()).fetchall()
    except psycopg.Error as error:
        sys.exit(f"PostgreSQL {type(error).__name__} {error.sqlstate}")
