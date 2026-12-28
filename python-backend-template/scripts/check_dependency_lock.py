from __future__ import annotations

import argparse
import re
import sys
import tomllib
from pathlib import Path
from typing import Any

NAME_PATTERN = re.compile(r"[-_.]+")
REQUIREMENT_PATTERN = re.compile(
    r"^\s*(?P<name>[A-Za-z0-9][A-Za-z0-9._-]*)"
    r"(?:\[(?P<extras>[^]]+)\])?\s*"
    r"(?P<specifier>[^;@]*?)\s*"
    r"(?:;\s*(?P<marker>.+))?$"
)


def _normalize_name(value: str) -> str:
    return NAME_PATTERN.sub("-", value).lower()


def _normalize_specifier(value: str) -> tuple[str, ...]:
    return tuple(sorted(part.strip() for part in value.split(",") if part.strip()))


def _normalize_marker(value: str) -> str:
    return " ".join(value.split())


def _parse_requirement(value: str) -> tuple[Any, ...]:
    if " @ " in value:
        raise ValueError(f"direct URL requirements are not supported by the lock check: {value}")
    match = REQUIREMENT_PATTERN.fullmatch(value)
    if match is None:
        raise ValueError(f"unsupported dependency declaration: {value}")
    extras = tuple(
        sorted(
            _normalize_name(extra.strip())
            for extra in (match.group("extras") or "").split(",")
            if extra.strip()
        )
    )
    return (
        _normalize_name(match.group("name")),
        extras,
        _normalize_specifier(match.group("specifier") or ""),
        _normalize_marker(match.group("marker") or ""),
    )


def _parse_locked_requirement(value: dict[str, Any]) -> tuple[Any, ...]:
    unsupported = {"git", "url", "path", "editable"}.intersection(value)
    if unsupported:
        fields = ", ".join(sorted(unsupported))
        raise ValueError(f"unsupported locked dependency fields: {fields}")
    return (
        _normalize_name(str(value["name"])),
        tuple(sorted(_normalize_name(str(extra)) for extra in value.get("extras", []))),
        _normalize_specifier(str(value.get("specifier", ""))),
        _normalize_marker(str(value.get("marker", ""))),
    )


def _dependency_set(values: list[str]) -> set[tuple[Any, ...]]:
    return {_parse_requirement(value) for value in values}


def _locked_dependency_set(values: list[dict[str, Any]]) -> set[tuple[Any, ...]]:
    return {_parse_locked_requirement(value) for value in values}


def check_dependency_lock(project_root: Path) -> None:
    pyproject_path = project_root / "pyproject.toml"
    lock_path = project_root / "uv.lock"
    if not pyproject_path.is_file() or not lock_path.is_file():
        raise ValueError("pyproject.toml and uv.lock are both required")

    with pyproject_path.open("rb") as handle:
        pyproject = tomllib.load(handle)
    with lock_path.open("rb") as handle:
        lock = tomllib.load(handle)

    project = pyproject.get("project", {})
    project_name = project.get("name")
    if not project_name:
        raise ValueError("pyproject.toml does not define project.name")

    root_package = next(
        (
            package
            for package in lock.get("package", [])
            if _normalize_name(str(package.get("name", ""))) == _normalize_name(project_name)
            and package.get("source", {}).get("virtual") == "."
        ),
        None,
    )
    if root_package is None:
        raise ValueError(f"uv.lock does not contain the local project {project_name!r}")

    metadata = root_package.get("metadata", {})
    declared_runtime = _dependency_set(project.get("dependencies", []))
    locked_runtime = _locked_dependency_set(metadata.get("requires-dist", []))
    if declared_runtime != locked_runtime:
        raise ValueError("uv.lock runtime dependencies do not match pyproject.toml")

    declared_groups = pyproject.get("dependency-groups", {})
    locked_groups = metadata.get("requires-dev", {})
    if set(declared_groups) != set(locked_groups):
        raise ValueError("uv.lock dependency groups do not match pyproject.toml")
    for group_name, requirements in declared_groups.items():
        if _dependency_set(requirements) != _locked_dependency_set(locked_groups[group_name]):
            raise ValueError(
                f"uv.lock dependency group {group_name!r} does not match pyproject.toml"
            )


def main() -> int:
    if sys.version_info[:2] != (3, 13):
        sys.exit('Select Python 3.13.x before checking the dependency lock.')
    parser = argparse.ArgumentParser(
        description="Check direct dependency metadata without coupling validation to an index URL."
    )
    parser.add_argument(
        "--project",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="backend project directory",
    )
    arguments = parser.parse_args()
    try:
        check_dependency_lock(arguments.project.resolve())
    except (KeyError, TypeError, ValueError, tomllib.TOMLDecodeError) as error:
        print(f"Dependency lock check failed: {error}", file=sys.stderr)
        return 1
    print("Dependency declarations match uv.lock.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
