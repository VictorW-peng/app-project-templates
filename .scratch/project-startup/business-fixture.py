"""Add one approved business migration to an isolated template copy for upgrade tests."""
import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
args = parser.parse_args()
root = args.directory.resolve()
assert root.parent == (Path.cwd() / ".codex-temp").resolve()
assert root.name in {"project-startup-java","project-startup-py"}
java = root.name.endswith("-java")
folder = root / ("app-business/src/main/resources/db/business" if java else "src/app/db/startup/business")
assert not json.loads((folder / "plan.json").read_text())
name = "business_probe"
objects = [dict(kind="table", object_name=name, parent_name="")]
head = json.loads((root / "startup.json").read_text(encoding="utf-8"))["database"]["revisions"][0]["to"]
plan = [dict(objects=objects, grants={name:"SELECT,INSERT"}, framework=[head])]
if java:
    script = "V1__business_probe.sql"
    plan[0]["script"] = script
    sql = 'CREATE TABLE "${appSchema}".business_probe (note text NOT NULL);'
else:
    script = "001.sql"
    plan[0]["revision"] = "001"
    sql = "CREATE TABLE app.business_probe (note text NOT NULL);"
    versions = folder / "versions"
    versions.mkdir(exist_ok=True)
    with (versions / "001_probe.py").open("x", encoding="utf-8") as file:
        file.write('''from alembic import op
from pathlib import Path
revision = "001"
down_revision = None
def upgrade():
    op.get_bind().exec_driver_sql((Path(__file__).parents[1] / "001.sql").read_text())
''')
if (folder / script).exists():
    assert (folder / script).read_text() == sql
else:
    with (folder / script).open("x", encoding="utf-8") as file:
        file.write(sql)
(folder / "plan.json").write_text(json.dumps(plan),encoding="utf-8")
