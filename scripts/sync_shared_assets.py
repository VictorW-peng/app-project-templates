"""Check shared assets, or copy them from java-backend-template with --sync."""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SETUPS = tuple(
    ROOT / template / "scripts/setup_local.py"
    for template in (
        "java-backend-template",
        "python-backend-template",
        "java-service-template",
        "python-service-template",
        "react-frontend-template",
    )
)
JAVA = ROOT / "java-backend-template/app-server/src/main/resources/db"
PYTHON = ROOT / "python-backend-template/src/app/db/startup"


def lf(data: bytes) -> bytes:
    return data.replace(b"\r\n", b"\n").replace(b"\r", b"\n")


def reviewed_bytes(path: Path) -> bytes:
    """Validate the canonical review before copying all three protocol domains."""
    def unique(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("duplicate key")
        return result

    data = lf(path.read_bytes())
    try:
        document = json.loads(data.decode("utf-8"), object_pairs_hook=unique)
    except ValueError as exc:
        raise ValueError(f"{path}: {exc}") from exc
    if (
        not isinstance(document, dict)
        or document.keys() != {"project_meta", "agentscope", "agent_app"}
        or not all(isinstance(domain, dict) and domain for domain in document.values())
    ):
        raise ValueError(f"{path}: expected project_meta, agentscope and agent_app objects")
    return data


def pending_changes() -> dict[Path, bytes]:
    changes = {}
    for paths in (SETUPS, (JAVA / "project-meta.sql", PYTHON / "project-meta.sql")):
        expected = lf(paths[0].read_bytes())
        for path in paths:
            if not path.exists() or path.read_bytes() != expected:
                changes[path] = expected

    source = JAVA / "reviewed.json"
    target = PYTHON / "reviewed.json"
    expected = reviewed_bytes(source)
    for path in (source, target):
        if not path.exists() or path.read_bytes() != expected:
            changes[path] = expected
    return changes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--check", action="store_true", help="report drift without writing (default)"
    )
    mode.add_argument(
        "--sync", action="store_true", help="replace differing copies using LF"
    )
    args = parser.parse_args()
    try:
        changes = pending_changes()
        if not args.sync:
            for path in changes:
                name = path.relative_to(ROOT).as_posix()
                print(f"Out of sync: {name}", file=sys.stderr)
            return int(bool(changes))

        for path in changes:
            if path.resolve() != path or (path.exists() and path.stat().st_nlink > 1):
                raise ValueError(f"Refusing to overwrite linked file: {path}")
        for path, data in changes.items():
            path.write_bytes(data)
            print(f"Updated {path.relative_to(ROOT).as_posix()}")
        return 0
    except (OSError, ValueError) as exc:
        print(exc, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
