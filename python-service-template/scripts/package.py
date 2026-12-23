"""Build the Linux runtime archive from the explicit source allowlist."""

import sys
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROOT_FILES = [
    "pyproject.toml", "uv.lock", "uv.toml", "README.md",
    ".env.local", ".env.test", ".env.production",
    "service.sh", "scripts/linux/service.sh", "scripts/linux/project.sh",
]


def runtime_files(*, production_only=False):
    candidates = [ROOT / name for name in ROOT_FILES]
    candidates.extend((ROOT / "src").rglob("*.py"))
    for path in sorted(candidates):
        relative = path.relative_to(ROOT)
        if production_only and relative.as_posix() in {".env.local", ".env.test"}:
            continue
        if "tests" in relative.parts or "__pycache__" in relative.parts:
            continue
        if path.resolve() != path or path.is_symlink():
            raise ValueError("Refusing symlink source")
        if not path.is_file():
            raise ValueError(f"Missing runtime file: {relative}")
        yield relative


def package() -> Path:
    dist = ROOT / "dist"
    if dist.is_symlink():
        raise ValueError("Refusing symlink dist directory")
    dist.mkdir(exist_ok=True)
    output = dist / "python-service-template.tar.gz"
    if output.is_symlink():
        raise ValueError("Refusing symlink build output")
    files = list(runtime_files())
    with tarfile.open(output, "w:gz") as archive:
        for relative in files:
            archive.add(ROOT / relative, arcname=relative, recursive=False)
    print(f"Built {output.name} (locked sources, no wheels)")
    return output


if __name__ == "__main__":
    if len(sys.argv) == 1:
        package()
    else:
        from shutil import copy2

        destination = Path(sys.argv[1])
        for relative in runtime_files(production_only=True):
            (destination / relative).parent.mkdir(exist_ok=True, parents=True)
            copy2(ROOT / relative, destination / relative)
