"""Service errors. Services are HTTP-agnostic: each exception declares its ``kind`` and
``api/exception_handlers.py`` maps the kind to a status (docs/api.md)."""

from __future__ import annotations

from typing import ClassVar, Literal

ErrorKind = Literal["invalid", "not_found"]


class ServiceException(Exception):
    """Base class for every error raised by a service; ``message`` is shown to the client."""

    kind: ClassVar[ErrorKind]

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class InvalidFlowWindowError(ServiceException):
    """The flow window is empty, reversed or longer than the maximum."""

    kind = "invalid"


class NightNotFoundError(ServiceException):
    """No therapy data for the requested night."""

    kind = "not_found"
