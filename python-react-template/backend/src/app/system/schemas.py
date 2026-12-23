"""系统管理和认证的 HTTP schema。"""

from datetime import datetime
from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from typing_extensions import Annotated


Username = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Username
    password: str = Field(min_length=8, max_length=256)


class PermissionUser(BaseModel):
    id: int
    username: str
    display_name: str
    status: int
    dept_id: int | None = None
    dept_name: str | None = None
    roles: list[str]
    permissions: list[str]


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "Bearer"
    expires_in: int
    captcha_required: bool = False
    user: PermissionUser


class AuthSessionResponse(BaseModel):
    user: PermissionUser


class CaptchaResponse(BaseModel):
    captcha_required: bool = False


class PasswordChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    old_password: str = Field(min_length=8, max_length=256)
    new_password: str = Field(min_length=8, max_length=256)


class UserListQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    page: int = Field(default=1, ge=1, le=100000)
    page_size: int = Field(default=20, ge=1, le=100)
    username: str | None = Field(default=None, max_length=64)
    status: int | None = Field(default=None, ge=0, le=9)
    dept_id: int | None = Field(default=None, ge=1)


class UserItem(BaseModel):
    id: int
    username: str
    display_name: str
    email: str | None = None
    phone: str | None = None
    status: int
    dept_id: int | None = None
    dept_name: str | None = None
    roles: list[str]
    role_ids: list[int]
    created_at: datetime
    updated_at: datetime


class RoleItem(BaseModel):
    id: int
    role_key: str
    role_name: str
    status: int
    data_scope: str
    remark: str | None = None
    menu_ids: list[int]


class DepartmentItem(BaseModel):
    id: int
    parent_id: int
    dept_name: str
    order_num: int
    status: int
    children: list["DepartmentItem"] = Field(default_factory=list)


class MenuItem(BaseModel):
    id: int
    parent_id: int
    menu_name: str
    menu_type: str
    path: str | None = None
    component: str | None = None
    permission: str | None = None
    icon: str | None = None
    order_num: int
    visible: int
    children: list["MenuItem"] = Field(default_factory=list)


class DepartmentCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    parent_id: int = Field(default=0, ge=0)
    dept_name: DisplayName
    order_num: int = Field(default=0, ge=0, le=999999)
    status: int = Field(default=1, ge=0, le=1)


class DepartmentUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    parent_id: int | None = Field(default=None, ge=0)
    dept_name: DisplayName | None = None
    order_num: int | None = Field(default=None, ge=0, le=999999)
    status: int | None = Field(default=None, ge=0, le=1)


class MenuCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    parent_id: int = Field(default=0, ge=0)
    menu_name: DisplayName
    menu_type: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=16)]
    path: str | None = Field(default=None, max_length=255)
    component: str | None = Field(default=None, max_length=255)
    permission: str | None = Field(default=None, max_length=120)
    icon: str | None = Field(default=None, max_length=64)
    order_num: int = Field(default=0, ge=0, le=999999)
    visible: int = Field(default=1, ge=0, le=1)


class MenuUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    parent_id: int | None = Field(default=None, ge=0)
    menu_name: DisplayName | None = None
    menu_type: str | None = Field(default=None, max_length=16)
    path: str | None = Field(default=None, max_length=255)
    component: str | None = Field(default=None, max_length=255)
    permission: str | None = Field(default=None, max_length=120)
    icon: str | None = Field(default=None, max_length=64)
    order_num: int | None = Field(default=None, ge=0, le=999999)
    visible: int | None = Field(default=None, ge=0, le=1)


T = TypeVar("T")


class PageResponse(BaseModel, Generic[T]):
    items: list[T]
    page: int
    page_size: int
    total: int


class UserCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Username
    password: str = Field(min_length=8, max_length=256)
    display_name: DisplayName
    email: str | None = Field(default=None, max_length=128)
    phone: str | None = Field(default=None, max_length=32)
    dept_id: int | None = Field(default=None, ge=1)
    role_ids: list[int] = Field(default_factory=list, max_length=32)


class UserUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: DisplayName | None = None
    email: str | None = Field(default=None, max_length=128)
    phone: str | None = Field(default=None, max_length=32)
    status: int | None = Field(default=None, ge=0, le=9)
    dept_id: int | None = Field(default=None, ge=1)
    role_ids: list[int] | None = Field(default=None, max_length=32)


class ResetPasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    password: str = Field(min_length=8, max_length=256)


class RoleListQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    page: int = Field(default=1, ge=1, le=100000)
    page_size: int = Field(default=20, ge=1, le=100)
    role_name: str | None = Field(default=None, max_length=64)
    status: int | None = Field(default=None, ge=0, le=9)


class RoleCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_key: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    role_name: DisplayName
    data_scope: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)] = "self"
    remark: str | None = Field(default=None, max_length=500)
    menu_ids: list[int] = Field(default_factory=list, max_length=512)


class RoleUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_name: DisplayName | None = None
    status: int | None = Field(default=None, ge=0, le=9)
    data_scope: str | None = Field(default=None, max_length=32)
    remark: str | None = Field(default=None, max_length=500)
    menu_ids: list[int] | None = Field(default=None, max_length=512)
