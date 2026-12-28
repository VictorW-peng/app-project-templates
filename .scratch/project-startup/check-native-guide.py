"""Exercise native tar assembly using an already-built, checked JAR without publishing."""
import importlib.util
import json
from pathlib import Path
import shutil
import tarfile
import tempfile

copy = Path(".codex-temp/project-startup-java").resolve()
assert copy.is_dir()
source = Path("java-backend-template").resolve()
spec = importlib.util.spec_from_file_location("native_release",source/"scripts/release.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
with tempfile.TemporaryDirectory(dir=copy/".runtime") as directory:
    work = Path(directory)
    root = work/"export"
    root.mkdir()
    for item in release.COMMON:
        if item == "application.json":
            (root/item).write_text("{}")
        else:
            shutil.copyfile(source/item,root/item)
    for item in ("scripts/linux","docs/operations","deploy/source","app-business/src/main/resources/db",
                 "app-server/src/main/resources/db","app-server/src/main/java/com/app/startup"):
        shutil.copytree(copy/item,root/item)
    for item in ("docs/startup.md","scripts/review_startup.py","app-server/target/java-backend-template.jar"):
        (root/item).parent.mkdir(exist_ok=True,parents=True)
        shutil.copyfile(copy/item,root/item)
    # Only skip the Linux dependency fetch and compile. Use the actual review export and package scripts.
    with (root/"scripts/linux/project.sh").open("a") as f:
        f.write("\nresolve_dependencies() { :; }\ncompile_jar() { :; }\n")
    archive = release.native_package(root,work,{})
    with tarfile.open(archive) as tar:
        spec = json.load(tar.extractfile("startup.json"))
        assert tar.extractfile(spec["database"]["dba"]).read() == (source/"docs/startup.md").read_bytes()
        assert tar.extractfile("dba-review/framework/V4__reserved_admin.sql").read()
        print("Native Java archive guide and DBA review matched")
