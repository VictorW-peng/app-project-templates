"""仅挂载在内部服务路径，鉴别服务后才解析请求体。"""

import hmac
import json
from uuid import uuid4

from fastapi import Request
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse
from starlette.routing import Route, Router

from app.bootstrap.state import get_state
from app.core.errors import AuthenticationError, InvalidRequestError, PermissionDeniedError
from app.system.agent_access import AgentCall
from app.system.dependencies import check_origin, request_id, select_credential
from app.system.service import Access


METHODS = {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"}
FIELDS = {
    "resolve": {"app_id", "method"},
    "decide": {"app_id", "user_id", "session_ref", "target"},
    "tooling/in-use": {"app_id", "user_id", "session_ref", "scope_ref", "run_id", "invocation_id"},
}


class ServiceDenied(Exception):
    pass


class OriginDenied(Exception):
    pass


def _object(pairs: list[tuple]) -> dict:
    result = dict(pairs)
    if len(pairs) != len(result):
        raise InvalidRequestError("duplicate key")
    return result


async def _body(request: Request, operation: str, binding: str) -> dict:
    types = request.headers.getlist("content-type")
    if (
        request.scope["query_string"] or len(types) != 1
        or types[0].partition(";")[0].strip().lower() != "application/json"
    ):
        raise InvalidRequestError("invalid request")
    try:
        data = json.loads(await request.body(), object_pairs_hook=_object)
    except (ValueError, RecursionError) as exc:
        raise InvalidRequestError("invalid JSON") from exc
    if not isinstance(data, dict):
        raise InvalidRequestError("expected object")
    if data.get("app_id") != binding:
        raise ServiceDenied()
    if data.keys() != FIELDS[operation]:
        raise InvalidRequestError("unexpected fields")
    for key, value in data.items():
        if key == "target":
            if not isinstance(value, dict):
                raise InvalidRequestError("expected target")
        elif not isinstance(value, str) or not value.strip():
            raise InvalidRequestError("expected identifier")
    return data


async def handle(request: Request, operation: str) -> JSONResponse:
    state = get_state(request)
    settings = state.settings
    secret = settings.agent_bridge_token
    call = AgentCall(Access(request_id(request), "agent:" + operation))
    try:
        tokens = request.headers.getlist("x-agent-service-token")
        if (
            state.agent_access is None or len(tokens) != 1
            or not hmac.compare_digest(secret.encode(), tokens[0].encode())
        ):
            raise ServiceDenied()
        data = await _body(request, operation, settings.agent_bridge_app_id)
        if operation == "resolve":
            if data["method"] not in METHODS:
                raise InvalidRequestError("invalid method")
            try:
                select_credential(request, settings, call.access, original_method=data["method"])
            except PermissionDeniedError as exc:
                raise OriginDenied() from exc
            result = await run_in_threadpool(state.agent_access.resolve, call)
        else:
            if call.access.request_id == data["session_ref"]:
                call.access.request_id = uuid4().hex
            if "authorization" in request.headers or "cookie" in request.headers:
                raise InvalidRequestError("unexpected credential")
            try:
                check_origin(request, settings)
            except PermissionDeniedError as exc:
                raise OriginDenied() from exc
            call.correlate(data.get("target", data), data["session_ref"], secret)
            result = await run_in_threadpool(state.agent_access.recheck, call, data)
        status = 200
    except ServiceDenied:
        status, code = 403, "service_denied"
    except OriginDenied:
        status, code = 403, "origin_denied"
    except InvalidRequestError:
        status, code = 400, "invalid_request"
    except AuthenticationError:
        status, code = 401, "unauthenticated"
    except PermissionDeniedError:
        status, code = 403, "access_denied"
    except Exception:
        status, code = 503, "access_unavailable"
    if status != 200:
        await run_in_threadpool(state.auth_service.denied, call.access, status, call.detail)
        result = {"error": {"code": code}}
    return JSONResponse(
        result, status_code=status,
        headers={"X-Request-ID": call.access.request_id, "Cache-Control": "no-store"},
    )


def _endpoint(operation: str):
    async def endpoint(request: Request):
        return await handle(request, operation)

    return endpoint


router = Router(
    routes=[Route("/v1/" + name, _endpoint(name), methods=["POST"]) for name in FIELDS],
    redirect_slashes=False,
)
