"""FastAPI application factory: routers, exception handlers, lifespan, and the built frontend.

HTTP wiring only; the composition root is :mod:`resmed.api.dependencies`. The lifespan builds
the process-wide resources from ``settings`` and indexes the card before the first request.
When ``app/frontend/dist`` has been built, it is served beside the API with an SPA fallback.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from resmed import __version__
from resmed.api.dependencies import build_resources
from resmed.api.exception_handlers import register_exception_handlers
from resmed.api.routers import flow, meta, nights
from resmed.settings import Settings

GZIP_MIN_BYTES = 2048


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the app for ``settings`` (read from the environment when not given)."""
    active = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        """Create the resources and index the card (blocking file I/O, off the event loop)."""
        resources = build_resources(active)
        await asyncio.to_thread(resources.index.reload)
        app.state.resources = resources
        yield

    app = FastAPI(title="ResMed sleep analyzer", version=__version__, lifespan=lifespan)
    app.add_middleware(GZipMiddleware, minimum_size=GZIP_MIN_BYTES)
    register_exception_handlers(app)
    app.include_router(meta.router)
    app.include_router(nights.router)
    app.include_router(flow.router)
    if active.frontend_dist.exists():
        _mount_frontend(app, active.frontend_dist)
    return app


def _mount_frontend(app: FastAPI, dist: Path) -> None:
    """Serve ``dist`` with an SPA fallback: unknown paths get ``index.html``."""
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        target = dist / path
        if path and target.is_file() and dist in target.resolve().parents:
            return FileResponse(target)
        return FileResponse(dist / "index.html")


def app_from_env() -> FastAPI:
    """uvicorn factory target: ``uvicorn --factory resmed.main:app_from_env``."""
    return create_app()
