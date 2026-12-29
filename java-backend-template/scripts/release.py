#!/usr/bin/env python3
"""Release the checked-out application tag. Local builds never call this module."""

import argparse
import gzip
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSION = r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)"
NAME = r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*"
COMMON = ("startup.json", "service.sh", "template.json", "application.json")
INPUTS = (
    *COMMON,
    "Dockerfile",
    ".dockerignore",
    "scripts/linux",
    "deploy",
    "pom.xml",
    ".mvn/maven-settings.xml",
    "docs/operations/runtime.md",
    "docs/startup.md",
    "scripts/review_startup.py",
    "app-common",
    "app-core",
    "app-business",
    "app-system",
    "app-server",
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def capture(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True).strip()


def git(*args):
    return capture("git", *args)


def metadata(tag):
    version = tag.rsplit("/", 1)[-1]
    require(
        re.fullmatch(rf"v{VERSION}", version) and not tag.startswith("-"), "Expected a vX.Y.Z tag"
    )
    ref = f"refs/tags/{tag}"
    git("check-ref-format", ref)
    commit = git("rev-parse", "--verify", ref + "^{commit}")
    require(
        git("rev-parse", "HEAD") == commit
        and not git("status", "--porcelain", "--untracked-files=normal"),
        "Check out the tagged commit with a clean business repository",
    )
    mount = git("rev-parse", "--show-prefix").rstrip("/")
    tree = git("rev-parse", "--verify", f"{commit}:{mount}")
    template = json.loads(git("cat-file", "blob", f"{tree}:template.json"))
    app = json.loads(git("cat-file", "blob", f"{tree}:application.json"))
    require(isinstance(app, dict) and isinstance(template, dict), "Expected JSON objects")
    require(re.fullmatch(NAME, app.get("name", "")), "Invalid application name")
    require(app.get("project_dir") == (mount or "."), "Application directory mismatch")
    require(app.get("version") == version[1:], "Business version must match the tag")
    base = app.get("baseline")
    require(
        isinstance(base, dict)
        and re.fullmatch(r"[0-9a-f]{40}(?:[0-9a-f]{24})?", base.get("commit", "")),
        "Expected a complete template baseline commit",
    )
    require(
        template.get("repository")
        and template.get("repository") == app.get("template")
        and re.fullmatch(NAME, template.get("directory", ""))
        and template["directory"] == app.get("template_dir")
        and re.fullmatch(VERSION, template.get("version", ""))
        and template["version"] == base.get("version"),
        "Template source or baseline mismatch",
    )
    return tree, {
        "RELEASE_NAME": app["name"],
        "RELEASE_VERSION": app["version"],
        "RELEASE_COMMIT": commit,
        "TEMPLATE_DIR": template["directory"],
        "BASELINE_VERSION": base["version"],
        "BASELINE_COMMIT": base["commit"],
    }


def private(path):
    return (
        any(part.startswith(".env") or part in {".startup", ".runtime"} for part in path.parts)
        or path.suffix.lower() in {".key", ".pem", ".p12", ".pfx", ".jks", ".local"}
        or path.name in {"first-admin.json", "first_admin.json"}
    )


def export_inputs(tree, root):
    # Read only this program's files from the tag, never local overlays or sibling programs.
    repo = git("rev-parse", "--show-toplevel")
    with tempfile.TemporaryFile() as stream:
        subprocess.run(
            ["git", "-C", repo, "archive", "--format=tar", tree, "--", *INPUTS],
            check=True,
            stdout=stream,
        )
        stream.seek(0)
        with tarfile.open(fileobj=stream) as archive:
            for member in archive:
                path = Path(member.name)
                require(
                    not path.is_absolute() and ".." not in path.parts and "\\" not in member.name,
                    "Invalid source path",
                )
                if member.isdir():
                    continue
                require(member.isfile(), "Only ordinary files are allowed in release inputs")
                if private(path) or any(
                    item in path.parts
                    for item in (
                        ".git",
                        ".runtime",
                        ".venv",
                        ".venv-windows",
                        "node_modules",
                        "__pycache__",
                    )
                ):
                    continue
                target = root / path
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(member) as source, target.open("xb") as dest:
                    shutil.copyfileobj(source, dest)
                if target.suffix == ".sh":
                    target.write_bytes(target.read_bytes().replace(b"\r\n", b"\n"))


def native_package(root, work, release):
    package = work / "package"
    package.mkdir()
    for name in COMMON:
        shutil.copyfile(root / name, package / name)
    (package / "docs").mkdir()
    shutil.copyfile(root / "docs/startup.md", package / "docs/startup.md")
    shutil.copytree(root / "scripts/linux", package / "scripts/linux")
    shutil.copytree(root / "deploy/source", package / "deploy/source")
    subprocess.run(
        [
            "bash",
            "-euo",
            "pipefail",
            "-c",
            """
        ROOT=$PWD
        ENVIRONMENT=production
        ACTION=package
        source scripts/linux/service.sh
        source scripts/linux/project.sh
        lock_runtime
        project_package "$1"
    """,
            "package",
            str(package),
        ],
        cwd=root,
        check=True,
    )
    (package / "release.json").write_text(json.dumps(release, indent=2) + "\n", encoding="utf-8")
    archive = work / "native.tar.gz"
    with tarfile.open(archive, "w:gz") as out:
        for path in sorted(package.rglob("*")):
            require(not path.is_symlink(), "Linked package entry")
            if path.is_file():
                require(
                    not private(path),
                    "Private configuration in native package",
                )
                out.add(path, arcname=path.relative_to(package), recursive=False)
    return archive


def prepare_image(root, release, remote_id=None):
    image = release["RELEASE_IMAGE"]
    labels = {
        "org.opencontainers.image.title": release["RELEASE_NAME"],
        "org.opencontainers.image.version": release["RELEASE_VERSION"],
        "org.opencontainers.image.revision": release["RELEASE_COMMIT"],
        "io.template.directory": release["TEMPLATE_DIR"],
        "io.template.version": release["BASELINE_VERSION"],
        "io.template.revision": release["BASELINE_COMMIT"],
    }
    present = capture("docker", "image", "ls", "--quiet", image)
    if not present and remote_id:
        subprocess.run(["docker", "pull", image], check=True)
    elif not present:
        command = ["docker", "build", "--provenance=false", "-t", image]
        for key, value in labels.items():
            command.extend(["--label", f"{key}={value}"])
        subprocess.run([*command, "."], cwd=root, check=True)
    details = json.loads(capture("docker", "image", "inspect", image))[0]
    actual = details["Config"].get("Labels") or {}
    require(
        all(actual.get(k) == v for k, v in labels.items()),
        "Local image conflicts with the requested release",
    )
    require(
        not remote_id or details["Id"] == remote_id,
        "Remote image already exists with different content",
    )
    return details["Id"]


def remote_config(image):
    result = subprocess.run(
        ["docker", "manifest", "inspect", image], capture_output=True, text=True
    )
    if result.returncode == 0:
        config = json.loads(result.stdout).get("config", {}).get("digest")
        require(config, "Expected a single-platform remote image")
        return config
    require(
        "manifest unknown" in result.stderr.lower() or "no such manifest" in result.stderr.lower(),
        "Cannot confirm remote image is absent",
    )
    return None


def push_image(image, image_id):
    # Recheck immediately before publishing in case another builder finished first.
    remote = remote_config(image)
    if remote:
        require(remote == image_id, "Remote image already exists with different content")
        return
    subprocess.run(["docker", "push", image], check=True)
    require(remote_config(image) == image_id, "Published image verification failed")


def release_application(args):
    tree, release = metadata(args.tag)
    base = release["RELEASE_NAME"] + "-" + release["RELEASE_VERSION"]
    output = Path(args.output or "dist").resolve()
    output.mkdir(parents=True, exist_ok=True)
    archive = output / (base + ("-source.tar.gz" if args.artifact == "source" else ".tar.gz"))
    compose = output / (base + "-compose")
    if args.output:
        require(not os.path.lexists(archive), "Refusing to replace an existing archive")
    if args.artifact == "image":
        require(
            not os.path.lexists(compose), "Refusing to replace an existing deployment directory"
        )
    with tempfile.TemporaryDirectory(dir=output, prefix=".release-") as temp:
        work = Path(temp)
        root = work / "source"
        root.mkdir()
        export_inputs(tree, root)
        if args.artifact == "source":
            os.link(native_package(root, work, release), archive)
            print(archive)
            return
        image = (
            f"{args.registry.rstrip('/')}/{release['RELEASE_NAME']}:{release['RELEASE_VERSION']}"
        )
        release["RELEASE_IMAGE"] = image
        stage = work / "compose"
        stage.mkdir()
        subprocess.run([sys.executable, "scripts/review_startup.py", str(stage / "dba-review")], cwd=root, check=True)
        for name in ("compose.yaml", "compose.file.yaml", "compose.prepare.yaml", "deploy.sh"):
            shutil.copyfile(root / "deploy/compose" / name, stage / name)
        (stage / "release.env").write_text(
            "".join(f"{k}={v}\n" for k, v in release.items()), encoding="utf-8"
        )
        remote_id = remote_config(image) if args.push else None
        image_id = prepare_image(root, release, remote_id)
        if args.output:
            with gzip.GzipFile(work / "image.gz", "wb", compresslevel=1, mtime=0) as bundle:
                with subprocess.Popen(["docker", "save", image], stdout=subprocess.PIPE) as proc:
                    shutil.copyfileobj(proc.stdout, bundle)
                    require(proc.wait() == 0, "Image export failed")
        if args.push:
            push_image(image, image_id)
        if args.output:
            os.link(work / "image.gz", archive)
            print(archive)
        stage.rename(compose)
        print(compose)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("--artifact", choices=["source", "image"], default="image")
    parser.add_argument("--registry")
    parser.add_argument("--push", action="store_true")
    parser.add_argument("--output")
    args = parser.parse_args()
    if not sys.platform.startswith("linux"):
        parser.error("Use Linux for formal releases")
    if args.artifact == "source":
        if not args.output or args.registry or args.push:
            parser.error("Source requires --output without --registry or --push")
    elif not (args.push or args.output) or not re.fullmatch(
        r"[a-z0-9][a-z0-9.-]*(?::[0-9]{1,5})?(?:/[a-z0-9][a-z0-9._-]*)*/?", args.registry or ""
    ):
        parser.error("Image requires a credential-free --registry and --output and/or --push")
    release_application(args)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError, OSError, subprocess.CalledProcessError, tarfile.TarError) as exc:
        sys.exit(f"Release failed: {exc}")
