"""Export from the real composition root; never connect to a database."""

import json
import sys

from service_app.application import create_app
from service_app.config import Settings

if __name__ == "__main__":
    env = sys.argv[1] if len(sys.argv) == 2 else "local"
    print(json.dumps(create_app(Settings(env=env)).openapi(), ensure_ascii=False, indent=2))
