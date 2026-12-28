"""xinjing."""
from pathlib import Path

from alembic import op

revision = "002"
down_revision = "001"


def upgrade():
    script = Path(__file__).resolve().parents[2] / "002.sql"
    op.get_bind().exec_driver_sql(script.read_text(encoding="utf-8"), execution_options={"no_parameters": True})
