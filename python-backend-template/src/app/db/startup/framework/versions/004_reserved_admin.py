"""Enforce the reserved member/role pairing without changing published history."""
from pathlib import Path

from alembic import op

revision = "004"
down_revision = "003"


def upgrade():
    script = Path(__file__).resolve().parents[2] / "004.sql"
    op.get_bind().exec_driver_sql(script.read_text(encoding="utf-8"), execution_options={"no_parameters": True})
