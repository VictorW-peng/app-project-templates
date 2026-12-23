"""Windows build hosts must prepare dependencies for the Linux delivery target."""

import importlib.util
from pathlib import Path

import pytest

SPEC = importlib.util.spec_from_file_location(
    "windows_wheels",
    Path(__file__).resolve().parents[2] / "scripts/windows/collect_linux_wheels.py",
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def test_delivery_markers_use_linux_instead_of_the_build_host():
    text = "\n".join([
        "colorama==0.4.6 ; sys_platform == 'win32' --hash=sha256:abc",
        "linux-only==1.0 ; sys_platform == 'linux' --hash=sha256:def",
        "common==1.0 --hash=sha256:123",
    ])
    selected = MODULE.linux_requirements(text)
    assert "colorama" not in selected
    assert "linux-only==1.0 --hash=sha256:def" in selected
    assert "common==1.0 --hash=sha256:123" in selected
    assert "sys_platform" not in selected


def test_delivery_requires_hashed_registry_dependencies():
    with pytest.raises(ValueError, match="hashed registry"):
        MODULE.linux_requirements("unsafe==1.0\n")
