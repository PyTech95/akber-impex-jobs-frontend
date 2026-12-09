"""Akber Impex recruitment website - API entry point.

Run locally:  uvicorn app.main:app --reload --port 8000
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pymongo.errors import PyMongoError

from .config import settings
from .db import ensure_indexes, get_db
from .routers import admin, auth, catalog, content, me, public
from .seed import ensure_admin, seed_demo_data

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_indexes()
    ensure_admin()
    if settings.seed_demo:
        seed_demo_data()
        content.seed_demo_content()
    content.seed_starter_articles()
    if settings.seed_products:
        catalog.seed_products()
    yield


app = FastAPI(title="Akber Impex API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,  # login uses a Bearer token, not cookies
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(auth.router)
app.include_router(public.router)
app.include_router(me.router)
app.include_router(admin.router)
app.include_router(catalog.public_router)
app.include_router(catalog.admin_router)
app.include_router(content.public_router)
app.include_router(content.admin_router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/healthz", include_in_schema=False)
def database_health():
    try:
        get_db().command("ping")
    except PyMongoError:
        return JSONResponse({"status": "unavailable", "database": "unavailable"}, status_code=503)
    return {"status": "ok", "database": "ok"}


# Optional: serve the built React site from the same service.
_dist = settings.frontend_dist
if _dist.is_dir() and (_dist / "index.html").is_file():
    _root = _dist.resolve()
    if (_root / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=_root / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        target = (_root / full_path).resolve()
        if full_path and target.is_file() and target.is_relative_to(_root):
            return FileResponse(target)
        # Every other address is a page of the React app.
        return FileResponse(_root / "index.html", headers={"Cache-Control": "no-cache"})
