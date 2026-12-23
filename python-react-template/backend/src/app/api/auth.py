"""认证 API：验证码查询、登录会话与当前用户资料。"""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Request, Response, status

from app.api.runtime_state_schemas import ErrorResponse
from app.bootstrap.state import get_state
from app.system.dependencies import get_current_user
from app.system.schemas import (
    AuthSessionResponse,
    CaptchaResponse,
    LoginRequest,
    LoginResponse,
    PasswordChangeRequest,
)
from app.system.security import AuthenticatedUser
from app.system.service import user_to_dict


router = APIRouter(tags=["auth"])


def _client_ip(request: Request) -> str | None:
    client = request.client
    return client.host if client else None


@router.get("/auth/captcha", response_model=CaptchaResponse)
def captcha() -> dict:
    return {"captcha_required": False}


@router.post("/auth/login", response_model=LoginResponse, responses={401: {"model": ErrorResponse}})
def login(body: LoginRequest, request: Request) -> dict:
    state = get_state(request)
    token, user = state.auth_service.login(body.username, body.password, _client_ip(request))
    return {
        "access_token": token,
        "expires_in": state.auth_service.session_ttl_seconds,
        "captcha_required": False,
        "user": user_to_dict(user),
    }


@router.get("/auth/me", response_model=AuthSessionResponse, responses={401: {"model": ErrorResponse}})
def current_user(user: Annotated[AuthenticatedUser, Depends(get_current_user)]) -> dict:
    return {"user": user_to_dict(user)}


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT, responses={401: {"model": ErrorResponse}})
def logout(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
) -> Response:
    get_state(request).auth_service.logout(authorization)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/auth/password",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={401: {"model": ErrorResponse}},
)
def change_password(
    body: PasswordChangeRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> Response:
    get_state(request).auth_service.change_password(user, body.old_password, body.new_password)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
