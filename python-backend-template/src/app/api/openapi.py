"""从 FastAPI 实际操作补充动态凭据约定，并按引用裁剪交付给前端的模型。"""

from typing import Any

from fastapi import FastAPI


def _application(operation: dict) -> bool:
    return bool({"auth", "admin", "business"}.intersection(operation.get("tags", [])))


def install_application_schema(app: FastAPI, cookie_name: str) -> None:
    original = app.openapi

    def openapi() -> dict:
        if app.openapi_schema:
            return app.openapi_schema
        schema = original()
        # 统一两个生成器对单值枚举的表示。
        token_type = schema["components"]["schemas"]["ApiLogin"]["properties"]["token_type"]
        token_type["enum"] = [token_type.pop("const")]
        schema["components"].setdefault("securitySchemes", {}).update(
            {
                "Cookie": {"type": "apiKey", "name": cookie_name, "in": "cookie"},
                "Bearer": {"type": "http", "scheme": "bearer"},
            }
        )
        for methods in schema["paths"].values():
            for method, op in methods.items():
                if not _application(op) and "xinjing" not in op.get("tags", []):
                    continue
                responses = op["responses"]
                responses.pop("422", None)
                operation = op["operationId"]
                if operation == "xinjingEntry":
                    op["security"] = []
                    continue
                if operation == "xinjingIdentities":
                    # 省略 member_ids 查询待授权，显式传入只能是数组。
                    ids = next(p["schema"] for p in op["parameters"] if p["name"] == "member_ids")
                    ids.update(next(s for s in ids.pop("anyOf") if s["type"] == "array"))
                op["security"] = [] if operation == "login" else [{"Cookie": []}, {"Bearer": []}]
                if method != "get":
                    op.setdefault("parameters", []).extend(
                        [
                            {
                                "name": "X-App-Client",
                                "in": "header",
                                "description": "网页必传，Bearer 禁用",
                                "schema": {"type": "string", "enum": ["browser"]},
                            },
                            {
                                "name": "Origin",
                                "in": "header",
                                "description": "网页必传，精确匹配",
                                "schema": {"type": "string"},
                            },
                        ]
                    )
                if operation in ("login", "logout"):
                    success = responses["200" if operation == "login" else "204"]
                    success["headers"] = {
                        "Set-Cookie": {
                            "description": "网页签发或清除 HttpOnly Cookie",
                            "schema": {"type": "string"},
                        }
                    }
                # 芯境两类分页均允许空 rows，保留 FastAPI 的 anyOf。
                if operation == "login":
                    body = responses["200"]["content"]["application/json"]["schema"]
                    body["oneOf"] = body.pop("anyOf")
        return schema

    app.openapi = openapi


def application_schema(schema: dict, prefix: str, scope: str = "application") -> dict:
    paths = {}
    for path, methods in schema["paths"].items():
        operations = {
            name: op for name, op in methods.items()
            if ("xinjing" in op.get("tags", []) if scope == "xinjing" else _application(op))
        }
        if operations:
            paths[path.removeprefix(prefix)] = operations
    models = {}

    def collect(value: Any) -> None:
        if isinstance(value, list):
            for item in value:
                collect(item)
        elif isinstance(value, dict):
            ref = value.get("$ref", "")
            if ref.startswith("#/components/schemas/"):
                name = ref.rsplit("/", 1)[1]
                if name not in models:
                    models[name] = schema["components"]["schemas"][name]
                    collect(models[name])
            for child in value.values():
                collect(child)

    collect(paths)
    return {
        "openapi": schema["openapi"],
        "info": schema["info"],
        "servers": [{"url": prefix}],
        "paths": paths,
        "components": {"securitySchemes": schema["components"]["securitySchemes"], "schemas": models},
    }
