"""Evaluate locked markers for the Linux delivery target before downloading wheels."""

import os
import subprocess
import sys
from pathlib import Path

from packaging.markers import default_environment
from packaging.requirements import Requirement


def linux_requirements(text: str) -> str:
    environment = default_environment()
    environment.update(
        sys_platform="linux", os_name="posix", platform_system="Linux",
        platform_machine="x86_64", python_version="3.13", python_full_version="3.13.0",
        implementation_name="cpython", platform_python_implementation="CPython",
    )
    selected = []
    for line in text.replace("\\\n", " ").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        requirement, separator, hashes = line.partition(" --hash=")
        parsed = Requirement(requirement.strip())
        if parsed.url or not separator:
            raise ValueError("Only hashed registry requirements are supported")
        if parsed.marker is None or parsed.marker.evaluate(environment):
            selected.append(requirement.split(";", 1)[0].strip() + separator + hashes)
    if not selected:
        raise ValueError("No Linux dependencies selected")
    return "\n".join(selected) + "\n"


def main() -> None:
    requirements = Path(sys.argv[1])
    wheels = Path(sys.argv[2])
    wheels.mkdir()
    linux_lock = requirements.with_name("requirements.linux.txt")
    linux_lock.write_text(linux_requirements(requirements.read_text(encoding="utf-8")), encoding="utf-8")
    # Use the local base interpreter's pip; keep pip outside the locked project environment.
    interpreter = sys.argv[3]
    environment = os.environ.copy()
    environment.pop("PYTHONPATH", None)
    try:
        subprocess.run(
            [interpreter, "-m", "pip", "download", "--dest", str(wheels),
             "--requirement", str(linux_lock), "--require-hashes", "--no-deps",
             "--only-binary=:all:", "--platform", "manylinux_2_28_x86_64",
             "--platform", "manylinux2014_x86_64", "--python-version", "3.13",
             "--implementation", "cp", "--abi", "cp313", "--timeout", "120", "--retries", "3"],
            check=True, env=environment,
        )
    finally:
        linux_lock.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
