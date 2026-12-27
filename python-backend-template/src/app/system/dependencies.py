"""应用操作共用的凭据选择。检查原始重复值，避免 Cookie 字典覆盖同名项。"""

import re
from uuid import uuid4

from fastapi import Request

from app.core.config import Settings
from app.core.errors import AuthenticationError, InvalidRequestError, PermissionDeniedError
from app.system.service import Access


def request_id(request: Request) -> str:
    ids = request.headers.getlist("x-request-id")
    if len(ids) == 1 and re.fullmatch(r"[A-Za-z0-9._-]{1,64}", ids[0]):
        supplied = request.headers.getlist("x-agent-service-token")
        supplied.extend(v.removeprefix("Bearer ") for v in request.headers.getlist("authorization"))
        supplied.extend(
            cookie.partition("=")[2].strip()
            for header in request.headers.getlist("cookie") for cookie in header.split(";")
        )
        if ids[0] in supplied:
            return uuid4().hex
        return ids[0]
    return uuid4().hex


def check_origin(request: Request, settings: Settings) -> None:
    origins = request.headers.getlist("origin")
    if origins and (len(origins) != 1 or origins[0] not in settings.auth.origins):
        raise PermissionDeniedError("invalid origin")


def application_cookies(request: Request, settings: Settings) -> list[str]:
    cookies = []
    for header in request.headers.getlist("cookie"):
        for part in header.split(";"):
            name, _, value = part.partition("=")
            if name.strip() == settings.cookie_name:
                cookies.append(value.strip())
    return cookies


def select_credential(
    request: Request, settings: Settings, access: Access, *, original_method: str | None = None
) -> None:
    login = access.action == "login"
    auth = request.headers.getlist("authorization")
    markers = request.headers.getlist("x-app-client")
    origins = request.headers.getlist("origin")
    cookies = application_cookies(request, settings)

    if (
        len(auth) > 1
        or len(cookies) > 1
        or len(markers) > 1
        or (auth and (login or markers or cookies or "," in auth[0]))
    ):
        raise InvalidRequestError("ambiguous credentials")
    access.browser = bool(cookies or markers or (login and origins))
    check_origin(request, settings)
    if (original_method or request.method) not in ("GET", "HEAD") and access.browser:
        if markers != ["browser"] or not origins:
            raise PermissionDeniedError("invalid origin")
    if auth:
        match = re.fullmatch(r"Bearer ([A-Za-z0-9._~-]+)", auth[0])
        if not match:
            raise AuthenticationError("invalid bearer")
        access.token = match.group(1)
    elif cookies:
        if not re.fullmatch(r"[A-Za-z0-9._~-]+", cookies[0]):
            raise AuthenticationError("invalid cookie")
        access.token = cookies[0]
    if not login and not access.token:
        raise AuthenticationError("missing credential")
