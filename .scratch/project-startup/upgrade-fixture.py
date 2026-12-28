"""Apply a disposable derived plan after refreshing a copy from the current source."""
import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
parser.add_argument("stage", choices=("unchanged","rewrite","fail","compatible","narrow"))
args = parser.parse_args()
root = args.directory.resolve()
assert root.parent == (Path.cwd()/".codex-temp").resolve()
assert root.name in ("project-startup-java","project-startup-py")
java = root.name.endswith("java")
prefix = root / ("app-server/src/main/resources/db" if java else "src/app/db/startup")
business = root / "app-business/src/main/resources/db/business" if java else prefix/"business"
schema = '"${appSchema}"' if java else "app"
head = "4" if java else "004"
legacy = "3" if java else "003"
script = prefix/("framework/V4__reserved_admin.sql" if java else "004.sql")
assert "upgrade_probe" not in script.read_text()
with script.open("a") as out:
    out.write(f"\nALTER TABLE {schema}.sys_user ADD COLUMN upgrade_probe text;\n")
shape = json.loads((prefix/"shape.json").read_text())
shape["frameworkRevisions"] = {legacy: shape["framework"].copy()}
shape["framework"]["sys_user"] += ", upgrade_probe text"
(prefix/"shape.json").write_text(json.dumps(shape))
probe = "business_probe"
objects = [dict(kind="table", object_name=probe, parent_name="")]
plan = [dict(objects=objects, grants={probe:"SELECT,INSERT"}, framework=[legacy])]
if java:
    plan[0]["script"] = "V1__business_probe.sql"
else:
    plan[0]["revision"] = "001"
if args.stage == "rewrite":
    plan[0]["framework"].append(head)
if args.stage in ("fail","compatible","narrow"):
    objects = objects + [dict(kind=kind, object_name=name, parent_name="") for kind,name in (
        ("sequence","probe_seq"),("view","probe_view"),("materialized_view","probe_snapshot"))]
    for n in range(2, 4 if args.stage == "narrow" else 3):
        grants = dict(business_probe="SELECT,INSERT,UPDATE" if n == 2 else "SELECT",
                      probe_seq="USAGE", probe_view="SELECT", probe_snapshot="SELECT")
        entry = dict(objects=objects, grants=grants, framework=[head])
        sql = f"""CREATE SEQUENCE {schema}.probe_seq;
CREATE VIEW {schema}.probe_view AS SELECT note FROM {schema}.business_probe;
CREATE MATERIALIZED VIEW {schema}.probe_snapshot AS SELECT note FROM {schema}.probe_view;
""" if n == 2 else "SELECT 1;\n"
        if args.stage == "fail":
            sql += "SELECT 1 / 0;\n"
        if java:
            file = entry["script"] = f"V{n}__upgrade.sql"
        else:
            entry["revision"] = f"{n:03}"
            file = f"{n:03}.sql"
            (business/"versions"/f"{n:03}_upgrade.py").write_text(f"""from alembic import op
from pathlib import Path
revision = "{n:03}"
down_revision = "{n-1:03}"
def upgrade():
    op.get_bind().exec_driver_sql((Path(__file__).parents[1] / "{file}").read_text())
""")
        (business/file).write_text(sql)
        plan.append(entry)
(business/"plan.json").write_text(json.dumps(plan))
