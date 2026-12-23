"""Build a source archive with locked dependencies and an explicit allowlist."""

import hashlib
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROOT_FILES = [
    "pyproject.toml", "uv.lock", "uv.toml", "README.md", "AGENTS.md",
    ".gitignore", ".gitattributes", ".env.local", ".env.test", ".env.production",
    "install.sh", "start.sh", "restart.sh", "stop.sh", "verify.sh", "build.sh", "clean.sh",
]
EXCLUDED_DIRECTORIES = {"tests", "__pycache__", ".pytest_cache", ".ruff_cache"}


def package() -> Path:
    dist = ROOT / "dist"
    if dist.is_symlink():
        raise ValueError("Refusing symlink dist directory")
    dist.mkdir(exist_ok=True)
    output = dist / "python-service-template.tar.gz"
    checksum = dist / "SHA256SUMS"
    if output.is_symlink() or checksum.is_symlink():
        raise ValueError("Refusing symlink build output")
    files = [ROOT / name for name in ROOT_FILES]
    # Independently copied projects may keep their adopted standards locally.
    files.extend(
        path for path in (ROOT / "standards").rglob("*")
        if path.is_file() and path.suffix in {".md", ".html"}
    )
    for folder in ["src", "scripts", "docs", "windows"]:
        files.extend(
            path for path in (ROOT / folder).rglob("*")
            if path.is_file() and not EXCLUDED_DIRECTORIES.intersection(
                path.relative_to(ROOT).parts
            ) and path.suffix != ".pyc"
        )
    with tarfile.open(output, "w:gz") as archive:
        for path in sorted(files):
            if path.is_symlink():
                raise ValueError("Refusing symlink source")
            archive.add(path, arcname=path.relative_to(ROOT), recursive=False)
    checksum.write_text(f"{hashlib.sha256(output.read_bytes()).hexdigest()}  {output.name}\n")
    print(f"Built {output.name} with SHA256SUMS (source archive; wheels not included)")
    return output


if __name__ == "__main__":
    package()
