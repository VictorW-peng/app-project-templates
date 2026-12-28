"""Controlled, non-Web database commands."""
import os
import sys

from app.core.config import get_settings
from app.db.session import build_engine
from app.db.startup.target import Blocked, inspect, require


def run(action: str) -> None:
    settings = get_settings()
    require(settings.database.dialect == "postgresql", "oracle-dba")
    require(os.getenv("DATABASE_MIGRATION_MODE", "validate") in {"auto", "validate", "disabled"}, "config")
    engine = build_engine(settings.database)
    try:
        with engine.connect() as conn:
            if action == "db-prepare":
                from app.db.startup.migration import prepare
                prepare(conn, settings.app.env)
                print("Database prepared. Verify the first administrator before starting.")
                return
            conn.exec_driver_sql("SET TRANSACTION READ ONLY")
            target = inspect(conn, settings.app.env)
            if action == "db-inspect":
                print("Project", target.project, target.environment, target.database,
                      target.route["server_addr"], target.route["server_port"],
                      "registered" if target.domain else "unregistered")
            else:
                target.validate(conn)
                print("Database validated.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in {"db-inspect", "db-validate", "db-prepare"}:
        sys.exit(2)
    try:
        run(sys.argv[1])
    except Blocked as exc:
        sys.exit(f"Database action blocked ({exc}). Check the approved target, history and grants.")
    except Exception:
        sys.exit("Database action failed. Check connection, target, credentials and history.")
