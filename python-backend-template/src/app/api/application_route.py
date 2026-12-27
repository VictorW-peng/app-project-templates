"""仅应用契约路由使用此边界，其他接口保留原有错误映射。"""

import re
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException

from app.bootstrap.state import get_state
from app.core.errors import (
    AuthenticationError,
    InvalidCredentialsError,
    InvalidRequestError,
    PermissionDeniedError,
    ResourceAlreadyExistsError,
    ResourceNotFoundError,
)
from app.system.dependencies import request_id, select_credential
from app.system.service import Access, AccountLocked


ERRORS = {
    400: ("COMMON.INVALID_ARGUMENT", "请求参数无效"),
    401: ("AUTH.UNAUTHORIZED", "请重新登录"),
    403: ("AUTH.FORBIDDEN", "无权执行该操作"),
    404: ("COMMON.NOT_FOUND", "目标不存在"),
    409: ("COMMON.CONFLICT", "记录已存在"),
    500: ("SYSTEM.INTERNAL_ERROR", "服务暂时不可用"),
}


def _error(exc: Exception) -> tuple[int, str]:
    if isinstance(exc, (InvalidRequestError, RequestValidationError)) or (
        isinstance(exc, HTTPException) and exc.status_code == 400
    ):
        return 400, "invalid_request"
    if isinstance(exc, InvalidCredentialsError):
        return 401, "invalid_credentials"
    if isinstance(exc, AuthenticationError):
        return 401, "unauthenticated"
    if isinstance(exc, AccountLocked):
        return 403, "account_locked"
    if isinstance(exc, PermissionDeniedError):
        return 403, "permission_denied"
    if isinstance(exc, ResourceNotFoundError):
        return 404, "not_found"
    if isinstance(exc, ResourceAlreadyExistsError):
        return 409, "conflict"
    return 500, "internal_error"


def _failure(auth: bool, status: int, code: str) -> Response:
    business_code, message = ERRORS[status]
    if code == "invalid_credentials":
        message = "用户名或密码不正确。"
    if auth:
        body = {"error": {"code": code, "message": message, "details": None}}
    else:
        body = {"code": status, "msg": message, "errorCode": business_code}
    return JSONResponse(
        body, status_code=status, headers={"WWW-Authenticate": "Bearer"} if status == 401 else None
    )


class ApplicationRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handle = super().get_route_handler()

        async def application(request: Request) -> Response:
            state = get_state(request)
            access = Access(request_id(request), self.operation_id or self.name)
            request.state.access = access
            try:
                select_credential(request, state.settings, access)
                if "id" in request.path_params:
                    raw = request.path_params["id"]
                    if not re.fullmatch("[0-9]{1,19}", raw):
                        raise InvalidRequestError("invalid target")
                    target = int(raw)
                    if not 0 < target <= 9223372036854775807:
                        raise InvalidRequestError("invalid target")
                    request.path_params["id"] = access.target = target
                if access.action == "logout" and await request.body():
                    raise InvalidRequestError("logout requires an empty body")
                if self.body_field is not None:
                    types = request.headers.getlist("content-type")
                    if len(types) != 1 or types[0].split(";")[0].strip().lower() != "application/json":
                        raise InvalidRequestError("expected JSON")
                response = await handle(request)
            except Exception as exc:
                status, code = _error(exc)
                await run_in_threadpool(state.auth_service.denied, access, status)
                response = _failure("auth" in self.tags, status, code)
            response.headers["X-Request-ID"] = access.request_id
            response.headers["Cache-Control"] = "no-store"
            return response

        return application
