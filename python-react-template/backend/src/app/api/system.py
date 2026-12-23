"""认证和系统管理 API。"""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status

from app.bootstrap.state import get_state
from app.api.runtime_state_schemas import ErrorResponse
from app.core.errors import InvalidRequestError, ResourceNotFoundError
from app.system.dependencies import get_current_user, require_permission
from app.system.schemas import (
    AuthSessionResponse,
    DepartmentItem,
    DepartmentCreateRequest,
    DepartmentUpdateRequest,
    LoginRequest,
    LoginResponse,
    MenuItem,
    MenuCreateRequest,
    MenuUpdateRequest,
    PageResponse,
    RoleItem,
    RoleCreateRequest,
    RoleListQuery,
    RoleUpdateRequest,
    ResetPasswordRequest,
    UserCreateRequest,
    UserItem,
    UserListQuery,
    UserUpdateRequest,
)
from app.system.security import AuthenticatedUser, hash_password
from app.system.service import user_to_dict


router = APIRouter(tags=["system"])
system_router = APIRouter(prefix="/system", tags=["system"])


def _client_ip(request: Request) -> str | None:
    client = request.client
    return client.host if client else None


@router.post("/auth/login", response_model=LoginResponse, responses={401: {"model": ErrorResponse}})
def login(body: LoginRequest, request: Request) -> dict:
    state = get_state(request)
    token, user = state.auth_service.login(body.username, body.password, _client_ip(request))
    return {
        "access_token": token,
        "expires_in": state.auth_service.session_ttl_seconds,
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


@system_router.get(
    "/users",
    response_model=PageResponse[UserItem],
    dependencies=[Depends(require_permission("system:user:list"))],
)
def list_users(query: Annotated[UserListQuery, Query()], request: Request) -> dict:
    items, total = get_state(request).system_repository.list_users(**query.model_dump())
    return {"items": items, "page": query.page, "page_size": query.page_size, "total": total}


@system_router.post(
    "/users",
    response_model=UserItem,
    status_code=status.HTTP_201_CREATED,
)
def create_user(
    body: UserCreateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:user:add"))],
) -> dict:
    data = body.model_dump()
    data["password_hash"] = hash_password(data.pop("password"))
    data["status"] = 1
    return get_state(request).system_repository.create_user(
        data=data,
        actor_id=str(user.id),
    )


@system_router.patch(
    "/users/{user_id}",
    response_model=UserItem,
)
def update_user(
    user_id: int,
    body: UserUpdateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:user:edit"))],
) -> dict:
    item = get_state(request).system_repository.update_user(
        user_id,
        data=body.model_dump(exclude_unset=True),
        actor_id=str(user.id),
    )
    if item is None:
        raise ResourceNotFoundError("user not found")
    return item


@system_router.delete(
    "/users/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_user(
    user_id: int,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:user:delete"))],
) -> Response:
    if user_id == user.id:
        raise InvalidRequestError("the current user cannot be deleted")
    if not get_state(request).system_repository.delete_user(
        user_id,
        actor_id=str(user.id),
    ):
        raise ResourceNotFoundError("user not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@system_router.post(
    "/users/{user_id}/password",
    status_code=status.HTTP_204_NO_CONTENT,
)
def reset_user_password(
    user_id: int,
    body: ResetPasswordRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:user:reset"))],
) -> Response:
    if not get_state(request).system_repository.reset_user_password(
        user_id,
        password_hash=hash_password(body.password),
        actor_id=str(user.id),
    ):
        raise ResourceNotFoundError("user not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@system_router.get(
    "/roles",
    response_model=PageResponse[RoleItem],
    dependencies=[Depends(require_permission("system:role:list"))],
)
def list_roles(query: Annotated[RoleListQuery, Query()], request: Request) -> dict:
    items, total = get_state(request).system_repository.list_roles(**query.model_dump())
    return {"items": items, "page": query.page, "page_size": query.page_size, "total": total}


@system_router.post(
    "/roles",
    response_model=RoleItem,
    status_code=status.HTTP_201_CREATED,
)
def create_role(
    body: RoleCreateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:role:add"))],
) -> dict:
    return get_state(request).system_repository.create_role(
        data=body.model_dump(),
        actor_id=str(user.id),
    )


@system_router.patch(
    "/roles/{role_id}",
    response_model=RoleItem,
)
def update_role(
    role_id: int,
    body: RoleUpdateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:role:edit"))],
) -> dict:
    item = get_state(request).system_repository.update_role(
        role_id,
        data=body.model_dump(exclude_unset=True),
        actor_id=str(user.id),
    )
    if item is None:
        raise ResourceNotFoundError("role not found")
    return item


@system_router.delete(
    "/roles/{role_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_role(
    role_id: int,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:role:delete"))],
) -> Response:
    if not get_state(request).system_repository.delete_role(
        role_id,
        actor_id=str(user.id),
    ):
        raise ResourceNotFoundError("role not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@system_router.get(
    "/departments",
    response_model=list[DepartmentItem],
    dependencies=[Depends(require_permission("system:dept:list"))],
)
def list_departments(request: Request) -> list[dict]:
    return _tree(get_state(request).system_repository.list_departments())


@system_router.post("/departments", response_model=DepartmentItem, status_code=status.HTTP_201_CREATED)
def create_department(
    body: DepartmentCreateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:dept:add"))],
) -> dict:
    return get_state(request).system_repository.create_department(data=body.model_dump(), actor_id=str(user.id))


@system_router.patch("/departments/{dept_id}", response_model=DepartmentItem)
def update_department(
    dept_id: int,
    body: DepartmentUpdateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:dept:edit"))],
) -> dict:
    item = get_state(request).system_repository.update_department(dept_id, data=body.model_dump(exclude_unset=True), actor_id=str(user.id))
    if item is None:
        raise ResourceNotFoundError("department not found")
    return item


@system_router.delete("/departments/{dept_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_department(
    dept_id: int,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:dept:delete"))],
) -> Response:
    if not get_state(request).system_repository.delete_department(dept_id, actor_id=str(user.id)):
        raise ResourceNotFoundError("department not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@system_router.get(
    "/menus",
    response_model=list[MenuItem],
    dependencies=[Depends(require_permission("system:menu:list"))],
)
def list_menus(request: Request) -> list[dict]:
    return _tree(get_state(request).system_repository.list_menus())


@system_router.post("/menus", response_model=MenuItem, status_code=status.HTTP_201_CREATED)
def create_menu(
    body: MenuCreateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:menu:add"))],
) -> dict:
    return get_state(request).system_repository.create_menu(data=body.model_dump(), actor_id=str(user.id))


@system_router.patch("/menus/{menu_id}", response_model=MenuItem)
def update_menu(
    menu_id: int,
    body: MenuUpdateRequest,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:menu:edit"))],
) -> dict:
    item = get_state(request).system_repository.update_menu(menu_id, data=body.model_dump(exclude_unset=True), actor_id=str(user.id))
    if item is None:
        raise ResourceNotFoundError("menu not found")
    return item


@system_router.delete("/menus/{menu_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_menu(
    menu_id: int,
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(require_permission("system:menu:delete"))],
) -> Response:
    if not get_state(request).system_repository.delete_menu(menu_id, actor_id=str(user.id)):
        raise ResourceNotFoundError("menu not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


router.include_router(system_router)


def _tree(rows: list[dict]) -> list[dict]:
    nodes = {int(row["id"]): {**row, "children": []} for row in rows}
    roots: list[dict] = []
    for node in sorted(nodes.values(), key=lambda value: (int(value.get("order_num", 0)), int(value["id"]))):
        parent_id = int(node.get("parent_id", 0))
        if parent_id and parent_id in nodes:
            nodes[parent_id]["children"].append(node)
        else:
            roots.append(node)
    return roots
