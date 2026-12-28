"""application."""
from pathlib import Path

from alembic import op

revision = "001"
down_revision = None


def upgrade():
    script = Path(__file__).resolve().parents[2] / "001.sql"
    op.get_bind().exec_driver_sql(script.read_text(encoding="utf-8"), execution_options={"no_parameters": True})
