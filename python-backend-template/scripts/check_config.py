"""Validate runtime configuration without starting the app or scheduler."""

import os
import sys
from pathlib import Path

from sqlalchemy.engine import make_url

from app.core.config import get_settings
from app.db.session import build_engine


def main() -> None:
    try:
        if sys.version_info[:2] != (3, 13):
            sys.exit("Select Python 3.13.x.")
        settings = get_settings()
        mode = os.getenv("DATABASE_MIGRATION_MODE", "validate")
        if mode not in {"auto", "validate", "disabled"}:
            sys.exit("Invalid DATABASE_MIGRATION_MODE.")
        if settings.database.dialect == "oracle" and mode == "auto":
            sys.exit("Oracle requires the DBA workflow.")
        url = make_url(settings.database.url)
        if not url.password or url.password.lower() in {"replace-me", "placeholder"} or "REPLACE_WITH_" in settings.database.url:
            sys.exit("Supply DATABASE__URL privately.")
        if settings.xj_entry_enabled:
            if not Path(settings.xj_public_key_file).is_file():
                sys.exit("Invalid XJ_PUBLIC_KEY_FILE.")
        if settings.app.env != sys.argv[1]:
            raise ValueError
        if settings.app.static_dir is not None and not settings.app.static_dir.is_dir():
            raise ValueError
        # Resolve the selected driver. SQLAlchemy opens connections lazily.
        build_engine(settings.database).dispose()
    except (ValueError, ImportError, IndexError):
        sys.exit("Check application environment, database configuration and driver.")
    print(settings.server.host)
    print(settings.server.port)


if __name__ == "__main__":
    main()
