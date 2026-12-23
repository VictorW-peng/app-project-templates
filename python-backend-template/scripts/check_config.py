"""Validate runtime configuration without starting the app or scheduler."""

import sys

from app.core.config import get_settings
from app.db.session import build_engine


def main() -> None:
    try:
        settings = get_settings()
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
