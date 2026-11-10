"""``ServiceException`` -> HTTP status, with FastAPI's ``{"detail": message}`` body that the
frontend reads (docs/api.md): ``invalid`` -> 400, ``not_found`` -> 404."""

from __future__ import annotations

from typing import assert_never

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from resmed.services.exceptions import ServiceException

HTTP_BAD_REQUEST = 400
HTTP_NOT_FOUND = 404


def http_status_for(exc: ServiceException) -> int:
    kind = exc.kind
    match kind:
        case "invalid":
            return HTTP_BAD_REQUEST
        case "not_found":
            return HTTP_NOT_FOUND
        case _:
            assert_never(kind)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(ServiceException)
    def service_exception_handler(_request: Request, exc: ServiceException) -> JSONResponse:
        return JSONResponse(status_code=http_status_for(exc), content={"detail": exc.message})
