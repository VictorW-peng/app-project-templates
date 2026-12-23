import json
import subprocess
import sys
from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[2]
EXPORT_SCRIPT = BACKEND_ROOT / "scripts" / "export_openapi.py"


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
