"""Same-origin protection and response hardening at the ASGI boundary."""
from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse


class BodyTooLarge(Exception):
    pass


class SecurityMiddleware:
    def __init__(self, app, settings):
        self.app = app
        self.settings = settings

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = Headers(scope=scope)
        path = scope.get("path", "")
        maximum = (9 * 1024 * 1024) if path == "/api/candidate/files" else 256 * 1024
        started = False

        async def hardened_send(message):
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                out = MutableHeaders(scope=message)
                out["X-Content-Type-Options"] = "nosniff"
                out["X-Frame-Options"] = "DENY"
                out["Referrer-Policy"] = "strict-origin-when-cross-origin"
                out["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
                if "Content-Security-Policy" not in out:
                    out["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
                if self.settings.app_env == "production":
                    out["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
                if path.startswith("/api/") or path.startswith("/admin") or any(f"/{part}" in path for part in ("account", "login", "register")):
                    out["Cache-Control"] = "no-store"
                    out["Pragma"] = "no-cache"
                    out["X-Robots-Tag"] = "noindex, nofollow"
                elif self.settings.app_env != "production":
                    out["X-Robots-Tag"] = "noindex, nofollow"
            await send(message)

        async def reject(status, code, message):
            response = JSONResponse({"error": {"code": code, "message": message}}, status_code=status)
            await response(scope, receive, hardened_send)

        if scope.get("method") in {"POST", "PATCH", "PUT", "DELETE"}:
            origin = headers.get("origin")
            expected = self.settings.public_base_url or f'{scope.get("scheme", "http")}://{headers.get("host", "")}'
            source = origin or headers.get("referer")
            if not source:
                return await reject(403, "origin_rejected", "This request must come from this website.")
            parsed, wanted = urlsplit(source), urlsplit(expected)
            if (parsed.scheme, parsed.netloc) != (wanted.scheme, wanted.netloc) or (origin and parsed.path not in {"", "/"}):
                return await reject(403, "origin_rejected", "This request must come from this website.")
            if headers.get("sec-fetch-site") == "cross-site":
                return await reject(403, "origin_rejected", "This request must come from this website.")
            try:
                content_length = int(headers.get("content-length", "0"))
            except ValueError:
                return await reject(400, "invalid_request", "Invalid request length.")
            if content_length > maximum or content_length < 0:
                return await reject(413, "file_too_large", "The request exceeds the upload limit.")

        read = 0
        async def bounded_receive():
            nonlocal read
            message = await receive()
            if message["type"] == "http.request":
                read += len(message.get("body", b""))
                if read > maximum:
                    raise BodyTooLarge()
            return message

        try:
            await self.app(scope, bounded_receive, hardened_send)
        except BodyTooLarge:
            if started:
                raise
            await reject(413, "file_too_large", "The request exceeds the upload limit.")
