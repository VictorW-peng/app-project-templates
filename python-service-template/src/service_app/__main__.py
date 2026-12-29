"""Single-process HTTP server and a non-network configuration-check command."""

import argparse

from service_app.config import Settings
from service_app.environment import InputError


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "command", choices=["serve", "check-config", "listener"], nargs="?", default="serve"
    )
    args = parser.parse_args()
    try:
        settings = Settings()
    except InputError as error:
        parser.exit(1, f"Check {error} in the selected inputs.\n")
    except (ValueError, OSError, KeyError):
        parser.exit(1, "Invalid service configuration.\n")
    if args.command == "listener":
        print(settings.host, settings.port)
        return
    if args.command == "check-config":
        print(f"Configuration valid ({settings.env})")
        return

    import uvicorn

    from service_app.application import create_app

    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level,
        access_log=False,
    )


if __name__ == "__main__":
    main()
