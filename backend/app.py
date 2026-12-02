"""Same-origin recruitment service. Run with uvicorn backend.app:app."""
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import admin_routes, application_routes, auth_routes, candidate_routes, job_routes, public_routes
from .config import Settings
from .db import initialize, make_database
from .middleware import SecurityMiddleware
from .security import APIError

LOGGER = logging.getLogger("akber.backend")


def create_app(settings=None):
    settings = settings or Settings()
    engine, session_factory = make_database(settings)

    @asynccontextmanager
    async def lifespan(application):
        initialize(engine, session_factory)
        yield
        engine.dispose()

    application = FastAPI(title="AKBER IMPEX Recruitment", version="1.0.0", lifespan=lifespan,
                          docs_url=None,
                          redoc_url=None, openapi_url="/api/openapi.json" if settings.app_env != "production" else None)
    application.state.settings = settings
    application.state.engine = engine
    application.state.session_factory = session_factory
    application.add_middleware(SecurityMiddleware, settings=settings)

    @application.exception_handler(APIError)
    async def api_error(request, error):
        body = {"code": error.code, "message": error.message}
        if error.fields:
            body["fields"] = error.fields
        return JSONResponse({"error": body}, status_code=error.status, headers=error.headers)

    @application.exception_handler(RequestValidationError)
    async def validation_error(request, error):
        fields = {}
        for item in error.errors()[:20]:
            field = ".".join(str(part) for part in item.get("loc", []) if part not in {"body", "query", "path"}) or "form"
            fields[field] = item.get("msg", "Invalid value.")
        return JSONResponse({"error": {"code": "validation_error", "message": "Check the highlighted fields and try again.", "fields": fields}}, status_code=422)

    @application.exception_handler(IntegrityError)
    async def integrity_error(request, error):
        return JSONResponse({"error": {"code": "conflict", "message": "This record already exists or changed during your request. Refresh and try again."}}, status_code=409)

    @application.exception_handler(StarletteHTTPException)
    async def http_error(request, error):
        code = "not_found" if error.status_code == 404 else "request_failed"
        return JSONResponse({"error": {"code": code, "message": str(error.detail)}}, status_code=error.status_code, headers=error.headers)

    @application.exception_handler(Exception)
    async def unexpected_error(request, error):
        # Log error class only: SQL, credentials, uploaded files and applicant fields never enter logs.
        LOGGER.error("Unhandled backend failure: %s", type(error).__name__)
        return JSONResponse({"error": {"code": "server_error", "message": "The service is temporarily unavailable. Please try again."}}, status_code=500,
                            headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY"})

    @application.get("/healthz")
    def health():
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            return {"status": "ok", "database": "ok"}
        except SQLAlchemyError:
            return JSONResponse({"status": "unavailable", "database": "unavailable"}, status_code=503)

    for router in (auth_routes.router, job_routes.router, candidate_routes.router, application_routes.router, admin_routes.router):
        application.include_router(router)

    def static_endpoint(name):
        def serve():
            path = settings.static_dir / name
            if not path.is_file():
                raise HTTPException(404, "Asset not found.")
            # Versionless UI assets must revalidate across coordinated API releases.
            return FileResponse(path, headers={"Cache-Control": "no-cache"})
        return serve

    for asset in ("app.js", "i18n.js", "styles.css", "admin.js", "admin.css"):
        application.add_api_route("/" + asset, static_endpoint(asset), methods=["GET"], include_in_schema=False)
    assets = settings.static_dir / "assets"
    if assets.is_dir():
        application.mount("/assets", StaticFiles(directory=assets), name="assets")
    application.include_router(public_routes.router)
    return application


app = create_app()
