"""Read-only check of PostgreSQL function bodies against the exact approved v1 source."""
import argparse
from pathlib import Path
import json
import re
from zipfile import ZipFile

import psycopg

parser = argparse.ArgumentParser()
parser.add_argument("credentials",type=Path)
parser.add_argument("jar",type=Path)
parser.add_argument("--legacy-crlf",action="store_true")
args = parser.parse_args()
approved = (Path(__file__).parent/"protocol-v1/project-meta.sql").read_text(encoding="utf-8")
with ZipFile(args.jar) as jar:
    shipped = jar.read("BOOT-INF/classes/db/project-meta.sql").decode("utf-8")
    assert shipped.replace("\r\n","\n") == approved
expected = dict(re.findall(r"CREATE FUNCTION project_meta\.(\w+)\(.*? AS \$body\$(.*?)\$body\$;", approved,re.S))
assert set(expected) == {"begin_stream","finish_stream","approve_domain"}
data = json.loads(args.credentials.read_text())
role = data["migration"]
with psycopg.connect(host=data["host"],port=data["port"],dbname=data["database"],
                     user=role["username"],password=role["password"]) as conn:
    conn.execute("SET TRANSACTION READ ONLY")
    rows = conn.execute("SELECT proname,prosrc FROM pg_catalog.pg_proc "
                        "WHERE pronamespace='project_meta'::regnamespace").fetchall()
    assert len(rows)==3
    actual = dict(rows)
    if args.legacy_crlf:
        assert actual == {k:v.replace("\n","\r\n") for k,v in expected.items()}
    else:
        assert actual == expected
    print("Exact three function bodies OK. Windows resource CRLF:", "\r\n" in shipped,
          "legacy CRLF database:",args.legacy_crlf)
