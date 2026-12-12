"""Akber Impex recruitment website - API entry point.

Run locally:  uvicorn app.main:app --reload --port 8000
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pymongo.errors import PyMongoError

from . import seo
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
    catalog.ensure_category_slugs()
    yield


app = FastAPI(title="Akber Impex API", version="1.0.0", lifespan=lifespan)

# Pages, scripts and API answers travel compressed: a faster site for visitors and for search robots.
app.add_middleware(GZipMiddleware, minimum_size=1024)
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
app.include_router(seo.router)  # /sitemap.xml, /robots.txt, /api/public/seo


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
class LongCache(StaticFiles):
    """Vite puts a content hash into every file name in /assets, so a browser may keep them for good."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


def _deploy_check(request: Request) -> bool:
    """True for the requests of the deployment tools.

    ops/vps-updater and ops/live-update compare /ru, /en and /admin byte for byte
    with the built index.html before and after a release. They ask with curl and
    the header "Cache-Control: no-cache"; such a request gets the untouched file.
    Everyone else gets the page filled in for search engines (see seo.py).
    """
    agent = request.headers.get("user-agent", "")
    return agent.startswith("curl/") and request.headers.get("cache-control", "").strip().lower() == "no-cache"


_dist = settings.frontend_dist
if _dist.is_dir() and (_dist / "index.html").is_file():
    _root = _dist.resolve()
    _shell = (_root / "index.html").read_text(encoding="utf-8")
    if (_root / "assets").is_dir():
        app.mount("/assets", LongCache(directory=_root / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str, request: Request):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        target = (_root / full_path).resolve()
        if full_path and target.is_file() and target.is_relative_to(_root):
            return FileResponse(target)
        # Every other address is a page of the React app.
        plain = FileResponse(_root / "index.html", headers={"Cache-Control": "no-cache"})
        if _deploy_check(request):
            return plain
        try:
            page = seo.resolve("/" + full_path, dict(request.query_params), prefer=seo.prefer_lang(request))
            if page.redirect:
                headers = {"Vary": "Accept-Language, Cookie"} if page.redirect_code == 302 else {}
                return RedirectResponse(page.redirect, status_code=page.redirect_code, headers=headers)
            body = seo.render(_shell, page)
        except PyMongoError:
            # The database is away: the bare page still loads and shows the site's own notice.
            return plain
        return HTMLResponse(body, status_code=page.status, headers={"Cache-Control": "no-cache"})
