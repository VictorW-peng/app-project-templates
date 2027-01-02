"""Export the reviewed PostgreSQL inputs from the release tree and check the native JAR."""
import argparse
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]


def resources(module):
    source = ROOT / module / "src/main/resources/db"
    return {file.relative_to(source).as_posix():file.read_bytes()
            for file in source.rglob("*") if file.suffix in {".sql",".json"} and file.is_file()}


def check(archive, prefix, expected):
    actual = {name[len(prefix):]:archive.read(name) for name in archive.namelist()
              if name.startswith(prefix) and name.endswith((".sql",".json"))}
    if actual != expected:
        raise ValueError("Database inputs differ from the release. Clean stale build outputs and rebuild.")


def export(directory, jar=None):
    framework = resources("app-server")
    business = resources("app-business")
    required = {
        "project-meta.sql", "reviewed.json", "reviewed.sql", "ownership.sql", "schema-owners.sql",
        "functions.sql", "agent-streams.sql", "agent-business.json", "shape.json", "objects-1.json",
        "objects-2.json", "objects-4.json", "framework/V4__reserved_admin.sql",
        "objects-5.json", "framework/V5__xinjing_ticket_jti.sql",
    }
    if not required <= framework.keys() or "business/plan.json" not in business:
        raise ValueError("Missing startup inputs")
    if jar:
        with ZipFile(jar) as bundle:
            check(bundle,"BOOT-INF/classes/db/",framework)
            deps = [n for n in bundle.namelist() if n.startswith("BOOT-INF/lib/") and n.endswith(".jar")]
            for module in ("flyway-core-", "flyway-database-postgresql-"):
                if not any(Path(n).name.startswith(module) for n in deps):
                    raise ValueError("Missing Flyway dependency")
            found = 0
            for dependency in deps:
                with ZipFile(BytesIO(bundle.read(dependency))) as nested:
                    if "db/business/plan.json" in nested.namelist():
                        check(nested, "db/", business)
                        found += 1
            if found != 1:
                raise ValueError("Expected exactly one business plan")
    directory.mkdir()
    for name,data in {**framework,**business}.items():
        path = directory / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    for path in ((ROOT / "app-server/src/main/java/com/app/startup").glob("*.java")):
        (directory / path.name).write_bytes(path.read_bytes())
    (directory / "README.md").write_bytes((ROOT / "docs/startup.md").read_bytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--jar", type=Path)
    args = parser.parse_args()
    export(args.directory,args.jar)
