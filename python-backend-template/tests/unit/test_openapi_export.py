import json
import re
import subprocess
import sys
from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[2]
EXPORT_SCRIPT = BACKEND_ROOT / "scripts" / "export_openapi.py"


def test_xinjing_export_is_separate(tmp_path):
    output = tmp_path / "xinjing.json"
    subprocess.run([sys.executable, str(EXPORT_SCRIPT), "--scope", "xinjing", "--output", str(output)], check=True)
    schema = json.loads(output.read_bytes())
    paths = schema["paths"]
    assert schema["servers"] == [{"url": "/api"}]
    assert set(paths) == {"/xinjing/entry", "/admin/xinjing/identities"}
    entry = paths["/xinjing/entry"]["get"]
    assert entry["operationId"] == "xinjingEntry" and entry["security"] == []
    ticket = entry["parameters"][0]
    assert ticket["name"] == "xj_token" and ticket["required"] and ticket["schema"]["maxLength"] == 8192
    assert set(entry["responses"]) == {"303"}
    redirect = entry["responses"]["303"]
    assert "content" not in redirect
    assert {"Cache-Control", "Referrer-Policy", "Location", "Set-Cookie"} <= redirect["headers"].keys()
    ops = paths["/admin/xinjing/identities"]
    assert ops["get"]["operationId"] == "xinjingIdentities"
    assert ops["post"]["operationId"] == "linkXinjingIdentity"
    assert all(op["security"] == [{"Cookie": []}, {"Bearer": []}] for op in ops.values())
    assert [p["name"] for p in ops["get"]["parameters"]] == ["pageNum", "pageSize", "member_ids"]
    ids = ops["get"]["parameters"][2]["schema"]
    assert ids["type"] == "array" and ids["maxItems"] == 100 and ids["uniqueItems"]
    page_schema = ops["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    assert "oneOf" not in page_schema  # 空 rows 同时符合两类分页。
    pages = page_schema["anyOf"]
    assert {s["$ref"].split("/")[-1] for s in pages} == {"SourcePage", "PendingPage"}
    assert ops["post"]["responses"]["200"]["content"]["application/json"]["schema"]["$ref"].endswith("/MemberResponse")
    assert set(ops["get"]["responses"]) == {"200", "400", "401", "403", "500"}
    assert set(ops["post"]["responses"]) == set(ops["get"]["responses"]) | {"409"}
    models = schema["components"]["schemas"]
    assert set(models["LinkIdentity"]["properties"]) == {
        "pending_id", "expected_sub", "sub", "display_name", "role_ids", "member_id"
    }
    fields = models["LinkIdentity"]["properties"]
    prelink = fields["sub"]
    assert prelink["minLength"] == 1 and prelink["maxLength"] == prelink["x-max-utf8-bytes"] == 1024
    assert "UTF-8" in prelink["description"]
    assert re.search(prelink["pattern"], "a b")
    assert all(not re.search(prelink["pattern"], s) for s in ("", " s", "s ", "s\n", "a\x00b"))
    assert not {"x-max-utf8-bytes", "maxLength", "pattern"}.intersection(fields["expected_sub"])
    assert set(models["PendingIdentity"]["required"]) == {"id", "subject_hint", "first_seen_at"}
    assert set(models["MemberSource"]["required"]) == {"member_id", "source"}
    assert len(models["LinkIdentity"]["allOf"]) == 2
    for choice in models["LinkIdentity"]["allOf"]:
        left, right = choice["oneOf"]
        for selected, other in ((left, right), (right, left)):
            assert selected["not"]["anyOf"] == [{"required": [key]} for key in other["required"]]
    assert models["LinkIdentity"]["additionalProperties"] is False
    assert set(models["MemberSource"]["properties"]["source"]["enum"]) == {"local", "xinjing", "both"}


def test_application_export_matches_browser_contract(tmp_path: Path) -> None:
    output = tmp_path / "app.json"
    command = [sys.executable, str(EXPORT_SCRIPT), "--scope", "application", "--output", str(output)]
    subprocess.run(command, cwd=BACKEND_ROOT, check=True)
    first = output.read_bytes()
    subprocess.run(command, cwd=BACKEND_ROOT, check=True)
    assert output.read_bytes() == first
    schema = json.loads(first)
    assert schema["servers"] == [{"url": "/api"}]
    assert len(schema["paths"]) == 12
    assert sum(map(len, schema["paths"].values())) == 14
    for path, methods in schema["paths"].items():
        assert path.startswith(("/auth/", "/admin/", "/business/"))
        for operation in methods.values():
            assert "422" not in operation["responses"]
            assert {"400", "401", "403", "500"} <= operation["responses"].keys()
            if path != "/auth/login":
                assert operation["security"] == [{"Cookie": []}, {"Bearer": []}]
    assert "content" not in schema["paths"]["/auth/logout"]["post"]["responses"]["204"]
    models = schema["components"]["schemas"]
    assert set(models["Me"]["required"]) == {"expires_in", "user"}
    assert set(models["PermissionUser"]["properties"]) == {
        "id", "username", "display_name", "permissions", "roles",
    }
    assert {"RoleOptionPage", "RolePage", "MemberPage", "ExampleResponse"} <= models.keys()


def test_openapi_export_uses_real_routes_and_stable_error_schema(tmp_path: Path) -> None:
    first_output = tmp_path / "first.json"
    second_output = tmp_path / "second.json"

    for output in (first_output, second_output):
        subprocess.run(
            [sys.executable, str(EXPORT_SCRIPT), "--output", str(output)],
            cwd=BACKEND_ROOT,
            check=True,
        )

    schema = json.loads(first_output.read_text(encoding="utf-8"))
    assert "/api/demo/states" in schema["paths"]
    assert "ErrorResponse" in schema["components"]["schemas"]
    assert first_output.read_bytes() == second_output.read_bytes()
    assert b"\r\n" not in first_output.read_bytes()
