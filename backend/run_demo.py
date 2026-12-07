"""Quick preview without installing MongoDB.

Starts the whole site (API + built React app, if `frontend/dist` exists) on
http://localhost:8000 with an in-memory database. Everything is lost when the
process stops, so use it only to look around:

    pip install -r requirements-dev.txt
    python run_demo.py

The admin email and a temporary password are printed in the console
(or set ADMIN_EMAIL / ADMIN_PASSWORD before starting).
"""
import os

import mongomock
import uvicorn
from mongomock.gridfs import enable_gridfs_integration

from app import db

enable_gridfs_integration()
db.set_client(mongomock.MongoClient(tz_aware=True))

if __name__ == "__main__":
    from app.main import app

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")), log_level="info")
