"""Local managed preview entrypoint; production uses uvicorn directly."""
import argparse
import os
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
parser = argparse.ArgumentParser()
parser.add_argument("--host", default="0.0.0.0")
parser.add_argument("--port", type=int, default=int(os.getenv("PORT", "3000")))
args, _ = parser.parse_known_args()
os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("DATABASE_URL", f"sqlite:///{root / '.local' / 'akber.sqlite'}")
(root / ".local").mkdir(exist_ok=True)
local_env = root / ".local" / "preview.env"
if local_env.exists():
    for line in local_env.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip())

import uvicorn

uvicorn.run("backend.app:app", host=args.host, port=args.port, reload=False, access_log=False)
