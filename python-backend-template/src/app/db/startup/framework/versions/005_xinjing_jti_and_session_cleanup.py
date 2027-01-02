"""Record consumed Xinjing tickets and index scoped session expiry."""
from pathlib import Path

from alembic import op

revision = "005"
down_revision = "004"


def upgrade():
    script = Path(__file__).resolve().parents[2] / "005.sql"
    op.get_bind().exec_driver_sql(script.read_text(encoding="utf-8"), execution_options={"no_parameters": True})
