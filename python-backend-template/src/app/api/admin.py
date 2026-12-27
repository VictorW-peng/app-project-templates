"""成员及角色管理 HTTP 契约。"""

from typing import Annotated

from fastapi import APIRouter, Query, Request

from app.api.application_route import ApplicationRoute
from app.bootstrap.state import get_state
from app.system.schemas import (
    ApiError,
    CreateMember,
    CreateRole,
    MemberPage,
    MemberResponse,
    PermissionResponse,
    ResourceId,
    RoleOptionPage,
    RolePage,
    RoleResponse,
    SetPermissions,
    SetRoles,
    SetStatus,
)


ERRORS = {code: {"model": ApiError} for code in (400, 401, 403, 500)}
MISSING = {404: {"model": ApiError}}
CONFLICT = {409: {"model": ApiError}}
router = APIRouter(prefix="/admin", tags=["admin"], route_class=ApplicationRoute, responses=ERRORS)
Number = Annotated[int, Query(alias="pageNum", ge=1, le=2147483647)]
Size = Annotated[int, Query(alias="pageSize", ge=1, le=100)]


@router.get("/members", response_model=MemberPage, operation_id="members")
def members(request: Request, number: Number = 1, size: Size = 10) -> dict:
    return get_state(request).management.page(request.state.access, "members", number, size)


@router.get("/members/role-options", response_model=RoleOptionPage, operation_id="roleOptions")
def options(request: Request, number: Number = 1, size: Size = 10) -> dict:
    return get_state(request).management.page(request.state.access, "options", number, size)


@router.post("/members", operation_id="createMember", responses=CONFLICT)
def create_member(request: Request, body: CreateMember) -> MemberResponse:
    data = get_state(request).management.create_member(request.state.access, body)
    return MemberResponse(code=200, msg="OK", data=data)


@router.put("/members/{id}/roles", operation_id="setRoles", responses=MISSING)
def set_roles(request: Request, id: ResourceId, body: SetRoles) -> MemberResponse:
    data = get_state(request).management.set_roles(request.state.access, id, body.role_ids)
    return MemberResponse(code=200, msg="OK", data=data)


@router.put("/members/{id}/status", operation_id="setStatus", responses=MISSING)
def set_status(request: Request, id: ResourceId, body: SetStatus) -> MemberResponse:
    data = get_state(request).management.set_status(request.state.access, id, body.enabled)
    return MemberResponse(code=200, msg="OK", data=data)


@router.get("/roles", response_model=RolePage, operation_id="roles")
def roles(request: Request, number: Number = 1, size: Size = 10) -> dict:
    return get_state(request).management.page(request.state.access, "roles", number, size)


@router.get("/permissions", operation_id="permissions")
def permissions(request: Request) -> PermissionResponse:
    data = get_state(request).management.permissions(request.state.access)
    return PermissionResponse(code=200, msg="OK", data=data)


@router.post("/roles", operation_id="createRole", responses=CONFLICT)
def create_role(request: Request, body: CreateRole) -> RoleResponse:
    data = get_state(request).management.create_role(request.state.access, body)
    return RoleResponse(code=200, msg="OK", data=data)


@router.put("/roles/{id}/permissions", operation_id="setPermissions", responses=MISSING)
def set_permissions(request: Request, id: ResourceId, body: SetPermissions) -> RoleResponse:
    data = get_state(request).management.set_permissions(request.state.access, id, body.permissions)
    return RoleResponse(code=200, msg="OK", data=data)
