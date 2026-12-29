"""Assemble only the backend files required for native Linux deployment."""

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def assemble(output: Path, environment: str, mode: str, uv: str) -> None:
    if sys.version_info[:2] != (3, 13):
        raise ValueError("Select Python 3.13.x.")
    files = [
        "startup.json", "docs/startup.md",
        "pyproject.toml", "uv.lock", "README.md",
        "service.sh", "scripts/start.sh", "scripts/check_dependency_lock.py",
        "scripts/check_config.py", "scripts/linux/service.sh", "scripts/linux/project.sh",
    ]
    sources = [ROOT / name for name in files]
    sources.extend((ROOT / "src").rglob("*.py"))
    sources.extend((ROOT / "src/app/sql").rglob("*.sql"))
    sources.extend((ROOT / "src/app/db/startup").rglob("*.sql"))
    sources.extend((ROOT / "src/app/db/startup").rglob("*.json"))
    for source in sources:
        relative = source.relative_to(ROOT)
        if ({"tests", "__pycache__", ".runtime", ".startup"}.intersection(relative.parts)
                or any(part.startswith(".env") for part in relative.parts)
                or source.name in {"first-admin.json", "first_admin.json"}):
            continue
        if source.resolve() != source or source.is_symlink():
            raise ValueError("Linked files are not supported in a native package")
        (output / relative).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, output / relative)
    if not (output / "src/app/main.py").is_file():
        raise ValueError("Application entry point missing")
    (output / "BUILD_ENV").write_text(environment + "\n", encoding="utf-8", newline="\n")
    (output / "DEPENDENCY_MODE").write_text(mode + "\n", encoding="utf-8", newline="\n")
    subprocess.run(
        [
            uv, "export", "--offline", "--quiet", "--frozen", "--no-dev",
            "--format", "requirements.txt", "--no-emit-project", "--no-header",
            "--no-annotate", "--output-file", str(output / "requirements.txt"),
        ],
        check=True, cwd=ROOT,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("environment", choices=("local", "test", "production"))
    parser.add_argument("mode", choices=("wheels", "index"))
    parser.add_argument("uv")
    args = parser.parse_args()
    assemble(args.output, args.environment, args.mode, args.uv)
