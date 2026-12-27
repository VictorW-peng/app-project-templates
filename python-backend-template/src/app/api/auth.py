"""独立应用登录、恢复、退出与改密。"""

from fastapi import APIRouter, Request, Response

from app.api.application_route import ApplicationRoute
from app.bootstrap.state import get_state
from app.system.schemas import ApiLogin, AuthError, BrowserLogin, LoginRequest, Me, PasswordChangeRequest


router = APIRouter(
    prefix="/auth",
    tags=["auth"],
    route_class=ApplicationRoute,
    responses={code: {"model": AuthError} for code in (400, 401, 403, 500)},
)


def _cookie(request: Request, response: Response, token: str, seconds: int) -> None:
    settings = get_state(request).settings
    response.set_cookie(
        settings.cookie_name,
        token,
        path=settings.auth.cookie_path,
        max_age=seconds if settings.auth.cookie_persistent or not seconds else None,
        httponly=True,
        samesite="lax",
        secure=settings.app.env == "production",
    )


@router.post("/login", operation_id="login")
def login(body: LoginRequest, request: Request, response: Response) -> BrowserLogin | ApiLogin:
    access = request.state.access
    token, user, seconds = get_state(request).auth_service.login(access, body.username, body.password)
    if access.browser:
        _cookie(request, response, token, seconds)
        return BrowserLogin(user=user, expires_in=seconds)
    return ApiLogin(user=user, expires_in=seconds, access_token=token, token_type="Bearer")


@router.get("/me", operation_id="me")
def current_user(request: Request) -> Me:
    user, seconds = get_state(request).auth_service.me(request.state.access)
    return Me(user=user, expires_in=seconds)


@router.post("/logout", operation_id="logout", status_code=204)
def logout(request: Request) -> Response:
    access = request.state.access
    get_state(request).auth_service.logout(access)
    response = Response(status_code=204)
    if access.browser:
        _cookie(request, response, "", 0)
    return response


@router.put("/password", operation_id="changePassword", status_code=204)
def change_password(body: PasswordChangeRequest, request: Request) -> Response:
    get_state(request).auth_service.change_password(
        request.state.access, body.old_password, body.new_password
    )
    return Response(status_code=204)
