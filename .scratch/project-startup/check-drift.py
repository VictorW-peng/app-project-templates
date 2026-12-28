"""Create a deliberate additive drift in a fresh disposable test database only."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

from psycopg import connect

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
parser.add_argument("credentials", type=Path)
parser.add_argument("kind",choices=("column","metadata"))
args = parser.parse_args()
assert args.credentials.stem.startswith("app_guard")
config = json.loads(args.credentials.read_text())
assert config["host"] == "127.0.0.1"
login = config["migration"]


def run(action, result):
    command = [sys.executable, "-B", str(Path(__file__).with_name("check-database.py")),
               str(args.directory), str(args.credentials), action, str(result), "--bind"]
    subprocess.run(command, check=True)


with connect(host=config["host"],port=config["port"],dbname=config["database"],
             user=login["username"],password=login["password"],autocommit=True) as conn:
    assert conn.execute("SELECT to_regnamespace('project_meta')").fetchone() == (None,)
    run("db-prepare",0)
    run("db-validate",0)
    if args.kind == "metadata":
        conn.execute("CREATE TABLE project_meta.unapproved_probe(note text)")
    else:
        schema = "public" if "java" in args.directory.name else "app"
        conn.execute(f"ALTER TABLE {schema}.sys_user ADD COLUMN unapproved_probe text")
    run("db-validate",1)
    run("db-prepare",1)
