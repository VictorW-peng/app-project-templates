"""Single-process HTTP server and a non-network configuration-check command."""

import argparse

from pydantic import ValidationError

from service_app.config import Settings


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["serve", "check-config"], nargs="?", default="serve")
    args = parser.parse_args()
    try:
        settings = Settings()
    except ValidationError:
        parser.exit(1, "Invalid service configuration.\n")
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
