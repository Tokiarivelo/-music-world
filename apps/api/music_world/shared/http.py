"""Uniform error body `{ "error": { "code", "message", "details" } }` and FastAPI exception handlers."""

from typing import Any

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from music_world.shared.errors import MusicWorldError, NotFoundError

log = structlog.get_logger(__name__)


class ErrorDetail(BaseModel):
    code: str = Field(examples=["JOB_NOT_FOUND"])
    message: str
    details: list[dict[str, Any]] = Field(default_factory=list)


class ErrorBody(BaseModel):
    error: ErrorDetail


ERROR_RESPONSES: dict[int | str, dict[str, Any]] = {
    401: {"model": ErrorBody, "description": "Sign-in required or invalid sign-in link"},
    403: {"model": ErrorBody, "description": "CSRF token missing or invalid"},
    404: {"model": ErrorBody, "description": "Not found"},
    409: {"model": ErrorBody, "description": "Conflict"},
    413: {"model": ErrorBody, "description": "Payload too large"},
    415: {"model": ErrorBody, "description": "Unsupported media type"},
    422: {"model": ErrorBody, "description": "Invalid request"},
    429: {"model": ErrorBody, "description": "Too many requests"},
    503: {"model": ErrorBody, "description": "A dependency (e-mail) is unavailable"},
}

# Domain error codes that are not 409 by default.
_STATUS_BY_CODE: dict[str, int] = {
    "JOB_KIND_UNKNOWN": 422,
    "JOB_INVALID_PROGRESS": 422,
    "AUDIO_TOO_LARGE": 413,
    "EDITS_TOO_LARGE": 413,
    "AUDIO_FORMAT_UNSUPPORTED": 415,
    "AUDIO_TOO_LONG": 422,
    "AUDIO_UNREADABLE": 422,
    "LRC_INVALID": 422,
    "DEMO_ANALYSIS_MISMATCH": 422,
    "RATE_LIMITED": 429,
    "EMAIL_INVALID": 422,
    "EMAIL_UNAVAILABLE": 503,
    "AUTH_TOKEN_INVALID": 401,
    "AUTH_REQUIRED": 401,
    "CSRF_FAILED": 403,
    "TEMPLATE_INVALID": 422,
    "THUMBNAIL_TOO_LARGE": 413,
    "THUMBNAIL_TYPE_UNSUPPORTED": 415,
    "THUMBNAIL_INVALID": 422,
    "MODEL_INVALID": 422,
    "MODEL_UNSUPPORTED": 415,
    "MODEL_TOO_LARGE": 413,
    "MODEL_QUOTA_EXCEEDED": 409,
}


def _body(code: str, message: str, details: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    return ErrorBody(error=ErrorDetail(code=code, message=message, details=details or [])).model_dump()


def status_for(error: MusicWorldError) -> int:
    if isinstance(error, NotFoundError):
        return 404
    return _STATUS_BY_CODE.get(error.code, 409)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(MusicWorldError)
    async def _domain(_: Request, exc: MusicWorldError) -> JSONResponse:
        return JSONResponse(status_code=status_for(exc), content=_body(exc.code, exc.message, exc.details))

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        details = [{"loc": list(e.get("loc", [])), "msg": e.get("msg", "")} for e in exc.errors()]
        return JSONResponse(status_code=422, content=_body("REQUEST_INVALID", "Invalid request", details))

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception) -> JSONResponse:
        log.exception("http.unhandled_error", error_type=type(exc).__name__)
        return JSONResponse(status_code=500, content=_body("INTERNAL_ERROR", "Internal server error"))
