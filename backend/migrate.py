"""Apply reviewed database migrations: python -m backend.migrate."""
from .config import Settings
from .db import SCHEMA_VERSION, initialize, make_database

if __name__ == "__main__":
    engine, factory = make_database(Settings())
    initialize(engine, factory)
    engine.dispose()
    print(f"AKBER IMPEX schema v{SCHEMA_VERSION} is ready.")
