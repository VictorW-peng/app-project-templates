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


def split_review(path: Path) -> tuple[bytes, bytes, bytes]:
    """Locate the exact top-level object without reformatting sibling definitions."""
    decoder = json.JSONDecoder()
    try:
        text = path.read_bytes().decode("utf-8")
        document = decoder.decode(text)
    except ValueError as exc:
        raise ValueError(f"{path}: {exc}") from exc
    if not isinstance(document, dict):
        raise ValueError(f"{path}: expected a JSON object")

    # The document is valid JSON. Skip whole values, including nested keys and strings.
    end = 0
    parts = None
    while (key_start := text.find('"', end)) != -1:
        key, key_end = decoder.raw_decode(text, key_start)
        start = text.index(":", key_end) + 1
        while text[start].isspace():
            start += 1
        value, end = decoder.raw_decode(text, start)
        if key == "project_meta":
            if parts is not None or not isinstance(value, dict):
                raise ValueError(f"{path}: expected exactly one project_meta object")
            parts = text[:start].encode(), text[start:end].encode(), text[end:].encode()
    if parts is None:
        raise ValueError(f"{path}: missing project_meta")
    return parts


def pending_changes() -> dict[Path, bytes]:
    changes = {}
    for paths in (SETUPS, (JAVA / "project-meta.sql", PYTHON / "project-meta.sql")):
        expected = lf(paths[0].read_bytes())
        for path in paths:
            if not path.exists() or path.read_bytes() != expected:
                changes[path] = expected

    source = JAVA / "reviewed.json"
    target = PYTHON / "reviewed.json"
    before, shared, after = split_review(source)
    expected = lf(shared)
    if shared != expected:
        changes[source] = before + expected + after
    before, current, after = split_review(target)
    if current != expected:
        changes[target] = before + expected + after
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
                if path.name == "reviewed.json":
                    name += "#project_meta"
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
