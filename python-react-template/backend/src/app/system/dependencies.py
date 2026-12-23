"""系统 API 的认证和权限依赖。"""

from typing import Annotated

from fastapi import Depends, Header, Request

from app.bootstrap.state import get_state
from app.system.security import AuthenticatedUser


def get_current_user(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
) -> AuthenticatedUser:
    return get_state(request).auth_service.current_user(authorization)


def require_permission(permission: str):
    def dependency(
        request: Request,
        user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    ) -> AuthenticatedUser:
        return get_state(request).auth_service.require_permission(user, permission)

    return dependency
