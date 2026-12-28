"""Exercise the initializer's current public wiring against isolated template sources."""
import json
from pathlib import Path
import shutil
import subprocess
import sys

project = Path(__file__).resolve().parents[2]
agent = project.parent / "agent-service-template"
initializer = project.parent / "project-initializer/skills/biz-init/scripts"
sys.path.insert(0,str(initializer))
from project_init.frontend import chat_pair
from project_init.wiring import wire

host = project / "react-frontend-template"
base = project / ".codex-temp"
assert base.is_dir() and base.resolve() == base
sources = {"app":project, "agent":agent}
normal, chat = chat_pair(sources)


def copy(source, target):
    files = subprocess.check_output(
        ["git","-C",str(source),"-c","core.quotePath=false","ls-files","--cached","--others","--exclude-standard","-z"]
    ).decode().split("\0")
    for name in filter(None,files):
        file = source/name
        assert file.resolve().is_relative_to(source) and not file.is_symlink() and file.is_file()
        output = target/name
        output.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(file,output)


for choice in ("api","light","drawer"):
    dest = base / ("project-startup-"+choice)
    dest.mkdir()
    copy(host,dest)
    app = dest/"src/modules/home/HomePage.tsx"
    original = app.read_bytes()
    entries = ["page"] if choice=="light" else [choice]
    cfg = {"components":{"agent":{"ports":{"http":15002}},
                         "frontend":{"template":"react-frontend","dir":dest.name}},
           "wiring":{"agent_entries":entries,
                     "application":{"session_owner":"agent" if choice=="light" else "backend"}}}
    if choice != "api":
        copy(agent/"frontend-module",dest/"src/modules/agent")
        for name, content in zip(("package.json","package-lock.json"),chat):
            (dest/name).write_text(json.dumps(content,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    wire(base,cfg)
    assert app.read_bytes()==original
    registry = (dest/"src/app/modules/registry.ts").read_text(encoding="utf-8")
    assert ("modules/agent/manifest" in registry)==(choice!="api")
    assert (dest/"src/modules/agent").exists()==(choice!="api")
    for suffix in ("local","test","production"):
        env = (dest/(".env."+suffix)).read_text(encoding="utf-8")
        assert "AGENT_PROXY_TARGET=http://127.0.0.1:15002" in env
        if choice=="light":
            assert "API_PROXY_TARGET=http://127.0.0.1:15002" in env
    print(choice,"wiring, existing home and proxy OK")
