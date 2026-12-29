"""Controlled, non-Web database commands."""
import os
import sys

from app.core.config import get_settings
from app.db.session import build_engine
from app.db.startup.target import Blocked, inspect, require
from app.system.first_admin import enroll, ready


def external(conn, settings):
    from app.db.startup.permissions import FRAMEWORK, access, tables
    from sqlalchemy import text
    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
    target = inspect(conn, settings.app.env)
    require(target.binding and target.owner and target.domain and
            target.binding.get("database_id") == str(target.owner["database_id"]), "target")
    tables(conn, conn.scalar(text("SELECT session_user")), {k: access("table", v) for k, v in FRAMEWORK.items()})


def healthy(engine, settings):
    try:
        with engine.connect() as conn:
            if settings.database_migration_mode == "disabled":
                external(conn, settings)
            else:
                conn.exec_driver_sql("SET TRANSACTION READ ONLY")
                inspect(conn, settings.app.env).validate(conn)
            return ready(conn, settings)
    except Exception:
        return False


def startup(engine, settings):
    require("FIRST_ADMIN_FILE" not in os.environ, "permission")
    if settings.database.dialect != "postgresql":
        require(settings.database_migration_mode in {None, "disabled", "validate"}, "oracle-dba")
        return
    with engine.connect() as conn:
        mode = settings.database_migration_mode
        if mode != "disabled":
            from app.db.startup.migration import prepare
            prepare(conn, settings.app.env, startup=True)
        else:
            external(conn, settings)
            print("External database management. Version not verified.")
        require(ready(conn, settings), "admin")


def result(state):
    if os.getenv("STARTUP_MACHINE_RESULT") == "1":
        print("startup-v1", state)


def report_admin(available):
    print("Database and administrator ready." if available
          else "Database validated. Administrator pending. Run admin-init.")
    result("ready" if available else "pending")


def run(action: str) -> None:
    settings = get_settings()
    if settings.database.dialect != "postgresql" and action == "prepare":
        require(settings.database_migration_mode in {None, "disabled", "validate"}, "oracle-dba")
        print("Oracle uses the external DBA process. Version not verified.")
        result("oracle")
        return
    require(settings.database.dialect == "postgresql", "oracle-dba")
    engine = build_engine(settings.database)
    try:
        with engine.connect() as conn:
            if action == "db-migrate":
                from app.db.startup.migration import prepare
                require(settings.database_migration_mode != "disabled", "permission")
                prepare(conn, settings.app.env, explicit=True)
                print("Migration finished and application privileges verified.")
                return
            if settings.database_migration_mode == "disabled" and action != "db-validate":
                require(action == "prepare", "permission")
                external(conn, settings)
                require(ready(conn, settings), "admin")
                print("External database management. Version not verified.")
                result("external")
                return
            if action in {"prepare", "db-prepare"}:
                from app.db.startup.migration import prepare
                prepare(conn, settings.app.env)
                conn.rollback()
                if action == "db-prepare":
                    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
                    report_admin(ready(conn, settings))
                    return
            if action in {"prepare", "admin-init"}:
                enroll(conn, settings)
                print("First administrator and login channel verified.")
                return
            conn.exec_driver_sql("SET TRANSACTION READ ONLY")
            target = inspect(conn, settings.app.env)
            if action == "db-inspect":
                print("Project", target.project, target.environment, target.database,
                      target.route["server_addr"], target.route["server_port"], target.route["database_oid"],
                      "registered" if target.domain else "unregistered")
                result("registered" if target.domain else "unregistered")
            else:
                target.validate(conn)
                report_admin(ready(conn, settings))
    finally:
        engine.dispose()


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in {"db-inspect", "db-validate", "db-prepare", "db-migrate", "prepare", "admin-init"}:
        sys.exit(2)
    try:
        run(sys.argv[1])
    except Blocked as exc:
        sys.exit(f"Database action blocked ({exc}). Check the approved target, history and grants.")
    except Exception:
        sys.exit("Database action failed. Check connection, target, credentials and history.")
