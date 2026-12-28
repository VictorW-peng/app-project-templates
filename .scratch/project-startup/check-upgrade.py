"""Opt-in upgrade assertions on a caller-owned disposable database, with rolled-back probes."""
import argparse
from pathlib import Path
import json
import psycopg

parser = argparse.ArgumentParser()
parser.add_argument("credentials", type=Path)
parser.add_argument("stage", choices=("before", "after", "failed", "narrow"))
args = parser.parse_args()
config = json.loads(args.credentials.read_text())
java = args.credentials.stem.endswith("j")
schema = "public" if java else "app"
old = "3" if java else "003"
head = "4" if java else "004"
business = ("1" if java else "001") if args.stage == "before" else ("2" if java else "002")
if args.stage == "narrow":
    business = "3" if java else "003"
role = config["runtime"]
with psycopg.connect(host=config["host"],port=config["port"],dbname=config["database"],
                     user=role["username"],password=role["password"]) as conn:
    execute = conn.execute
    records = execute("SELECT stream_id,revision,state FROM project_meta.revision_stream "
                      "WHERE schema_name=%s ORDER BY stream_id", (schema,)).fetchall()
    if args.stage == "failed":
        if java:
            assert all(row[2] == "preparing" for row in records)
        else:
            assert records == [("business","001","ready"),("framework",old,"ready")]
        print("Interrupted migration retained recoverable states")
    else:
        legacy = args.stage == "before"
        assert records == [("business",business,"ready"), ("framework",old if legacy else head,"ready")]
        def has(table, op):
            return execute("SELECT has_table_privilege(%s,%s)", (schema+"."+table, op)).fetchone()[0]
        assert has("business_probe","INSERT") == (args.stage != "narrow")
        assert has("business_probe","UPDATE") == (args.stage == "after")
        if java:
            assert has("sys_menu","UPDATE,INSERT,DELETE") == legacy
        assert execute("SELECT EXISTS (SELECT FROM pg_constraint WHERE conrelid=%s::regclass "
                       "AND conname='ck_reserved_admin_pair')",(schema+".sys_user_role",)).fetchone()[0] != legacy
        if legacy:
            execute(f"INSERT INTO {schema}.sys_user_role(user_id,role_id) VALUES (1,2)")
        if not legacy:
            execute(f"SELECT nextval('{schema}.probe_seq')")
            execute(f"SELECT * FROM {schema}.probe_view")
            execute(f"SELECT * FROM {schema}.probe_snapshot")
            def rejected(sql, error):
                try:
                    with conn.transaction():
                        execute(sql)
                except error:
                    return
                raise AssertionError("Unexpected write permission")
            rejected(f"SELECT setval('{schema}.probe_seq',99)", psycopg.errors.InsufficientPrivilege)
            if java:
                rejected("UPDATE public.sys_menu SET menu_id=menu_id WHERE false", psycopg.errors.InsufficientPrivilege)
            for pair in ("1,2", "100,1"):
                rejected(f"INSERT INTO {schema}.sys_user_role(user_id,role_id) VALUES ({pair})",
                         psycopg.errors.CheckViolation)
        print("Revisions, catalog protection and exact permissions OK", args.stage)
    conn.rollback()
