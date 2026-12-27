"""统一 HTTP 错误响应，不向客户端泄漏内部异常。"""

from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.errors import (
    ApplicationError,
    AuthenticationError,
    InvalidCredentialsError,
    InvalidRequestError,
    PermissionDeniedError,
    ResourceAlreadyExistsError,
    ResourceNotFoundError,
    ResourceVersionConflictError,
)


def _payload(code: str, message: str, details: Any = None) -> dict:
    return {"error": {"code": code, "message": message, "details": details}}


async def _application_error_handler(
    _request: Request, exc: ApplicationError
) -> JSONResponse:
    status_code = 500
    headers = None
    if isinstance(exc, (AuthenticationError, InvalidCredentialsError)):
        status_code = 401
        headers = {"WWW-Authenticate": "Bearer"}
    elif isinstance(exc, PermissionDeniedError):
        status_code = 403
    elif isinstance(exc, InvalidRequestError):
        status_code = 400
    elif isinstance(exc, ResourceNotFoundError):
        status_code = 404
    elif isinstance(exc, (ResourceAlreadyExistsError, ResourceVersionConflictError)):
        status_code = 409
    return JSONResponse(
        status_code=status_code,
        content=_payload(exc.code, exc.message, exc.details),
        headers=headers,
    )


async def _validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    details = [
        {key: value for key, value in error.items() if key in {"loc", "msg", "type"}}
        for error in exc.errors()
    ]
    # 独立应用的 400 与两种错误体已在 ApplicationRoute 中处理。
    return JSONResponse(
        status_code=422,
        content=jsonable_encoder(
            _payload("validation_error", "request validation failed", details)
        ),
    )


async def _http_error_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    message = exc.detail if isinstance(exc.detail, str) else "request failed"
    details = None if isinstance(exc.detail, str) else exc.detail
    return JSONResponse(
        status_code=exc.status_code,
        content=jsonable_encoder(_payload("http_error", message, details)),
        headers=exc.headers,
    )


def install_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApplicationError, _application_error_handler)
    app.add_exception_handler(RequestValidationError, _validation_error_handler)
    app.add_exception_handler(HTTPException, _http_error_handler)
