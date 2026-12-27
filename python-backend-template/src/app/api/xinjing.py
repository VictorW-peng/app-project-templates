"""可选首跳与受现有成员权限约束的管理操作。"""

import re
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Query, Request, Response
from fastapi.responses import RedirectResponse

from app.api.admin import CONFLICT, ERRORS, Number, Size
from app.api.application_route import ApplicationRoute
from app.api.auth import _cookie
from app.bootstrap.state import get_state
from app.system.dependencies import application_cookies
from app.system.schemas import MemberResponse, ResourceId
from app.system.service import Access
from app.system.xinjing_schemas import LinkIdentity, PendingPage, SourcePage


router = APIRouter(tags=["xinjing"])
admin = APIRouter(prefix="/admin/xinjing", route_class=ApplicationRoute, responses=ERRORS)
REDIRECT = {
    "description": "跳转到固定应用页或隔离结果页，仅获准时签发 Cookie",
    "headers": {
        name: {"schema": {"type": "string"}}
        for name in ("Location", "Cache-Control", "Referrer-Policy", "Set-Cookie")
    },
}


def _navigation(request: Request, access: Access) -> str:
    settings = get_state(request).settings
    headers = request.headers
    cookies = application_cookies(request, settings)
    if (
        request.scope["raw_path"] != (settings.app.api_prefix + "/xinjing/entry").encode()
        or "authorization" in headers
        or len(cookies) > 1
        or (cookies and not re.fullmatch(r"[A-Za-z0-9._~-]+", cookies[0]))
        or headers.getlist("sec-fetch-mode") not in ([], ["navigate"])
        or headers.getlist("sec-fetch-dest") not in ([], ["document"])
        or any(
            "prefetch" in value.lower() or "prerender" in value.lower()
            for name in ("purpose", "sec-purpose", "x-moz")
            for value in headers.getlist(name)
        )
    ):
        raise ValueError("expected navigation")
    values = request.query_params.getlist("xj_token")
    if len(values) != 1 or not 0 < len(values[0]) <= 8192:
        raise ValueError("expected one ticket")
    access.token = cookies[0] if cookies else None
    return values[0]


# 显式拦截尾斜杠，避免默认 307 转发原始查询串。仅精确 GET 可以通过 _navigation。
@router.get("/xinjing/entry/", include_in_schema=False)
@router.get(
    "/xinjing/entry",
    operation_id="xinjingEntry",
    status_code=303,
    response_class=RedirectResponse,
    responses={303: REDIRECT},
    openapi_extra={
        "parameters": [
            {
                "name": "xj_token",
                "in": "query",
                "required": True,
                "schema": {"type": "string", "minLength": 1, "maxLength": 8192},
            }
        ]
    },
)
def entry(request: Request) -> Response:
    state = get_state(request)
    access = Access(uuid4().hex, "xinjingEntry", browser=True)
    try:
        result, token, seconds = state.xinjing.enter(access, _navigation(request, access))
    except Exception:
        # 不让原始 URL、异常或声明进入错误响应与日志。
        state.auth_service.denied(access, 403, "error")
        result, token, seconds = "error", None, 0
    base = state.settings.auth.cookie_path[:-3]
    page = "app" if token else "login"
    response = RedirectResponse(
        f"{base}{page}#xj-{result}",
        status_code=303,
        headers={
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Request-ID": access.request_id,
        },
    )
    if token:
        _cookie(request, response, token, seconds)
    return response


@admin.get("/identities", operation_id="xinjingIdentities", response_model_exclude_none=True)
def identities(
    request: Request,
    number: Number = 1,
    size: Size = 10,
    member_ids: Annotated[
        list[ResourceId] | None,
        Query(min_length=1, max_length=100, json_schema_extra={"uniqueItems": True}),
    ] = None,
) -> PendingPage | SourcePage:
    return get_state(request).xinjing.page(request.state.access, number, size, member_ids)


@admin.post("/identities", operation_id="linkXinjingIdentity", responses=CONFLICT)
def link(request: Request, body: LinkIdentity) -> MemberResponse:
    data = get_state(request).xinjing.link(request.state.access, body)
    return MemberResponse(code=200, msg="OK", data=data)


router.include_router(admin)
