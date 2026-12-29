"""Load the selected component inputs once, before framework configuration binding."""

import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
RESERVED = {
    "APP_ENV", "APP_ENV_FILE", "FIRST_ADMIN_FILE", "FIRST_ADMIN_PASSWORD",
    "DATABASE_MIGRATION_CREDENTIAL_FILE", "DATABASE_URL", "DATABASE__URL",
    "POSTGRESQL_DATABASE_URL",
}


class InputError(ValueError):
    """Only declaration key names can leave the configuration boundary."""

    def __init__(self, key: str):
        super().__init__(key if re.fullmatch("[A-Z][A-Z0-9_]*", key) else "startup.json")


def parse_env(text: str) -> dict[str, str]:
    text = text.replace("\r\n", "\n")
    if text.startswith("\ufeff") or "\r" in text or "\0" in text:
        raise ValueError("Invalid environment file encoding")
    values = {}
    for number, line in enumerate(text.split("\n"), 1):
        line = line.strip(" \t")
        if not line or line.startswith("#"):
            continue
        key, sep, value = line.partition("=")
        key, value = key.strip(" \t"), value.strip(" \t")
        if (not sep or not re.fullmatch("[A-Z][A-Z0-9_]*", key)
                or key in values or key in RESERVED):
            raise ValueError(f"Invalid environment assignment at line {number}")
        if value.startswith(("'", '"')):
            if len(value) < 2 or value[0] != value[-1]:
                raise ValueError(f"Unmatched quote at line {number}")
            value = value[1:-1]
        values[key] = value
    return values


def load_environment() -> dict[str, str]:
    env = os.environ.get("APP_ENV", "local")
    if env not in ("local", "test", "production"):
        raise ValueError("APP_ENV")
    declaration = json.loads((ROOT / "startup.json").read_bytes())
    if declaration["schema_version"] != 2 or declaration["template"] != "python-backend":
        raise ValueError("startup.json")
    path = ROOT / os.environ.get("APP_ENV_FILE", f".env.{env}")
    private = {}
    if "APP_ENV_FILE" in os.environ or (
        env != "production" and (path.exists() or path.is_symlink())
    ):
        if path.is_symlink() or not path.is_file():
            raise ValueError("APP_ENV_FILE")
        private = parse_env(path.read_bytes().decode("utf-8"))
    result = {"APP_ENV": env}
    items = declaration["inputs"] + declaration["business_inputs"]
    for item in items:
        key = item["key"]
        if key in RESERVED or item["scope"] == "first_admin":
            continue
        default = item["defaults"].get(env)
        if "storage" in item["when"] and result.get("DATABASE_TYPE") not in item["when"]["storage"]:
            default = None
        value = os.environ.get(key, private.get(key, default))
        if value is None:
            continue
        if not value and not item["empty_allowed"]:
            raise InputError(key)
        if (key == "DATABASE_HOST" and env == "local"
                and os.environ.get("APP_CONTAINER") == "1"
                and key not in os.environ and key in private
                and value in {"localhost", "127.0.0.1", "::1"}):
            value = "host.docker.internal"
        result[key] = value
    context = {
        "environment": env, "role": "backend", "session_owner": "backend", "light": "false",
        "target": "deployment" if env == "production" else (
            "compose" if os.getenv("APP_CONTAINER") == "1" else "native"),
        "storage": result.get("DATABASE_TYPE", "none"),
        "cache": result.get("CACHE_TYPE", "database"),
        "bridge": result.get("AGENT_BRIDGE_ENABLED", "false"),
        "login_mode": result.get("AUTH_LOGIN_MODE", "local"),
        "first_visit": result.get("XJ_FIRST_VISIT", "pending"), "action": "start",
        "migration_mode": result.get("DATABASE_MIGRATION_MODE", "validate"),
    }
    for item in items:
        if item["scope"] == "first_admin" or item["key"] in result:
            continue
        required = item["required"] == "blocking" or (
            env == "production" and item["required"] == "deferred"
        )
        if required and all(context[k] in options for k, options in item["when"].items()):
            raise InputError(item["key"])
    if not re.fullmatch("[a-z][a-z0-9]*(-[a-z0-9]+)*", result["PROJECT_ID"]):
        raise ValueError("PROJECT_ID")
    return result
